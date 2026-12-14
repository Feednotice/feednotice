import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { sendDigests } from '../src/delivery.ts';
import type { ParsedEntry } from '../src/feed/parse.ts';
import { ingestEntries } from '../src/ingest.ts';
import type { Cadence } from '../src/model.ts';
import { purge } from '../src/purge.ts';
import { nextSlot, slotStart } from '../src/schedule.ts';
import { handleMailEvent, setSchedule, unsubscribe } from '../src/subscriptions.ts';
import { setReaderPlan } from '../src/watch.ts';
import { DAY, HOUR, makeCtx, MINUTE, type TestCtx } from './helpers.ts';

function entry(id: string): ParsedEntry {
  return { id, link: `https://x.example/${id}`, title: `Title ${id}`, summary: `Summary ${id}`, published: null };
}

// The test clock starts on Tuesday 1 September 2026, 10:00 UTC (12:00 in Paris). Digests go out
// at 7:00 in Paris (5:00 UTC in summer); weekly ones on Monday.
const TUESDAY_7 = Date.UTC(2026, 8, 2, 5, 1);
const WEDNESDAY_7 = Date.UTC(2026, 8, 3, 5, 1);
const MONDAY_7 = Date.UTC(2026, 8, 7, 5, 1);

interface Setup { ctx: TestCtx; subId: number; publish: (...ids: string[]) => void }

/**
 * A feed, its first read done, and one confirmed reader with this cadence. `trial: false`
 * makes the reader old enough for their free trial to be over.
 */
function setup(cadence: Cadence = 'daily', overrides = {}, opts: { trial?: boolean } = {}): Setup {
  const ctx = makeCtx(overrides);
  const { db } = ctx;
  db.prepare("INSERT INTO feeds (url, title, site_url, created_at) VALUES ('https://x.example/feed', 'Feed X', 'https://x.example/', ?)").run(ctx.now());
  ingestEntries(db, 1, [entry('ancienne')], ctx.now(), { baseline: true });
  const created = opts.trial === false ? ctx.now() - 60 * DAY : ctx.now();
  db.prepare("INSERT INTO subscribers (email, created_at, cadence) VALUES ('lecteur@exemple.fr', ?, ?)").run(created, cadence);
  ctx.clock.t += MINUTE;
  db.prepare("INSERT INTO subscriptions (subscriber_id, feed_id, cadence, status, created_at, confirmed_at) VALUES (1, 1, 'daily', 'active', ?, ?)").run(ctx.now(), ctx.now());
  const known: string[] = ['ancienne'];
  const publish = (...ids: string[]) => {
    ctx.clock.t += 30 * MINUTE;
    known.unshift(...ids.reverse());
    ingestEntries(db, 1, known.map(entry), ctx.now(), { baseline: false });
  };
  return { ctx, subId: 1, publish };
}

const subjects = (ctx: TestCtx, to = 'lecteur@exemple.fr') => ctx.mailer.messages.filter((m) => m.to === to).map((m) => m.subject);

describe('digests', () => {
  it('sends a daily digest at the set time, once, only when there is something new', async () => {
    const { ctx, publish } = setup('daily');
    publish('a', 'b');
    assert.equal((await sendDigests(ctx)).mails, 0, 'not before 7:00 the next day');
    ctx.clock.t = TUESDAY_7;
    assert.deepEqual(await sendDigests(ctx), { mails: 1, entries: 2, failures: 0, deferred: false });
    const mail = ctx.mailer.messages[0];
    assert.match(mail.subject, /^Today's updates \(2 updates\) — Feed X/);
    assert.match(mail.text, /Summary a/);
    assert.match(mail.raw, /^List-Unsubscribe: <https:\/\/service\.test\/u\/1\.[\w-]+>$/m);
    assert.match(mail.raw, /^List-Unsubscribe-Post: List-Unsubscribe=One-Click$/m);
    assert.doesNotMatch(mail.raw, /<img/i);
    assert.equal((await sendDigests(ctx)).mails, 0);
    ctx.clock.t = WEDNESDAY_7;
    assert.equal((await sendDigests(ctx)).mails, 0, 'nothing new, nothing sent');
  });

  it('sends the weekly digest on Monday', async () => {
    const { ctx, publish } = setup('weekly');
    publish('a');
    ctx.clock.t = Date.UTC(2026, 8, 6, 12); // Sunday
    assert.equal((await sendDigests(ctx)).mails, 0);
    ctx.clock.t = MONDAY_7;
    assert.equal((await sendDigests(ctx)).mails, 1);
    assert.match(ctx.mailer.messages[0].subject, /^This week's updates/);
  });

  it('sends the monthly digest on the first of the month, with the whole month in it', async () => {
    const { ctx, publish } = setup('monthly');
    publish('a');
    ctx.clock.t = Date.UTC(2026, 8, 20, 12);
    publish('b');
    ctx.clock.t = Date.UTC(2026, 8, 30, 12);
    assert.equal((await sendDigests(ctx)).mails, 0);
    ctx.clock.t = Date.UTC(2026, 9, 1, 5, 1); // 1 October, 7:01 in Paris
    assert.deepEqual(await sendDigests(ctx), { mails: 1, entries: 2, failures: 0, deferred: false });
    assert.match(ctx.mailer.messages[0].subject, /^This month's updates/);
  });

  it("uses the reader's own hour and day", async () => {
    const { ctx, publish } = setup('weekly');
    setSchedule(ctx, 1, null, 18, 3);
    publish('a');
    ctx.clock.t = Date.UTC(2026, 8, 2, 15, 59); // Wednesday 2 September, 17:59 in Paris
    assert.equal((await sendDigests(ctx)).mails, 0);
    ctx.clock.t = Date.UTC(2026, 8, 2, 16, 1);
    assert.equal((await sendDigests(ctx)).mails, 1);
  });

  it('only looks at a reader again when their next digest is due', async () => {
    const { ctx, publish } = setup('daily');
    publish('a');
    ctx.clock.t = TUESDAY_7;
    await sendDigests(ctx);
    const { next_digest_at: next } = ctx.db.prepare('SELECT next_digest_at FROM subscribers WHERE id = 1').get() as { next_digest_at: number };
    assert.equal(next, Date.UTC(2026, 8, 3, 5, 0));
  });
});

describe('plans and trial', () => {
  it('gives daily digests during the trial, then weekly to a free reader who asked for daily', async () => {
    const { ctx, publish } = setup('daily', {}, { trial: false });
    publish('a');
    ctx.clock.t = TUESDAY_7;
    assert.equal((await sendDigests(ctx)).mails, 0, 'trial over: not daily');
    ctx.clock.t = MONDAY_7;
    assert.equal((await sendDigests(ctx)).mails, 1);
    assert.match(ctx.mailer.messages[0].subject, /^This week's updates/);
  });

  it('gives daily digests to a reader with the daily plan', async () => {
    const { ctx, publish } = setup('daily', {}, { trial: false });
    setReaderPlan(ctx, 1, 'daily', null);
    publish('a');
    ctx.clock.t = TUESDAY_7;
    assert.equal((await sendDigests(ctx)).mails, 1);
  });

  it('gives daily digests to everyone when FREE_CADENCE is daily', async () => {
    const { ctx, publish } = setup('daily', { freeCadence: 'daily' }, { trial: false });
    publish('a');
    ctx.clock.t = TUESDAY_7;
    assert.equal((await sendDigests(ctx)).mails, 1);
  });

  it('announces the end of the trial in its last week, with the link to the plans', async () => {
    const { ctx, publish } = setup('daily', { upgradeUrl: 'https://service.test/pricing' });
    ctx.db.prepare('UPDATE subscribers SET created_at = ?').run(ctx.now() - 25 * DAY);
    publish('a');
    ctx.clock.t = TUESDAY_7;
    await sendDigests(ctx);
    assert.match(ctx.mailer.messages[0].text, /Your free daily digests end on 6 September 2026; after that, you will get a weekly digest\./);
    assert.match(ctx.mailer.messages[0].text, /Get daily digests: https:\/\/service\.test\/pricing/);
  });

  it('tells a reader who asked for daily why they get weekly, when there is a link to give', async () => {
    const { ctx, publish } = setup('daily', { upgradeUrl: 'https://service.test/pricing' }, { trial: false });
    publish('a');
    ctx.clock.t = MONDAY_7;
    await sendDigests(ctx);
    assert.match(ctx.mailer.messages[0].text, /You asked for daily digests: they come with a paid plan, so you get a weekly digest\./);
  });
});

describe('sponsored feeds', () => {
  it('reaches free readers daily when the operator sponsors the feed', async () => {
    const { ctx, publish } = setup('daily', {}, { trial: false });
    ctx.db.prepare('UPDATE feeds SET sponsored = 1').run();
    publish('a');
    ctx.clock.t = TUESDAY_7;
    assert.equal((await sendDigests(ctx)).mails, 1);
  });

  it('never sends more often than the reader chose', async () => {
    const { ctx, publish } = setup('weekly', {}, { trial: false });
    ctx.db.prepare('UPDATE feeds SET sponsored = 1').run();
    publish('a');
    ctx.clock.t = TUESDAY_7;
    assert.equal((await sendDigests(ctx)).mails, 0);
  });

  it("sponsors a paid publisher's readers up to the plan's ceiling, first subscribers first", async () => {
    const { ctx, publish } = setup('daily', { sponsorCeiling: { pro: 1, business: 0 } }, { trial: false });
    const { db } = ctx;
    db.prepare("INSERT INTO publishers (email, plan, created_at) VALUES ('pub@x.example', 'pro', 0)").run();
    db.prepare("INSERT INTO publisher_domains (publisher_id, domain, token, verified_at, created_at) VALUES (1, 'x.example', 't', 1, 0)").run();
    db.prepare("INSERT INTO subscribers (email, created_at, cadence) VALUES ('second@exemple.fr', ?, 'daily')").run(ctx.now() - 60 * DAY);
    ctx.clock.t += MINUTE;
    db.prepare("INSERT INTO subscriptions (subscriber_id, feed_id, cadence, status, created_at, confirmed_at) VALUES (2, 1, 'daily', 'active', ?, ?)").run(ctx.now(), ctx.now());
    publish('a');
    ctx.clock.t = TUESDAY_7;
    await sendDigests(ctx);
    assert.equal(subjects(ctx).length, 1, 'within the ceiling: daily');
    assert.equal(subjects(ctx, 'second@exemple.fr').length, 0, 'beyond it: their own plan (weekly)');
    ctx.clock.t = MONDAY_7;
    await sendDigests(ctx);
    assert.equal(subjects(ctx, 'second@exemple.fr').length, 1);
  });
});

describe('one email per reader', () => {
  it('gathers all the feeds of a reader in one digest, each with its own unsubscribe link', async () => {
    const { ctx, publish } = setup('daily');
    const { db } = ctx;
    db.prepare("INSERT INTO feeds (url, title, site_url, created_at) VALUES ('https://y.example/feed', 'Feed Y', 'https://y.example/', ?)").run(ctx.now());
    ingestEntries(db, 2, [{ ...entry('y0'), link: 'https://y.example/y0' }], ctx.now(), { baseline: true });
    db.prepare("INSERT INTO subscriptions (subscriber_id, feed_id, cadence, status, created_at, confirmed_at) VALUES (1, 2, 'daily', 'active', ?, ?)").run(ctx.now(), ctx.now());
    publish('a');
    ingestEntries(db, 2, [{ ...entry('y1'), link: 'https://y.example/y1' }, { ...entry('y0'), link: 'https://y.example/y0' }], ctx.now(), { baseline: false });
    ctx.clock.t = TUESDAY_7;
    assert.deepEqual(await sendDigests(ctx), { mails: 1, entries: 2, failures: 0, deferred: false });
    const mail = ctx.mailer.messages[0];
    assert.match(mail.subject, /^Your daily digest: 2 updates from 2 feeds/);
    assert.match(mail.text, /== Feed X ==/);
    assert.match(mail.text, /== Feed Y ==/);
    assert.match(mail.raw, /^List-Unsubscribe:\s+<https:\/\/service\.test\/u\/digest\/1\.[\w-]+>$/m);
  });

  it('keeps a digest short: at most N entries per feed, then a link to the website', async () => {
    const { ctx, publish } = setup('daily', { digestMaxPerFeed: 3 });
    publish('a', 'b', 'c', 'd', 'e');
    ctx.clock.t = TUESDAY_7;
    assert.deepEqual(await sendDigests(ctx), { mails: 1, entries: 5, failures: 0, deferred: false });
    const { text } = ctx.mailer.messages[0];
    assert.equal(text.match(/^\* Title /gm)?.length, 3);
    assert.match(text, /^2 more on x\.example: https:\/\/x\.example\/$/m);
    ctx.clock.t = WEDNESDAY_7;
    assert.equal((await sendDigests(ctx)).entries, 0, 'the others count as sent');
  });

  it('leaves the summaries out of a digest too large to be read whole', async () => {
    const { ctx, publish } = setup('daily', { digestMaxBytes: 3_000 });
    publish(...Array.from({ length: 8 }, (_, i) => `long${i}`));
    ctx.db.prepare('UPDATE entries SET summary = ?').run('word '.repeat(300));
    ctx.clock.t = TUESDAY_7;
    await sendDigests(ctx);
    const { text } = ctx.mailer.messages[0];
    assert.equal(text.match(/^\* Title /gm)?.length, 8);
    assert.doesNotMatch(text, /word word/);
  });
});

describe('sending safety', () => {
  it('retries after a send failure, without duplicates', async () => {
    const { ctx, publish } = setup('daily');
    publish('a');
    ctx.clock.t = TUESDAY_7;
    ctx.mailer.failNext = 1;
    assert.deepEqual(await sendDigests(ctx), { mails: 0, entries: 0, failures: 1, deferred: false });
    assert.equal((await sendDigests(ctx)).mails, 0, 'not before the delay');
    ctx.clock.t += 20 * MINUTE;
    assert.deepEqual(await sendDigests(ctx), { mails: 1, entries: 1, failures: 0, deferred: false });
    ctx.clock.t += 20 * MINUTE;
    assert.equal((await sendDigests(ctx)).mails, 0);
  });

  it('never sends twice, even if the process dies while sending', async () => {
    const { ctx, publish } = setup('daily');
    publish('a');
    // Simulates a crash: the "sending" row is written, the send is never acknowledged.
    ctx.db.prepare("INSERT INTO deliveries (subscription_id, entry_id, status, updated_at) VALUES (1, 2, 'sending', ?)").run(ctx.now());
    ctx.clock.t = TUESDAY_7;
    assert.equal((await sendDigests(ctx)).mails, 0);
  });

  it('sends neither the backlog nor what appeared before the subscription request', async () => {
    const { ctx, publish } = setup('daily');
    ctx.db.prepare("INSERT INTO subscribers (email, created_at) VALUES ('tard@exemple.fr', ?)").run(ctx.now());
    publish('a');
    ctx.clock.t += MINUTE;
    ctx.db.prepare("INSERT INTO subscriptions (subscriber_id, feed_id, cadence, status, created_at, confirmed_at) VALUES (2, 1, 'daily', 'active', ?, ?)").run(ctx.now(), ctx.now());
    publish('b');
    ctx.clock.t = TUESDAY_7;
    await sendDigests(ctx);
    assert.match(subjects(ctx, 'tard@exemple.fr')[0] ?? '', /\(1 update\)/);
    assert.match(subjects(ctx)[0] ?? '', /\(2 updates\)/);
  });

  it('stops writing to an address suspended after a bounce', async () => {
    const { ctx, publish } = setup('daily');
    handleMailEvent(ctx, 'Lecteur@Exemple.fr', 'hard_bounce');
    publish('a');
    ctx.clock.t = TUESDAY_7;
    assert.equal((await sendDigests(ctx)).mails, 0);
  });

  it('erases the address and keeps a fingerprint after a complaint', () => {
    const { ctx } = setup();
    handleMailEvent(ctx, 'lecteur@exemple.fr', 'complaint');
    assert.equal(ctx.db.prepare('SELECT COUNT(*) AS n FROM subscribers').get()?.n, 0);
    const row = ctx.db.prepare('SELECT email_hash FROM suppressions').get() as { email_hash: string };
    assert.doesNotMatch(row.email_hash, /exemple/);
  });

  it('does not catch up beyond fourteen days in a daily digest', async () => {
    const { ctx, publish } = setup('daily');
    publish('a');
    // The service was down: no digest for over two weeks.
    ctx.clock.t += 15 * DAY;
    publish('b');
    ctx.clock.t = slotStart(ctx.now() + DAY, ctx.config.timeZone, 7, 'daily', 1) + MINUTE;
    await sendDigests(ctx);
    assert.match(subjects(ctx)[0] ?? '', /\(1 update\)/);
  });

  it('leaves for the next round what the sending cap holds back', async () => {
    const { ctx, publish } = setup('daily', { mailMaxPerHour: 3 });
    for (const n of [2, 3, 4]) {
      ctx.db.prepare('INSERT INTO subscribers (email, created_at) VALUES (?, ?)').run(`r${n}@exemple.fr`, ctx.now());
      ctx.db.prepare("INSERT INTO subscriptions (subscriber_id, feed_id, cadence, status, created_at, confirmed_at) VALUES (?, 1, 'daily', 'active', ?, ?)").run(n, ctx.now(), ctx.now());
    }
    publish('a');
    ctx.clock.t = TUESDAY_7;
    assert.equal((await sendDigests(ctx)).deferred, true);
    for (let i = 0; i < 3; i++) {
      ctx.clock.t += 2 * HOUR;
      await sendDigests(ctx);
    }
    assert.equal(new Set(ctx.mailer.messages.map((m) => m.to)).size, 4);
    assert.equal(ctx.mailer.messages.length, 4, 'once each');
  });
});

describe('language', () => {
  it('writes to each reader in their own language', async () => {
    const { ctx, publish } = setup('daily');
    ctx.db.prepare("UPDATE subscribers SET locale = 'fr'").run();
    publish('a', 'b');
    ctx.clock.t = TUESDAY_7;
    await sendDigests(ctx);
    const mail = ctx.mailer.messages[0];
    assert.match(mail.subject, /^Les nouveautés du jour \(2 nouveautés\) — Feed X/);
    assert.match(mail.text, /Se désabonner en un clic : https:\/\/service\.test\/u\//);
    assert.match(mail.fromName, /^Feed X via Example Feeds$/);
  });
});

describe('digest times', () => {
  const iso = (t: number) => new Date(t).toISOString();

  it('computes slots in the Paris time zone, summer and winter time', () => {
    assert.equal(iso(slotStart(Date.UTC(2026, 8, 2, 12), 'Europe/Paris', 7, 'daily', 1)), '2026-09-02T05:00:00.000Z');
    assert.equal(iso(slotStart(Date.UTC(2026, 8, 2, 4), 'Europe/Paris', 7, 'daily', 1)), '2026-09-01T05:00:00.000Z');
    assert.equal(iso(slotStart(Date.UTC(2026, 0, 15, 12), 'Europe/Paris', 7, 'daily', 1)), '2026-01-15T06:00:00.000Z');
    // On Wednesday 2 September 2026, the last Monday 7:00 is 31 August.
    assert.equal(iso(slotStart(Date.UTC(2026, 8, 2, 12), 'Europe/Paris', 7, 'weekly', 1)), '2026-08-31T05:00:00.000Z');
    assert.equal(iso(slotStart(Date.UTC(2026, 8, 2, 12), 'Europe/Paris', 7, 'monthly', 1)), '2026-09-01T05:00:00.000Z');
    assert.equal(iso(slotStart(Date.UTC(2026, 8, 1, 4), 'Europe/Paris', 7, 'monthly', 1)), '2026-08-01T05:00:00.000Z');
    assert.equal(iso(slotStart(Date.UTC(2027, 0, 1, 4), 'Europe/Paris', 7, 'monthly', 1)), '2026-12-01T06:00:00.000Z');
  });

  it('finds the next slot across a change of time and of year', () => {
    assert.equal(iso(nextSlot(Date.UTC(2026, 9, 24, 12), 'Europe/Paris', 7, 'daily', 1)), '2026-10-25T06:00:00.000Z');
    assert.equal(iso(nextSlot(Date.UTC(2026, 11, 15, 12), 'Europe/Paris', 7, 'monthly', 1)), '2027-01-01T06:00:00.000Z');
    assert.equal(iso(nextSlot(Date.UTC(2026, 8, 2, 12), 'Europe/Paris', 7, 'weekly', 1)), '2026-09-07T05:00:00.000Z');
  });
});

describe('erasure', () => {
  it('erases the address with the last subscription, and the feed nobody follows', () => {
    const { ctx, subId } = setup();
    unsubscribe(ctx, subId);
    assert.equal(ctx.db.prepare('SELECT COUNT(*) AS n FROM subscribers').get()?.n, 0);
    purge(ctx);
    assert.equal(ctx.db.prepare('SELECT COUNT(*) AS n FROM feeds').get()?.n, 0);
    assert.equal(ctx.db.prepare('SELECT COUNT(*) AS n FROM entries').get()?.n, 0);
  });

  it('erases requests never confirmed', () => {
    const ctx = makeCtx();
    ctx.db.prepare("INSERT INTO feeds (url, title, created_at) VALUES ('https://x.example/feed', 'x', 0)").run();
    ctx.db.prepare("INSERT INTO subscribers (email, created_at) VALUES ('jamais@exemple.fr', ?)").run(ctx.now());
    ctx.db.prepare("INSERT INTO subscriptions (subscriber_id, feed_id, cadence, created_at) VALUES (1, 1, 'weekly', ?)").run(ctx.now());
    ctx.clock.t += 6 * DAY;
    assert.equal(purge(ctx).subscribers, 0);
    ctx.clock.t += DAY + HOUR;
    assert.deepEqual(purge(ctx), { publishers: 0, pendingSubscriptions: 1, subscribers: 1, feeds: 1, deadFeedSubscriptions: 0 });
  });
});

describe('publisher ceiling notices', () => {
  it('tells a publisher past their ceiling twice, a month apart, then stops', async () => {
    const { sendCeilingNotices } = await import('../src/schedule.ts');
    const { ctx } = setup('daily', { sponsorCeiling: { pro: 1, business: 0 } });
    const { db } = ctx;
    db.prepare("INSERT INTO publishers (email, plan, created_at) VALUES ('pub@x.example', 'pro', 0)").run();
    db.prepare("INSERT INTO publisher_domains (publisher_id, domain, token, verified_at, created_at) VALUES (1, 'x.example', 't', 1, 0)").run();
    assert.equal(await sendCeilingNotices(ctx), 0, 'one subscriber: within the ceiling');
    db.prepare("INSERT INTO subscribers (email, created_at) VALUES ('second@exemple.fr', 0)").run();
    db.prepare("INSERT INTO subscriptions (subscriber_id, feed_id, cadence, status, created_at, confirmed_at) VALUES (2, 1, 'daily', 'active', 0, 0)").run();
    ctx.clock.t += DAY;
    assert.equal(await sendCeilingNotices(ctx), 1);
    const mail = ctx.mailer.messages.at(-1);
    assert.equal(mail?.to, 'pub@x.example');
    assert.match(mail?.text ?? '', /Your feeds now have 2 subscribers\. Your Pro plan offers daily digests to\s+your first 1 subscribers/);
    assert.equal(await sendCeilingNotices(ctx), 0, 'once a day at most');
    ctx.clock.t += 10 * DAY;
    assert.equal(await sendCeilingNotices(ctx), 0, 'not before a month');
    ctx.clock.t += 25 * DAY;
    assert.equal(await sendCeilingNotices(ctx), 1);
    ctx.clock.t += 40 * DAY;
    assert.equal(await sendCeilingNotices(ctx), 0, 'twice at most');
  });
});
