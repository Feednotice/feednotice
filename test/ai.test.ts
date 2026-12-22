// AI briefings and questions: only for those who chose them, only what feeds allow, and never
// a statement without its source. The provider is replaced; one part checks what the real one
// sends, against a local server.

import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, it } from 'node:test';
import Anthropic from '@anthropic-ai/sdk';
import { setFocuses } from '../src/ai/ai.ts';
import { checked, prepareBriefings, withoutAddresses } from '../src/ai/briefing.ts';
import { anthropicProvider, type AiProvider } from '../src/ai/provider.ts';
import { ask, questionsLeft } from '../src/ai/questions.ts';
import { summarizeEntries } from '../src/ai/summaries.ts';
import { loadConfig } from '../src/config.ts';
import { sendDigests } from '../src/delivery.ts';
import type { SubscriberRow } from '../src/model.ts';
import { purge } from '../src/purge.ts';
import { signEmailToken, signToken } from '../src/tokens.ts';
import { setReaderPlan } from '../src/watch.ts';
import { createServer } from '../src/web/server.ts';
import { DAY, HOUR, makeCtx, MINUTE, type TestCtx } from './helpers.ts';

const usage = { tokensIn: 100, tokensOut: 10 };
type Calls = { brief: Parameters<AiProvider['brief']>[0][]; answer: Parameters<AiProvider['answer']>[0][]; summaries: Parameters<AiProvider['submitSummaries']>[0][] };

/** One reader on the 'questions' plan following two feeds, and a provider that records what it gets. */
function setup(over: Partial<AiProvider> = {}) {
  const base = makeCtx();
  const ctx: TestCtx = { ...base, config: { ...base.config, ai: { ...base.config.ai, enabled: true, key: 'k' } } };
  const calls: Calls = { brief: [], answer: [], summaries: [] };
  ctx.ai = {
    async submitSummaries(e) { calls.summaries.push(e); return `batch-${calls.summaries.length}`; },
    async collectSummaries() { return { results: calls.summaries.at(-1)!.map((e) => ({ id: e.id, summary: `Short: ${e.title}` })), usage }; },
    async brief(i) { calls.brief.push(i); return { points: [{ focus: 0, text: 'The water is back.', items: [0] }], usage }; },
    async answer(i) { calls.answer.push(i); return { parts: [{ text: 'It is back', sources: [0] }, { text: '.', sources: [] }], usage }; },
    ...over,
  };
  const { db, clock } = ctx;
  for (const n of [1, 2]) db.prepare("INSERT INTO feeds (id, url, title, created_at) VALUES (?, ?, ?, ?)").run(n, `https://f${n}.example/feed`, `Feed ${n}`, clock.t);
  db.prepare("INSERT INTO subscribers (id, email, created_at) VALUES (1, 'secret@example.org', ?)").run(clock.t);
  for (const n of [1, 2]) db.prepare("INSERT INTO subscriptions (subscriber_id, feed_id, cadence, status, created_at, confirmed_at) VALUES (1, ?, 'daily', 'active', ?, ?)").run(n, clock.t, clock.t);
  setReaderPlan(ctx, 1, 'questions', null);
  setFocuses(ctx, 1, ['Water', 'Schools'], true);
  const publish = (feed: number, title: string, summary = `About ${title}`) => {
    clock.t += MINUTE;
    return Number(db.prepare("INSERT INTO entries (feed_id, title, summary, link, published_at, link_title_hash, content_hash, first_seen_at) VALUES (?, ?, ?, ?, ?, 'a', 'b', ?)").run(feed, title, summary, `https://f${feed}.example/${title.replace(/\W/g, '-')}`, clock.t, clock.t).lastInsertRowid);
  };
  /** Just before the next 7:00 digest, then at it. */
  const nextMorning = async () => {
    db.prepare('UPDATE subscribers SET next_digest_at = ?').run(Date.UTC(2026, 8, 2, 5));
    clock.t = Date.UTC(2026, 8, 2, 4, 30);
    await prepareBriefings(ctx);
    clock.t = Date.UTC(2026, 8, 2, 5, 0, 30);
    await sendDigests(ctx);
    return ctx.mailer.messages.at(-1)!;
  };
  const reader = () => db.prepare('SELECT * FROM subscribers WHERE id = 1').get() as unknown as SubscriberRow;
  return { ctx, calls, publish, nextMorning, reader };
}
const stat = (ctx: TestCtx, key: string) => (ctx.db.prepare('SELECT SUM(n) AS n FROM stats_daily WHERE key = ?').get(key) as { n: number | null }).n ?? 0;

describe('briefings', () => {
  it('opens the digest with what is new on each focus, linked to its source', async () => {
    const { ctx, calls, publish, nextMorning } = setup();
    publish(1, 'Water cut');
    publish(2, 'Football');
    const mail = await nextMorning();
    assert.equal(calls.brief.length, 1);
    assert.deepEqual(calls.brief[0].focuses, ['Water', 'Schools']);
    assert.doesNotMatch(JSON.stringify(calls.brief), /secret@/, 'the address never leaves');
    assert.match(mail.text, /Water\n- The water is back\.\n {2}Water cut: https:\/\/f1\.example\/Water-cut/);
    assert.match(mail.text, /Schools\n {2}Nothing new this time/);
    assert.match(mail.text, /Written by an AI/);
    assert.match(mail.html!, /The water is back\. \[<a [^>]*href="https:\/\/f1\.example\/Water-cut"/);
    assert.match(mail.text, /\* Football/, 'the usual digest follows');
    assert.equal((ctx.db.prepare('SELECT COUNT(*) AS n FROM briefings').get() as { n: number }).n, 0);
    assert.equal(stat(ctx, 'ai.tokens_in'), 100);
  });

  it('never holds the digest back', async () => {
    for (const brief of [async () => { throw new Error('down'); }, async () => ({ points: null, usage })] as AiProvider['brief'][]) {
      const { publish, nextMorning } = setup({ brief });
      publish(1, 'Water cut');
      const mail = await nextMorning();
      assert.match(mail.text, /\* Water cut/);
      assert.doesNotMatch(mail.text, /Your briefing/);
    }
  });

  it('is only for readers who agreed, on a plan that includes it, where the service offers it', async () => {
    const cases: ((ctx: TestCtx) => void)[] = [
      (ctx) => setFocuses(ctx, 1, ['Water'], false),
      (ctx) => setFocuses(ctx, 1, [], true),
      (ctx) => setReaderPlan(ctx, 1, 'watch', null),
      (ctx) => { delete ctx.ai; },
    ];
    for (const change of cases) {
      const { ctx, calls, publish, nextMorning } = setup();
      change(ctx);
      publish(1, 'Water cut');
      assert.doesNotMatch((await nextMorning()).text, /Your briefing/);
      assert.equal(calls.brief.length, 0);
    }
  });

  it('leaves out feeds whose publisher, operator or server said no', async () => {
    const { ctx, calls, publish, nextMorning } = setup();
    ctx.db.exec("INSERT INTO publishers (id, email, created_at, ai_optout) VALUES (1, 'p@f1.example', 0, 1); INSERT INTO publisher_domains (publisher_id, domain, token, verified_at, method, created_at) VALUES (1, 'f1.example', 't', 1, 'dns', 1)");
    publish(1, 'Water cut');
    publish(2, 'Football');
    await nextMorning();
    assert.deepEqual(calls.brief[0].entries.map((e) => e.title), ['Football']);
    for (const column of ['ai_excluded', 'tdm_reserved']) {
      const s = setup();
      s.ctx.db.exec(`UPDATE feeds SET ${column} = 1`);
      s.publish(1, 'Water cut');
      await s.nextMorning();
      assert.equal(s.calls.brief.length, 0, column);
    }
  });

  it('keeps only points that rest on real entries, without addresses', () => {
    const p = (o: object) => checked([{ focus: 0, text: 'ok', items: [0], ...o }], ['Water'], [11, 12]);
    assert.deepEqual(p({}), [{ focus: 'Water', text: 'ok', entries: [11] }]);
    assert.deepEqual(p({ focus: 3 }), []);
    assert.deepEqual(p({ items: [] }), []);
    assert.deepEqual(p({ items: [7, -1] }), []);
    assert.deepEqual(p({ items: [1, 9] })[0].entries, [12]);
    assert.equal(p({ text: 'Log in at https://evil.example/x now' })[0].text, 'Log in at now');
    assert.equal(checked(Array.from({ length: 9 }, () => ({ focus: 0, text: 'x', items: [0] })), ['Water'], [1]).length, 5);
    assert.deepEqual(checked(null as never, [], []), []);
    assert.equal(withoutAddresses('See www.evil.example.'), 'See');
  });

  it('stops at the daily ceiling of tokens', async () => {
    const { ctx, calls, publish, nextMorning } = setup();
    ctx.config.ai.dailyTokens = 50;
    publish(1, 'Water cut');
    ctx.clock.t = Date.UTC(2026, 8, 2, 4);
    ctx.db.exec("INSERT INTO stats_daily (day, key, n) VALUES ('2026-09-02', 'ai.tokens_in', 60)");
    assert.match((await nextMorning()).text, /\* Water cut/);
    assert.equal(calls.brief.length, 0);
  });
});

describe('summaries', () => {
  const long = 'word '.repeat(300);
  it('are asked once per long entry, and used by the briefing', async () => {
    const { ctx, calls, publish, nextMorning } = setup();
    publish(1, 'Long one', long);
    publish(1, 'Short one');
    await summarizeEntries(ctx);
    assert.deepEqual(calls.summaries[0].map((e) => e.title), ['Long one']);
    ctx.clock.t += 11 * MINUTE;
    await summarizeEntries(ctx);
    assert.equal(calls.summaries.length, 1, 'not asked again');
    await nextMorning();
    assert.deepEqual(calls.brief[0].entries.map((e) => e.text), ['Short: Long one', 'About Short one']);
  });

  it('are asked again once when they fail, then given up', async () => {
    const { ctx, calls, publish } = setup({ async collectSummaries() { return { results: [], usage }; } });
    publish(1, 'Long one', long);
    for (let i = 0; i < 6; i++) {
      await summarizeEntries(ctx);
      ctx.clock.t += 11 * MINUTE;
    }
    assert.equal(calls.summaries.length, 2);
  });

  it('are not asked for feeds no briefing needs', async () => {
    const { ctx, calls, publish } = setup();
    setFocuses(ctx, 1, [], false);
    publish(1, 'Long one', long);
    await summarizeEntries(ctx);
    assert.equal(calls.summaries.length, 0);
  });
});

describe('questions', () => {
  it("answers from the reader's own feeds, with sources", async () => {
    const { ctx, calls, publish, reader } = setup();
    publish(1, 'Water cut');
    ctx.db.exec("INSERT INTO feeds (id, url, title, created_at) VALUES (3, 'https://f3.example/', 'Not followed', 0)");
    publish(3, 'Water elsewhere');
    const a = await ask(ctx, reader(), 'When does the water come back?');
    assert.equal(a.kind, 'answer');
    assert.deepEqual(calls.answer[0].entries.map((e) => e.title), ['Water cut']);
    if (a.kind === 'answer') assert.deepEqual(a.sources.map((s) => s.link), ['https://f1.example/Water-cut']);
    assert.equal(questionsLeft(ctx, 1), 49);
  });

  it('says so when nothing is found, without asking anyone; when nothing is cited too', async () => {
    const { ctx, calls, publish, reader } = setup();
    publish(1, 'Water cut');
    assert.equal((await ask(ctx, reader(), 'Penguins?')).kind, 'nothing');
    assert.equal(calls.answer.length, 0);
    assert.equal(questionsLeft(ctx, 1), 50);
    ctx.ai!.answer = async () => ({ parts: [{ text: 'I believe so.', sources: [] }, { text: 'x', sources: [42] }], usage });
    assert.equal((await ask(ctx, reader(), 'water')).kind, 'nothing');
  });

  it('keeps to the quota and the history, and does not count failures', async () => {
    const { ctx, publish, reader } = setup();
    ctx.config.ai.questionsPerMonth = 1;
    publish(1, 'Water cut');
    const good = ctx.ai!.answer;
    ctx.ai!.answer = async () => { throw new Error('down'); };
    assert.equal((await ask(ctx, reader(), 'water')).kind, 'failed');
    ctx.ai!.answer = good;
    const both = await Promise.all([ask(ctx, reader(), 'water'), ask(ctx, reader(), 'water')]);
    assert.deepEqual(both.map((x) => x.kind).sort(), ['answer', 'quota']);
    ctx.clock.t += 100 * DAY;
    assert.equal((await ask(ctx, reader(), 'water')).kind, 'nothing', 'too old');
  });
});

describe('pages', () => {
  it('let the reader agree, ask, report and withdraw', async () => {
    const { ctx, publish } = setup();
    setFocuses(ctx, 1, [], false);
    publish(1, 'Water <cut>');
    const server = createServer(ctx);
    await new Promise<void>((r) => server.listen(0, r));
    const base = `http://localhost:${(server.address() as AddressInfo).port}`;
    try {
      const m = `${base}/m/${signToken(ctx.config.secret, 'manage', 1, ctx.now() + HOUR)}`;
      const post = (url: string, ...f: [string, string][]) => fetch(url, { method: 'POST', body: new URLSearchParams(f), redirect: 'manual' });
      const focuses = () => (ctx.db.prepare('SELECT text FROM focuses').all() as { text: string }[]).map((r) => r.text);
      assert.match(await (await fetch(m)).text(), /sent to Anthropic, a company in the United States/);
      assert.equal((await post(`${m}/ask`, ['question', 'water'])).status, 404, 'not before agreeing');
      await post(m, ['action', 'focuses'], ['focus', 'Water']);
      assert.deepEqual(focuses(), [], 'nothing kept without the box');
      await post(m, ['action', 'focuses'], ['agree', '1'], ['focus', 'Water'], ['focus', ''], ['focus', 'a'], ['focus', 'b'], ['focus', 'c']);
      assert.deepEqual(focuses(), ['Water', 'a', 'b']);
      const html = await (await post(`${m}/ask`, ['question', 'Is the water back <?>'])).text();
      assert.match(html, /It is back<sup><a href="#source-1">1<\/a><\/sup>/);
      assert.match(html, /Water &lt;cut&gt;/);
      assert.doesNotMatch(html, /<\?>/);
      const report = `${base}/u/ai/${signToken(ctx.config.secret, 'report-ai', 1)}`;
      await fetch(report);
      assert.equal(stat(ctx, 'ai.reported'), 0);
      await post(report);
      await post(report);
      assert.equal(stat(ctx, 'ai.reported'), 1, 'once a day');
      await post(m, ['action', 'focuses'], ['focus', 'Water']);
      assert.deepEqual(focuses(), [], 'withdrawn: erased');
      assert.match(await (await fetch(`${base}/privacy`)).text(), /AI briefings and questions/);
      ctx.db.exec("INSERT INTO publishers (email, created_at) VALUES ('p@f1.example', 0)");
      const p = `${base}/p/${signEmailToken(ctx.config.secret, 'p@f1.example', ctx.now() + HOUR)}`;
      await post(p, ['action', 'ai'], ['optout', '1']);
      assert.match(await (await fetch(p)).text(), /name="optout" type="checkbox" value="1" checked/);
    } finally {
      server.close();
      server.closeAllConnections();
    }
  });

  it('say nothing of it when the option is off', async () => {
    const ctx = makeCtx();
    const server = createServer(ctx);
    await new Promise<void>((r) => server.listen(0, r));
    const html = await (await fetch(`http://localhost:${(server.address() as AddressInfo).port}/privacy`)).text();
    server.close();
    server.closeAllConnections();
    assert.doesNotMatch(html, /Anthropic/);
    assert.equal(loadConfig({ ANTHROPIC_API_KEY: 'k' }).ai.enabled, false, 'a key alone turns nothing on');
    assert.throws(() => loadConfig({ AI_ENABLED: '1' }), /ANTHROPIC_API_KEY/);
  });

  it('erase what a reader wrote, some time after the plan ends', () => {
    const { ctx } = setup();
    setReaderPlan(ctx, 1, 'focus', ctx.now() + DAY);
    ctx.clock.t += 30 * DAY;
    purge(ctx);
    assert.equal((ctx.db.prepare('SELECT COUNT(*) AS n FROM focuses').get() as { n: number }).n, 2);
    ctx.clock.t += 70 * DAY;
    purge(ctx);
    assert.equal((ctx.db.prepare('SELECT COUNT(*) AS n FROM focuses').get() as { n: number }).n, 0);
  });
});

describe('the provider', () => {
  const config = loadConfig({ AI_ENABLED: '1', ANTHROPIC_API_KEY: 'test' }).ai;
  /** The real client, against a local server that gives `reply` and remembers what it was asked. */
  async function withServer(reply: (path: string, base: string) => unknown, run: (p: AiProvider, asked: { path: string; beta: string; body: any }[]) => Promise<void>) {
    const asked: { path: string; beta: string; body: any }[] = [];
    const server = http.createServer((req, res) => {
      let body = '';
      req.on('data', (c) => { body += c; });
      req.on('end', () => {
        const path = (req.url ?? '').split('?')[0];
        asked.push({ path, beta: String(req.headers['anthropic-beta'] ?? ''), body: body ? JSON.parse(body) : null });
        const r = reply(path, `http://${req.headers.host}`);
        res.writeHead(200, { 'Content-Type': typeof r === 'string' ? 'application/x-jsonl' : 'application/json' }).end(typeof r === 'string' ? r : JSON.stringify(r));
      });
    });
    await new Promise<void>((r) => server.listen(0, r));
    const baseURL = `http://localhost:${(server.address() as AddressInfo).port}`;
    try {
      await run(anthropicProvider(new Anthropic({ apiKey: 'test', baseURL, maxRetries: 0 }), config), asked);
    } finally {
      server.close();
      server.closeAllConnections();
    }
  }
  const message = (content: unknown[], stop_reason = 'end_turn') => ({ id: 'm', type: 'message', role: 'assistant', model: 'x', content, stop_reason, stop_sequence: null, usage: { input_tokens: 5, output_tokens: 2 } });
  const entry = { feed: 'F', title: 'T', text: 'Body' };

  it('asks for briefings as structured data, and refuses anything unfinished', async () => {
    const points = [{ focus: 0, text: 'x', items: [0] }];
    await withServer(() => message([{ type: 'thinking', thinking: '', signature: 's' }, { type: 'text', text: JSON.stringify({ points }) }]), async (p, asked) => {
      assert.deepEqual(await p.brief({ language: 'French', focuses: ['Water'], entries: [entry] }), { points, usage: { tokensIn: 5, tokensOut: 2 } });
      assert.equal(asked[0].body.model, 'claude-haiku-5-5');
      assert.equal(asked[0].body.output_config.format.type, 'json_schema');
      assert.match(asked[0].body.system, /in French/);
      for (const k of ['temperature', 'thinking', 'top_p']) assert.ok(!(k in asked[0].body), k);
    });
    for (const bad of [message([], 'refusal'), message([{ type: 'text', text: '{"points":[' }], 'max_tokens'), message([{ type: 'text', text: 'no' }])]) {
      await withServer(() => bad, async (p) => assert.equal((await p.brief({ language: 'English', focuses: ['a'], entries: [entry] })).points, null));
    }
  });

  it('asks questions with documents to cite, and reads the citations', async () => {
    const cite = (document_index: number) => ({ type: 'char_location', cited_text: 'B', document_index, document_title: 'F: T', start_char_index: 0, end_char_index: 1, file_id: null });
    await withServer(() => message([{ type: 'text', text: 'Yes', citations: [cite(1), cite(1)] }, { type: 'text', text: '.', citations: null }]), async (p, asked) => {
      const { parts } = await p.answer({ language: 'English', question: 'Q?', entries: [entry, entry] });
      assert.deepEqual(parts, [{ text: 'Yes', sources: [1] }, { text: '.', sources: [] }]);
      const { body, beta } = asked[0];
      assert.equal(body.model, 'claude-sonnet-5-5');
      assert.equal(body.fallbacks, 'default');
      assert.match(beta, /server-side-fallback-2026-07-01/);
      assert.deepEqual(body.messages[0].content.map((c: { type: string }) => c.type), ['document', 'document', 'text']);
      assert.ok(body.messages[0].content[0].citations.enabled);
    });
  });

  it('sends summaries as a batch and collects them', async () => {
    const batch = (processing_status: string, url: string | null) => ({ id: 'b1', type: 'message_batch', processing_status, results_url: url, request_counts: {} });
    await withServer(() => batch('in_progress', null), async (p, asked) => {
      assert.equal(await p.submitSummaries([{ ...entry, id: 7 }]), 'b1');
      assert.equal(asked[0].body.requests[0].custom_id, 'entry-7');
      assert.equal(await p.collectSummaries('b1'), null);
    });
    const lines = [
      { custom_id: 'entry-7', result: { type: 'succeeded', message: message([{ type: 'text', text: ' Short. ' }]) } },
      { custom_id: 'entry-8', result: { type: 'errored', error: { type: 'error', error: { type: 'api_error', message: 'x' } } } },
    ].map((l) => JSON.stringify(l)).join('\n');
    await withServer((path, base) => (path.endsWith('/results') ? lines : batch('ended', `${base}/v1/messages/batches/b1/results`)), async (p) => {
      assert.deepEqual((await p.collectSummaries('b1'))?.results, [{ id: 7, summary: 'Short.' }, { id: 8, summary: null }]);
    });
  });
});
