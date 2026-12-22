// How emails look: styles, publishers' branding, readable colours, nothing loaded from a server.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadConfig } from '../src/config.ts';
import { sendDigests } from '../src/delivery.ts';
import { contrast, imageSize, letter, readable, textOn } from '../src/mail/design.ts';
import { renderConfirmationMail, renderManageLinkMail, renderMergedDigestMail } from '../src/mail/render.ts';
import type { EntryRow, FeedRow } from '../src/model.ts';
import { feedBranding, mailBranding, openPublisher, setLogo, setMailLook, setPlan } from '../src/publishers.ts';
import { setMailStyle } from '../src/subscriptions.ts';
import { signEmailToken, signToken } from '../src/tokens.ts';
import { createServer } from '../src/web/server.ts';
import { DAY, makeCtx, type TestCtx } from './helpers.ts';

/** The header of a PNG is all that is read. */
function png(width: number, height: number, bytes = 200): Buffer {
  const b = Buffer.alloc(bytes);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b);
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  return b;
}

const feedRow = (id: number, title = `Feed ${id}`) => ({ id, title, url: `https://f${id}.example/feed.xml`, site_url: null }) as FeedRow;
const entry = (id: number, summary = 'A short summary.') => ({ id, title: `Title ${id}`, link: `https://f.example/${id}`, summary, published_at: Date.UTC(2026, 8, 1) }) as EntryRow;

/** A paying publisher on blog.example with a logo, one feed, one reader, one new entry. */
async function publisherSetup(ctx: TestCtx, logo = png(300, 100)) {
  const { db, clock } = ctx;
  const pub = openPublisher(ctx, 'editor@blog.example', 'en');
  db.prepare("UPDATE publishers SET name = 'The Blog' WHERE id = ?").run(pub.id);
  db.prepare("INSERT INTO publisher_domains (publisher_id, domain, token, verified_at, method, created_at) VALUES (?, 'blog.example', 't', ?, 'dns', ?)").run(pub.id, clock.t, clock.t);
  setPlan(ctx, pub.id, 'pro', null);
  assert.equal(await setLogo(ctx, pub.id, 'https://blog.example/logo.png', { fetchBytes: async () => logo }), 'logo-saved');
  setMailLook(ctx, pub.id, { color: '#FFD500', font: 'sans', tagline: 'Since\n1998 <b>' });
  db.prepare("INSERT INTO feeds (id, url, title, created_at, next_fetch_at, served_host) VALUES (1, 'https://blog.example/feed.xml', 'The Blog', ?, 0, 'blog.example')").run(clock.t);
  db.prepare("INSERT INTO subscribers (id, email, created_at) VALUES (1, 'a@example.org', ?)").run(clock.t);
  db.prepare("INSERT INTO subscriptions (id, subscriber_id, feed_id, cadence, status, created_at, confirmed_at) VALUES (1, 1, 1, 'daily', 'active', ?, ?)").run(clock.t, clock.t);
  db.prepare("INSERT INTO entries (id, feed_id, title, summary, link, link_title_hash, content_hash, first_seen_at, in_feed, baseline) VALUES (1, 1, 'Hello', 'Some words', 'https://blog.example/1', 'x', 'y', ?, 1, 0)").run(clock.t + 1);
  return pub.id;
}

describe('email design', () => {
  it('keeps text readable whatever the colour', () => {
    for (const c of ['#ffd500', '#ffffff', '#000000', '#e07a2e', '#808080', '#1e5f74', '#00ff00']) {
      assert.ok(contrast(readable(c, '#ffffff'), '#ffffff') >= 4.5, `${c} on white`);
      assert.ok(contrast(readable(c, '#202324'), '#202324') >= 4.5, `${c} on dark`);
      assert.ok(contrast(textOn(c), c) >= 4.5, `text on ${c}`);
    }
    assert.equal(readable('#1e5f74', '#ffffff'), '#1e5f74', 'already readable: unchanged');
  });

  it('reads the size of PNG and JPEG images, and of nothing else', () => {
    assert.deepEqual(imageSize(png(300, 100)), { width: 300, height: 100 });
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, 0xff, 0xc0, 0, 11, 8, 0, 50, 0, 120, 1, 0, 0, 0, 0]);
    assert.deepEqual(imageSize(jpeg), { width: 120, height: 50 });
    assert.equal(imageSize(Buffer.from('RIFF0000WEBPVP8 0000000000000000')), null);
    assert.equal(imageSize(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])), null, 'a zero length does not loop');
    assert.equal(imageSize(png(0, 0)), null);
  });

  it('gives each style its own content', () => {
    const { config } = makeCtx();
    const sections = [{ subscriptionId: 1, feed: feedRow(1), entries: [entry(1), entry(2)] }, { subscriptionId: 2, feed: feedRow(2), entries: [entry(3)] }];
    const render = (style: 'classic' | 'compact' | 'large' | 'text') => renderMergedDigestMail(config, 'en', sections, 'a@example.org', 1, 'weekly', null, style);
    assert.match(render('classic').html as string, /A short summary/);
    assert.match(render('large').html as string, /font:20px/);
    assert.equal(render('text').html, undefined);
    assert.match(render('text').text, /A short summary/);
    const compact = render('compact');
    assert.doesNotMatch(compact.text + compact.html, /A short summary/);
    for (const s of ['classic', 'compact', 'large'] as const) {
      const html = render(s).html as string;
      assert.doesNotMatch(html, /<img|<script|url\(|@import|undefined|NaN/);
      assert.equal(html.match(/\/u\/[\w.-]+"/g)?.length, 2, 'an unsubscribe link per feed');
      assert.match(html, /\/u\/digest\//);
    }
  });

  it('stays under the size where Gmail clips emails, markup included', () => {
    const { config } = makeCtx();
    const long = 'word '.repeat(80);
    const sections = Array.from({ length: 14 }, (_, i) => ({ subscriptionId: i + 1, feed: feedRow(i + 1), entries: Array.from({ length: 10 }, (_, j) => entry(i * 10 + j, long)) }));
    const html = renderMergedDigestMail(config, 'en', sections, 'a@example.org', 1, 'weekly').html as string;
    const size = Buffer.byteLength(html);
    assert.ok(size < 102_000, `${size} bytes`);
    assert.match(html, /word word/, 'some summaries are kept');
  });

  it('escapes everything that comes from feeds and publishers', () => {
    const { config } = makeCtx();
    const evil = '<img src=x onerror=alert(1)>"\'';
    const branding = { name: evil, color: '#ffd500', font: 'sans' as const, tagline: evil, logo: null };
    const e = { ...entry(1, evil), title: evil, link: 'https://f.example/"><script>' } as EntryRow;
    const digest = renderMergedDigestMail(config, 'en', [{ subscriptionId: 1, feed: feedRow(1, evil), entries: [e], branding }, { subscriptionId: 2, feed: feedRow(2), entries: [e] }], 'a@example.org', 1, 'weekly').html as string;
    const confirm = renderConfirmationMail(config, 'en', feedRow(1, evil), 'a@example.org', 'https://service.test/c/abc', 'weekly', { name: evil, text: `${evil}\n\nhttps://evil.example/` }, { branding }).html as string;
    for (const html of [digest, confirm]) assert.doesNotMatch(html, /<img|<script/);
    assert.doesNotMatch(confirm, /href="https:\/\/evil/, "a publisher's address is not made clickable");
  });

  it('turns the main link of a letter into a button, and leaves the text as it was', () => {
    const { config } = makeCtx();
    const mail = renderManageLinkMail(config, 'en', 'a@example.org', 'https://service.test/m/tok.en');
    assert.match(mail.html as string, /<a href="https:\/\/service\.test\/m\/tok\.en" style="display:inline-block/);
    assert.match(mail.text, /\n {2}https:\/\/service\.test\/m\/tok\.en\n/);
    assert.equal(renderManageLinkMail(config, 'en', 'a@example.org', 'https://service.test/m/x', 'text').html, undefined);
    const other = letter({ locale: 'en', service: 'S', color: '#3d5570', style: 'classic' }, 'T', 'See https://service.test.evil.example/x', null, 'https://service.test');
    assert.doesNotMatch(other, /<a /, 'a look-alike host is not ours');
  });

  it('checks MAIL_COLOR', () => {
    assert.equal(loadConfig({ MAIL_COLOR: '#1E5F74' }).mailColor, '#1e5f74');
    assert.throws(() => loadConfig({ MAIL_COLOR: 'teal' }), /MAIL_COLOR/);
  });
});

describe("publishers' look in emails", () => {
  it('puts the logo inside the email, with the colour, font and tagline', async () => {
    const ctx = makeCtx();
    await publisherSetup(ctx);
    ctx.clock.t += DAY;
    assert.equal((await sendDigests(ctx)).mails, 1);
    const mail = ctx.mailer.messages[0];
    const cid = mail.attachments?.[0].cid as string;
    assert.equal(mail.attachments?.length, 1);
    assert.match(mail.html as string, new RegExp(`<img src="cid:${cid}" alt="" width="120" height="40"`));
    assert.match(mail.html as string, /bgcolor="#ffd500"/);
    assert.match(mail.html as string, /Since 1998 b/);
    assert.match(mail.html as string, /Helvetica/);
    assert.match(mail.raw, new RegExp(`Content-Id: <${cid}>`, 'i'));
    assert.match(mail.raw, /Content-Disposition: inline/i);
    assert.doesNotMatch(mail.html as string, /src="http/);
  });

  it("follows the reader's style first", async () => {
    const ctx = makeCtx();
    await publisherSetup(ctx);
    setMailStyle(ctx, 1, 'text');
    setMailStyle(ctx, 1, 'fancy');
    ctx.clock.t += DAY;
    await sendDigests(ctx);
    const mail = ctx.mailer.messages[0];
    assert.equal(mail.html, undefined);
    assert.equal(mail.attachments, undefined);
    assert.doesNotMatch(mail.raw, /multipart|text\/html/);
  });

  it('stops with the plan, and never goes to a feed another host serves', async () => {
    const ctx = makeCtx();
    const id = await publisherSetup(ctx);
    const feed = { url: 'https://blog.example/feed.xml', served_host: 'blog.example' };
    assert.equal(feedBranding(ctx, feed)?.name, 'The Blog');
    assert.equal(feedBranding(ctx, { ...feed, served_host: 'elsewhere.example' }), null, 'an open redirect');
    assert.equal(feedBranding(ctx, { ...feed, served_host: null }), null, 'not read since the upgrade');
    setPlan(ctx, id, 'free', null);
    assert.equal(feedBranding(ctx, feed), null);
  });

  it('leaves heavy logos out of emails', async () => {
    const ctx = makeCtx();
    const id = await publisherSetup(ctx, png(300, 100, 60_000));
    const pub = ctx.db.prepare('SELECT * FROM publishers WHERE id = ?').get(id) as never;
    assert.equal(mailBranding(ctx, pub)?.logo, null);
  });
});

describe('choosing and previewing', () => {
  async function serve(ctx: TestCtx, run: (base: string) => Promise<void>) {
    const server = createServer(ctx);
    await new Promise<void>((r) => server.listen(0, r));
    try {
      await run(`http://localhost:${(server.address() as { port: number }).port}`);
    } finally {
      server.close();
      server.closeAllConnections();
    }
  }

  it('lets a reader choose a style, after seeing an example of each', async () => {
    const ctx = makeCtx();
    await publisherSetup(ctx);
    const token = signToken(ctx.config.secret, 'manage', 1, ctx.clock.t + DAY);
    await serve(ctx, async (base) => {
      assert.match(await (await fetch(`${base}/m/${token}`)).text(), /value="classic" checked/);
      const res = await fetch(`${base}/m/${token}`, { method: 'POST', body: new URLSearchParams({ action: 'style', style: 'large' }), redirect: 'manual' });
      assert.equal(res.status, 303);
      assert.match(await (await fetch(`${base}/m/${token}`)).text(), /value="large" checked/);
      for (const style of ['classic', 'compact', 'large']) {
        const page = await fetch(`${base}/email-preview?style=${style}`);
        assert.match(page.headers.get('content-security-policy') as string, /default-src 'none'; style-src 'unsafe-inline'/);
        const html = await page.text();
        assert.match(html, /The Small Garden/);
        assert.doesNotMatch(html, /href="[^#]/, 'links of an example lead nowhere');
      }
      assert.match((await fetch(`${base}/email-preview?style=text`)).headers.get('content-type') as string, /^text\/plain/);
    });
  });

  it('lets a paying publisher set and see their look; a free one cannot', async () => {
    const ctx = makeCtx();
    const id = await publisherSetup(ctx);
    const token = signEmailToken(ctx.config.secret, 'editor@blog.example', ctx.clock.t + DAY);
    const save = (base: string, color: string) => fetch(`${base}/p/${token}`, { method: 'POST', body: new URLSearchParams({ action: 'mail', color, font: 'mono', tagline: 'Hi' }), redirect: 'manual' });
    await serve(ctx, async (base) => {
      await save(base, '#123456');
      const digest = await (await fetch(`${base}/p/${token}/digest`)).text();
      assert.match(digest, /bgcolor="#123456"/);
      assert.match(digest, /src="data:image\/png;base64,/);
      assert.match(await (await fetch(`${base}/p/${token}/confirmation`)).text(), /bgcolor="#123456"/);
      setPlan(ctx, id, 'free', null);
      await save(base, '#ff0000');
      assert.equal((ctx.db.prepare('SELECT mail_color FROM publishers').get() as { mail_color: string }).mail_color, '#123456');
      assert.doesNotMatch(await (await fetch(`${base}/p/${token}/digest`)).text(), /#123456/);
      assert.equal((await fetch(`${base}/p/wrong/digest`)).status, 404);
    });
  });
});
