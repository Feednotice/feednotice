// Several feeds at once: links that name more than one, OPML in and out, sharing.

import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { flushSends } from '../src/mail/quota.ts';
import { buildOpml, parseOpml } from '../src/opml.ts';
import { signToken } from '../src/tokens.ts';
import { createServer } from '../src/web/server.ts';
import { buttonCode } from '../src/web/views.ts';
import { DAY, makeCtx, type TestCtx } from './helpers.ts';

const atom = (n: string) => `<feed xmlns="http://www.w3.org/2005/Atom"><title>Feed ${n}</title><id>x:${n}</id><entry><id>x:${n}:1</id><title>Item of ${n}</title><updated>2026-08-01T00:00:00Z</updated></entry></feed>`;

describe('OPML', () => {
  it('reads every feed, whatever the folders and the case of the names', () => {
    const feeds = parseOpml(`<?xml version="1.0"?><opml version="1.0"><head><title>t</title></head><body>
      <outline text="News"><outline text="A &amp; B" xmlUrl="https://a.example/feed"/><outline text="deep"><outline title="C" xmlurl="c.example/rss"/></outline></outline>
      <outline text="again" xmlUrl="https://a.example/feed"/><outline text="bad" xmlUrl="ftp://x.example/"/></body></opml>`);
    assert.deepEqual(feeds, [{ url: 'https://a.example/feed', title: 'A & B' }, { url: 'https://c.example/rss', title: 'C' }]);
  });
  it('refuses anything else', () => {
    for (const bad of ['', 'hello', '<rss><channel/></rss>', '<!DOCTYPE x [<!ENTITY a "b">]><opml><body/></opml>', '<opml><body>']) assert.equal(parseOpml(bad), null, bad);
    assert.deepEqual(parseOpml('<opml version="2.0"><body/></opml>'), []);
  });
  it('survives very deep folders', () => {
    const n = 90;
    const xml = `<opml><body>${'<outline text="f">'.repeat(n)}<outline text="x" xmlUrl="https://x.example/"/>${'</outline>'.repeat(n)}</body></opml>`;
    assert.equal(parseOpml(xml)?.length, 1);
  });
  it('writes what it reads', () => {
    const feeds = [{ url: 'https://a.example/?x=1&y=2', title: 'A "quoted" <title>', siteUrl: null }, { url: 'https://b.example/', title: 'B', siteUrl: 'https://b.example/' }];
    assert.deepEqual(parseOpml(buildOpml('S & co', feeds, 0)), feeds.map(({ url, title }) => ({ url, title })));
  });
});

describe('several feeds, one confirmation', () => {
  let ctx: TestCtx;
  let app: http.Server;
  let site: http.Server;
  let base: string;
  let feeds: string;
  before(async () => {
    site = http.createServer((req, res) => {
      const m = /^\/([a-z]\d*)$/.exec(req.url ?? '');
      if (!m) return void res.writeHead(404).end();
      res.writeHead(200, { 'Content-Type': 'application/atom+xml' }).end(atom(m[1]));
    });
    await new Promise<void>((r) => site.listen(0, r));
    feeds = `http://localhost:${(site.address() as AddressInfo).port}`;
    ctx = makeCtx();
    app = createServer(ctx);
    await new Promise<void>((r) => app.listen(0, r));
    base = `http://localhost:${(app.address() as AddressInfo).port}`;
  });
  after(() => {
    for (const s of [app, site]) {
      s.close();
      s.closeAllConnections();
    }
  });
  const count = (sql: string) => (ctx.db.prepare(`SELECT COUNT(*) AS n FROM ${sql}`).get() as { n: number }).n;
  const opmlForm = (urls: string[], fields: Record<string, string> = {}) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(fields)) f.set(k, v);
    f.set('opml', new Blob([buildOpml('t', urls.map((url) => ({ url, title: '', siteUrl: null })), 0)]), 'feeds.opml');
    return f;
  };

  it('shows every feed of the link, and those it cannot read', async () => {
    const html = await (await fetch(`${base}/s?feed=${feeds}/a&feed=${feeds}/b&feed=${feeds}/404&feed=${feeds}/a`)).text();
    assert.match(html, /Follow these 2 feeds by email/);
    assert.match(html, /Item of b/);
    assert.match(html, /404: cannot be read right now/);
    assert.equal(html.match(/type="checkbox"/g)?.length, 2);
  });

  it('sends one email; one click confirms them all, and nothing else', async () => {
    // Someone else's pending request for the same address must not be confirmed along the way.
    await fetch(`${base}/s`, { method: 'POST', body: new URLSearchParams({ feed: `${feeds}/z`, email: 'r@example.org' }) });
    const body = new URLSearchParams([['feed', `${feeds}/a`], ['feed', `${feeds}/b`], ['email', 'r@example.org']]);
    assert.equal((await fetch(`${base}/s`, { method: 'POST', body })).status, 200);
    await flushSends();
    const mail = ctx.mailer.messages.at(-1)!;
    assert.match(mail.subject, /2 feeds/);
    assert.match(mail.text, /Feed a \(localhost\)[\s\S]*Feed b/);
    const path = new URL(/https:\S+\/c\/all\/\S+/.exec(mail.text)![0]).pathname;
    assert.match(await (await fetch(base + path)).text(), /<li>Feed a<\/li><li>Feed b<\/li>/);
    assert.equal(count("subscriptions WHERE status = 'active'"), 0, 'opening the link confirms nothing');
    assert.match(await (await fetch(base + path, { method: 'POST' })).text(), /these 2 feeds/);
    assert.equal(count("subscriptions WHERE status = 'active'"), 2);
    assert.equal(count("subscriptions WHERE status = 'pending'"), 1, 'the other request still waits');
    assert.equal((await fetch(`${base}/c/all/1.zzzz.AAAA`)).status, 404);
  });

  it('checks the address and answers the same for a known one', async () => {
    const post = (email: string) => fetch(`${base}/s`, { method: 'POST', body: new URLSearchParams([['feed', `${feeds}/a`], ['feed', `${feeds}/b`], ['email', email]]) });
    assert.equal((await post('nope')).status, 422);
    const known = await (await post('r@example.org')).text();
    const unknown = await (await post('new@example.org')).text();
    assert.equal(known, unknown);
    await flushSends();
    assert.match(ctx.mailer.messages.find((m) => m.to === 'r@example.org' && /already/.test(m.subject))!.text, /Feed a/);
  });

  it('imports an OPML file for a visitor, by confirmation', async () => {
    assert.equal((await fetch(`${base}/import`, { method: 'POST', body: opmlForm([], { email: 'o@example.org' }) })).status, 422);
    assert.equal((await fetch(`${base}/import`, { method: 'POST', body: new URLSearchParams({ email: 'o@example.org' }) })).status, 400);
    const res = await fetch(`${base}/import`, { method: 'POST', body: opmlForm([`${feeds}/c`, `${feeds}/d`, `${feeds}/404`], { email: 'o@example.org', lang: 'fr' }) });
    assert.equal(res.status, 200);
    await flushSends();
    const mail = ctx.mailer.messages.at(-1)!;
    assert.equal(mail.to, 'o@example.org');
    assert.match(mail.text, /laissés de côté[\s\S]*\/404/);
  });

  it('imports at once from the account page, and exports', async () => {
    const id = (ctx.db.prepare("SELECT id FROM subscribers WHERE email = 'r@example.org'").get() as { id: number }).id;
    const token = signToken(ctx.config.secret, 'manage', id, ctx.clock.t + DAY);
    const html = await (await fetch(`${base}/m/${token}/import`, { method: 'POST', body: opmlForm([`${feeds}/a`, `${feeds}/e`, `${feeds}/z`, `${feeds}/404`]) })).text();
    assert.match(html, /2 feeds added, 1 already followed/);
    assert.match(html, /\/404/);
    const out = await fetch(`${base}/m/${token}/feeds.opml`);
    assert.match(out.headers.get('content-disposition') as string, /feeds\.opml/);
    assert.deepEqual(parseOpml(await out.text())?.map((f) => f.title).sort(), ['Feed a', 'Feed b', 'Feed e', 'Feed z']);
    assert.equal((await fetch(`${base}/m/1.x.y/feeds.opml`)).status, 404);
  });

  it('gives publishers a form that works as pasted', async () => {
    const { formHtml, link } = buttonCode(ctx.config, [`${feeds}/a`, `${feeds}/b`], { readers: 'fr', color: '#123456' });
    assert.equal(new URL(link).searchParams.getAll('feed').length, 2);
    assert.doesNotMatch(formHtml, /<script|style=/);
    const fields = [...formHtml.matchAll(/name="(\w+)" value="([^"]*)"/g)].map((x) => [x[1], x[2]]);
    const res = await fetch(`${base}/s`, { method: 'POST', headers: { Origin: 'https://blog.example' }, body: new URLSearchParams([...fields, ['email', 'f@example.org']]) });
    assert.match(await res.text(), /lang="fr"/);
    await flushSends();
    assert.equal(ctx.mailer.messages.at(-1)!.to, 'f@example.org');
    assert.match(await (await fetch(`${base}/publishers?feed=${feeds}/a&more=${feeds}/b`)).text(), /feed=[^&]*%2Fa&amp;feed=[^&]*%2Fb/);
  });

  it('takes what a phone shares, and describes itself as an app', async () => {
    const to = async (q: Record<string, string>) => fetch(`${base}/share?${new URLSearchParams(q)}`, { redirect: 'manual' });
    assert.equal((await to({ url: 'https://x.example/p' })).headers.get('location'), `/s?feed=${encodeURIComponent('https://x.example/p')}`);
    assert.equal((await to({ text: 'Look: https://x.example/p?a=1 nice', title: 'T' })).headers.get('location'), `/s?feed=${encodeURIComponent('https://x.example/p?a=1')}`);
    assert.equal((await to({ text: 'no address' })).status, 422);
    assert.match(await (await to({})).text(), /javascript:location\.href=/);
    const manifest = await fetch(`${base}/manifest.webmanifest`);
    assert.match(manifest.headers.get('content-type') as string, /application\/manifest\+json/);
    assert.equal(((await manifest.json()) as { share_target: { action: string } }).share_target.action, '/share');
    assert.match(manifest.headers.get('content-security-policy') as string, /manifest-src 'self'/);
  });
});
