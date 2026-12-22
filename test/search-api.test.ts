// Search in past entries; the publishers' API and webhooks.

import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';
import { createApiKey, revokeApiKey } from '../src/api.ts';
import { postJson } from '../src/feed/fetch.ts';
import { flushSends } from '../src/mail/quota.ts';
import { openPublisher, setPlan } from '../src/publishers.ts';
import { ftsQuery, searchEntries } from '../src/search.ts';
import { signEmailToken, signToken } from '../src/tokens.ts';
import { createServer } from '../src/web/server.ts';
import { collectEvents, deliverWebhooks, enqueue, setWebhook, type WebhookRow } from '../src/webhooks.ts';
import { DAY, HOUR, makeCtx, MINUTE, type TestCtx } from './helpers.ts';

function addEntry(ctx: TestCtx, feed: number, title: string, summary = '', at = ctx.now()): void {
  ctx.db.prepare("INSERT INTO entries (feed_id, title, summary, link, published_at, link_title_hash, content_hash, first_seen_at) VALUES (?, ?, ?, 'https://x.example/1', ?, 'a', 'b', ?)").run(feed, title, summary, at, at);
}
const addFeed = (ctx: TestCtx, url: string, title: string) => Number(ctx.db.prepare('INSERT INTO feeds (url, title, created_at) VALUES (?, ?, ?)').run(url, title, ctx.now()).lastInsertRowid);
function addReader(ctx: TestCtx, email: string, ...feeds: number[]): number {
  const id = Number(ctx.db.prepare('INSERT INTO subscribers (email, created_at) VALUES (?, ?)').run(email, ctx.now()).lastInsertRowid);
  for (const f of feeds) ctx.db.prepare("INSERT INTO subscriptions (subscriber_id, feed_id, cadence, status, created_at, confirmed_at) VALUES (?, ?, 'daily', 'active', ?, ?)").run(id, f, ctx.now(), ctx.now());
  return id;
}
async function serve(ctx: TestCtx, run: (base: string) => Promise<void>): Promise<void> {
  const server = createServer(ctx);
  await new Promise<void>((r) => server.listen(0, r));
  try {
    await run(`http://localhost:${(server.address() as AddressInfo).port}`);
  } finally {
    server.close();
    server.closeAllConnections();
  }
}

describe('search', () => {
  it("finds words in the reader's own feeds, whatever the accents, newest first", () => {
    const ctx = makeCtx();
    const [a, b] = [addFeed(ctx, 'https://a.example/f', 'A'), addFeed(ctx, 'https://b.example/f', 'B')];
    const u = addReader(ctx, 'r@example.org', a);
    addEntry(ctx, a, 'Élection municipale', '', 1);
    addEntry(ctx, a, 'Results', 'The election is over', 2);
    addEntry(ctx, b, 'Election elsewhere', '', 3);
    assert.deepEqual(searchEntries(ctx, u, 'ELECTION').map((e) => e.title), ['Results', 'Élection municipale']);
    assert.equal(searchEntries(ctx, u, 'election over').length, 1, 'every word');
    assert.equal(searchEntries(ctx, u, 'elec').length, 2, 'the last word may be unfinished');
    assert.equal(searchEntries(ctx, u, '').length, 0);
    for (const odd of ['"', 'a" OR "b', 'NEAR(', '*', 'title:x', 'AND', '-']) assert.doesNotThrow(() => searchEntries(ctx, u, odd), odd);
    assert.equal(ftsQuery('What about "water"?', false), '"what" OR "about" OR "water"');
  });

  it('follows changes and erasure', () => {
    const ctx = makeCtx();
    const a = addFeed(ctx, 'https://a.example/f', 'A');
    const u = addReader(ctx, 'r@example.org', a);
    addEntry(ctx, a, 'Alpha');
    ctx.db.prepare("UPDATE entries SET title = 'Beta'").run();
    assert.equal(searchEntries(ctx, u, 'alpha').length, 0);
    assert.equal(searchEntries(ctx, u, 'beta').length, 1);
    ctx.db.prepare('DELETE FROM feeds').run();
    assert.equal((ctx.db.prepare("SELECT COUNT(*) AS n FROM entries_fts WHERE entries_fts MATCH 'beta'").get() as { n: number }).n, 0);
    ctx.db.exec("INSERT INTO entries_fts (entries_fts, rank) VALUES ('integrity-check', 1)");
  });

  it('comes with daily digests', async () => {
    const ctx = makeCtx();
    const u = addReader(ctx, 'r@example.org', addFeed(ctx, 'https://a.example/f', 'A'));
    addEntry(ctx, 1, 'Water <b>');
    await serve(ctx, async (base) => {
      const page = () => fetch(`${base}/m/${signToken(ctx.config.secret, 'manage', u, ctx.now() + HOUR)}/search?q=water`);
      assert.match(await (await page()).text(), /Water &lt;b&gt;/, 'during the trial');
      ctx.clock.t += 40 * DAY;
      assert.equal((await page()).status, 404, 'after it, without a plan');
    });
  });
});

/** A publisher on the business plan holding pub.example, with one feed and `readers` readers. */
function business(readers = 6) {
  const ctx = makeCtx();
  const pub = openPublisher(ctx, 'ed@pub.example', 'en');
  ctx.db.prepare("INSERT INTO publisher_domains (publisher_id, domain, token, verified_at, method, created_at) VALUES (?, 'pub.example', 't', 1, 'dns', 1)").run(pub.id);
  setPlan(ctx, pub.id, 'business', null);
  const feed = addFeed(ctx, 'https://pub.example/feed', 'Pub');
  for (let i = 0; i < readers; i++) addReader(ctx, `r${i}@example.org`, feed);
  return { ctx, pub: pub.id, feed };
}

describe('publisher API', () => {
  it('answers only a valid key on the business plan', async () => {
    const { ctx, pub } = business();
    const key = createApiKey(ctx, pub);
    assert.ok(!JSON.stringify(ctx.db.prepare('SELECT * FROM publishers').get()).includes(key), 'the key itself is not stored');
    await serve(ctx, async (base) => {
      const get = (k: string) => fetch(`${base}/api/v1/feeds`, { headers: { Authorization: `Bearer ${k}` } });
      assert.equal((await fetch(`${base}/api/v1/feeds`)).status, 401);
      assert.equal((await get('fnk_x')).status, 401);
      assert.equal((await get(key)).status, 200);
      const second = createApiKey(ctx, pub);
      assert.equal((await get(key)).status, 401, 'replaced');
      setPlan(ctx, pub, 'pro', null);
      assert.equal((await get(second)).status, 403);
      revokeApiKey(ctx, pub);
      assert.equal((await get(second)).status, 401);
    });
  });

  it('gives counts, never below the floor, never an address', async () => {
    const { ctx, pub } = business();
    const small = addFeed(ctx, 'https://pub.example/small', 'Small');
    addReader(ctx, 'one@example.org', small);
    addFeed(ctx, 'https://other.example/f', 'Other');
    const key = createApiKey(ctx, pub);
    await serve(ctx, async (base) => {
      const text = await (await fetch(`${base}/api/v1/feeds`, { headers: { Authorization: `Bearer ${key}` } })).text();
      const { feeds } = JSON.parse(text) as { feeds: { title: string; subscribers: number | null }[] };
      assert.deepEqual(feeds.map((f) => [f.title, f.subscribers]), [['Pub', 6], ['Small', null]]);
      assert.doesNotMatch(text, /@|Other/);
    });
  });

  it('asks for a subscription to its own feeds, by confirmation, and says nothing of the address', async (t) => {
    const { ctx, pub } = business();
    const site = http.createServer((_req, res) => res.end('<feed xmlns="http://www.w3.org/2005/Atom"><title>Mine</title><id>m</id></feed>'));
    await new Promise<void>((r) => site.listen(0, r));
    t.after(() => {
      site.close();
      site.closeAllConnections();
    });
    ctx.db.prepare("INSERT INTO publisher_domains (publisher_id, domain, token, verified_at, method, created_at) VALUES (?, '127.0.0.1', 't', 1, 'dns', 1)").run(pub);
    const mine = `http://127.0.0.1:${(site.address() as AddressInfo).port}/f`;
    const key = createApiKey(ctx, pub);
    await serve(ctx, async (base) => {
      const post = (body: unknown) => fetch(`${base}/api/v1/subscriptions`, { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: typeof body === 'string' ? body : JSON.stringify(body) });
      assert.equal((await post('{')).status, 400);
      assert.equal((await post('null')).status, 422);
      assert.equal((await post({ email: 'x', feeds: [mine] })).status, 422);
      assert.equal((await post({ email: 'n@example.org', feeds: [] })).status, 422);
      assert.equal((await post({ email: 'n@example.org', feeds: ['https://other.example/f'] })).status, 403);
      const a = await post({ email: 'n@example.org', feeds: [mine], lang: 'fr' });
      assert.equal(a.status, 202);
      await flushSends();
      assert.match(ctx.mailer.messages[0].subject, /Confirmez/);
      ctx.db.prepare("UPDATE subscriptions SET status = 'active'").run();
      const b = await post({ email: 'n@example.org', feeds: [mine] });
      assert.deepEqual([b.status, await b.text()], [202, await a.text()], 'same answer for a subscriber');
    });
  });
});

describe('webhooks', () => {
  let hook: http.Server;
  let url: string;
  let status = 200;
  let got: { headers: http.IncomingHttpHeaders; body: string }[] = [];
  before(async () => {
    hook = http.createServer((req, res) => {
      let body = '';
      req.on('data', (c) => { body += c; });
      req.on('end', () => {
        got.push({ headers: req.headers, body });
        res.writeHead(status).end();
      });
    });
    await new Promise<void>((r) => hook.listen(0, r));
    url = `http://localhost:${(hook.address() as AddressInfo).port}/hook`;
  });
  after(() => {
    hook.close();
    hook.closeAllConnections();
  });
  beforeEach(() => { status = 200; });
  afterEach(() => { got = []; });
  const types = () => got.map((g) => (JSON.parse(g.body) as { type: string }).type);

  it('tells of new entries, signed', async () => {
    const { ctx, pub, feed } = business();
    assert.equal(setWebhook(ctx, pub, url), 'saved');
    addEntry(ctx, feed, 'Before');
    collectEvents(ctx);
    addEntry(ctx, feed, 'After');
    collectEvents(ctx);
    collectEvents(ctx);
    assert.equal(await deliverWebhooks(ctx), 1);
    assert.deepEqual(types(), ['entries.new']);
    assert.match(got[0].body, /After/);
    assert.doesNotMatch(got[0].body, /Before|@/);
    const { webhook_secret: secret } = ctx.db.prepare('SELECT webhook_secret FROM publishers').get() as { webhook_secret: string };
    const [, t, v1] = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(got[0].headers['x-feednotice-signature'] as string)!;
    assert.equal(v1, createHmac('sha256', secret).update(`${t}.${got[0].body}`).digest('hex'));
    assert.equal(await deliverWebhooks(ctx), 0, 'once');
  });

  it('tells when a feed dies and comes back', async () => {
    const { ctx, pub, feed } = business();
    setWebhook(ctx, pub, url);
    collectEvents(ctx);
    ctx.db.prepare("UPDATE feeds SET status = 'dead', last_error = 'HTTP 410' WHERE id = ?").run(feed);
    collectEvents(ctx);
    collectEvents(ctx);
    ctx.db.prepare("UPDATE feeds SET status = 'active' WHERE id = ?").run(feed);
    collectEvents(ctx);
    await deliverWebhooks(ctx);
    assert.deepEqual(types(), ['feed.dead', 'feed.alive']);
  });

  it('sends weekly numbers once the week is over, above the floor only', async () => {
    const { ctx, pub, feed } = business();
    addReader(ctx, 'one@example.org', addFeed(ctx, 'https://pub.example/small', 'Small'));
    setWebhook(ctx, pub, url);
    collectEvents(ctx);
    ctx.db.prepare("INSERT INTO feed_weeks (feed_id, week, confirmed, stopped) VALUES (?, '2026-08-31', 4, 1)").run(feed);
    ctx.clock.t += 7 * DAY;
    collectEvents(ctx);
    collectEvents(ctx);
    await deliverWebhooks(ctx);
    assert.deepEqual(types(), ['feeds.weekly']);
    const { week, feeds } = JSON.parse(got[0].body) as { week: string; feeds: object[] };
    assert.equal(week, '2026-08-31');
    assert.deepEqual(feeds, [{ url: 'https://pub.example/feed', title: 'Pub', subscribers: 6, confirmed: 4, stopped: 1 }]);
  });

  it('retries, then gives up; a new address starts afresh', async () => {
    const { ctx, pub } = business();
    setWebhook(ctx, pub, url);
    enqueue(ctx, pub, 'ping', {});
    status = 500;
    const row = () => ctx.db.prepare('SELECT * FROM webhook_events ORDER BY id DESC').get() as unknown as WebhookRow | undefined;
    await deliverWebhooks(ctx);
    assert.deepEqual([row()!.attempts, row()!.last_error], [1, 'HTTP 500']);
    await deliverWebhooks(ctx);
    assert.equal(got.length, 1, 'not before its time');
    for (let i = 0; i < 10; i++) {
      ctx.clock.t += DAY + MINUTE;
      await deliverWebhooks(ctx);
    }
    assert.equal(got.length, 8);
    assert.equal(row()!.next_at, null);
    enqueue(ctx, pub, 'ping', {});
    setWebhook(ctx, pub, `${url}2`);
    assert.equal(await deliverWebhooks(ctx), 0);
    assert.equal(got.length, 8);
  });

  it('stops with the plan, and refuses unsafe addresses', async () => {
    const { ctx, pub } = business();
    setWebhook(ctx, pub, url);
    enqueue(ctx, pub, 'ping', {});
    setPlan(ctx, pub, 'free', null);
    await deliverWebhooks(ctx);
    assert.equal(got.length, 0);
    assert.equal(setWebhook({ ...ctx, config: { ...ctx.config, allowPrivateFeeds: false } }, pub, 'http://a.example/'), 'webhook-invalid');
    for (const bad of ['https://127.0.0.1/', 'https://[::1]/', 'https://localhost/', 'http://example.org/']) {
      assert.equal((await postJson(bad, '{}', {}, { userAgent: 't' })).ok, false, bad);
    }
  });

  it('is set and tested from the publisher space, business plan only', async () => {
    const { ctx, pub } = business();
    const path = `/p/${signEmailToken(ctx.config.secret, 'ed@pub.example', ctx.now() + HOUR)}`;
    await serve(ctx, async (base) => {
      const act = (fields: Record<string, string>) => fetch(base + path, { method: 'POST', body: new URLSearchParams(fields), redirect: 'manual' });
      const shown = /fnk_[\w-]{43}/.exec(await (await act({ action: 'api-key' })).text());
      assert.ok(shown);
      await act({ action: 'webhook', url });
      await act({ action: 'webhook-test' });
      assert.deepEqual(types(), ['ping']);
      const html = await (await fetch(base + path)).text();
      assert.match(html, /<code>ping<\/code>[^<]*delivered/);
      assert.ok(!html.includes(shown[0]));
      setPlan(ctx, pub, 'pro', null);
      assert.doesNotMatch(await (await fetch(base + path)).text(), /whs_/);
      await act({ action: 'webhook', url: '' });
      assert.equal((ctx.db.prepare('SELECT webhook_url FROM publishers').get() as { webhook_url: string }).webhook_url, url);
    });
  });
});
