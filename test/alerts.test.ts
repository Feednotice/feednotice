// Keyword alerts (watch plan): at once, once, and never against a filter or a pause.

import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { describe, it } from 'node:test';
import { ALERTS_PER_DAY, sendAlerts, setAlertWords } from '../src/alerts.ts';
import { sendDigests } from '../src/delivery.ts';
import type { ParsedEntry } from '../src/feed/parse.ts';
import { ingestEntries } from '../src/ingest.ts';
import { setFilters, setPause, setReaderPlan } from '../src/watch.ts';
import { createServer } from '../src/web/server.ts';
import { DAY, makeCtx, MINUTE } from './helpers.ts';

async function setup() {
  const ctx = makeCtx();
  const { db } = ctx;
  const known: ParsedEntry[] = [];
  db.prepare("INSERT INTO feeds (url, title, created_at) VALUES ('https://x.example/feed', 'Town', ?)").run(ctx.now());
  db.prepare("INSERT INTO subscribers (email, created_at) VALUES ('r@x.example', ?)").run(ctx.now());
  db.prepare("INSERT INTO subscriptions (subscriber_id, feed_id, cadence, status, created_at, confirmed_at) VALUES (1, 1, 'daily', 'active', ?, ?)").run(ctx.now(), ctx.now());
  const publish = (...titles: string[]) => {
    ctx.clock.t += MINUTE;
    known.unshift(...titles.map((t) => ({ id: t, link: `https://x.example/${encodeURIComponent(t)}`, title: t, summary: `About ${t}`, published: null })));
    ingestEntries(db, 1, known, ctx.now(), { baseline: false });
  };
  publish('Water before the alert was set');
  setReaderPlan(ctx, 1, 'watch', null);
  setAlertWords(ctx, 1, 'water, town hall');
  assert.equal(await sendAlerts(ctx), 0, 'the first round only takes its bearings');
  return { ctx, publish };
}

describe('keyword alerts', () => {
  it('sends a matching entry at once, and not again in the digest', async () => {
    const { ctx, publish } = await setup();
    publish('Water cut on Friday', 'Football');
    assert.equal(await sendAlerts(ctx), 1);
    const [mail] = ctx.mailer.messages;
    assert.equal(mail.subject, 'Alert (water): Water cut on Friday');
    assert.doesNotMatch(mail.text, /Football/);
    assert.equal(await sendAlerts(ctx), 0);
    ctx.clock.t += DAY;
    await sendDigests(ctx);
    assert.match(ctx.mailer.messages[1].text, /Football/);
    assert.doesNotMatch(ctx.mailer.messages[1].text, /Water cut/);
  });

  it('needs the plan, and respects filters and pauses', async () => {
    const { ctx, publish } = await setup();
    setFilters(ctx, 1, 1, '', 'football');
    publish('Water polo and football');
    assert.equal(await sendAlerts(ctx), 0);
    setPause(ctx, 1, 1, 7);
    publish('Water again');
    assert.equal(await sendAlerts(ctx), 0);
    setPause(ctx, 1, 1, 0);
    setReaderPlan(ctx, 1, 'daily', null);
    publish('Water once more');
    assert.equal(await sendAlerts(ctx), 0);
  });

  it('leaves what is past the daily limit to the digest', async () => {
    const { ctx, publish } = await setup();
    for (let i = 0; i < ALERTS_PER_DAY + 2; i++) {
      publish(`Town hall ${i}`);
      await sendAlerts(ctx);
    }
    assert.equal(ctx.mailer.messages.length, ALERTS_PER_DAY);
    ctx.clock.t += DAY;
    await sendDigests(ctx);
    assert.match(ctx.mailer.messages.at(-1)!.text, /Town hall 11/);
  });

  it('retries in the digest what could not be sent', async () => {
    const { ctx, publish } = await setup();
    publish('Water fails');
    ctx.mailer.failNext = 1;
    assert.equal(await sendAlerts(ctx), 0);
    ctx.clock.t += DAY;
    await sendDigests(ctx);
    assert.match(ctx.mailer.messages[0].text, /Water fails/);
  });

  it('stops in one click, and the digest goes on', async () => {
    const { ctx, publish } = await setup();
    publish('Water cut');
    await sendAlerts(ctx);
    const url = /<([^>]+)>/.exec(ctx.mailer.messages[0].headers!['List-Unsubscribe'])![1];
    const server = createServer(ctx);
    await new Promise<void>((r) => server.listen(0, r));
    const at = `http://localhost:${(server.address() as AddressInfo).port}${new URL(url).pathname}`;
    const words = () => (ctx.db.prepare('SELECT alert_words FROM subscribers').get() as { alert_words: string }).alert_words;
    await (await fetch(at)).text();
    assert.notEqual(words(), '', 'opening the link changes nothing');
    assert.equal((await fetch(at, { method: 'POST', body: 'List-Unsubscribe=One-Click' })).status, 200);
    assert.equal(words(), '');
    assert.equal((ctx.db.prepare("SELECT COUNT(*) AS n FROM subscriptions WHERE status = 'active'").get() as { n: number }).n, 1);
    server.close();
    server.closeAllConnections();
  });
});
