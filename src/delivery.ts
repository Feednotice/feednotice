// Sending. Each reader gets one email per period: their digest, gathering every feed with
// something due (src/schedule.ts says how often). The deliveries table guarantees an entry is
// sent at most once per subscription: the row is written ("sending") and committed BEFORE
// sending. If the process dies in between, the entry is lost for that subscriber rather than
// sent twice: the "at most once" choice.

import { takeBriefing } from './ai/briefing.ts';
import type { Ctx } from './context.ts';
import { stmt, transaction } from './db.ts';
import { MailError, type OutgoingMail } from './mail/mailer.ts';
import { canSendBulk, sendCounted } from './mail/quota.ts';
import type { MailBranding } from './mail/design.ts';
import { renderDigestMail, renderMergedDigestMail, type DigestNotice, type MailSection } from './mail/render.ts';
import type { Cadence, EntryRow, FeedRow, SubscriberRow } from './model.ts';
import { feedBranding } from './publishers.ts';
import { DAY } from './ratelimit.ts';
import { allowsDaily, effectiveCadence, nextSlot, slotStart, Sponsorship, trialEnd } from './schedule.ts';
import { count } from './stats.ts';
import { markHeld, screen } from './watch.ts';

const MAX_ATTEMPTS = 5;
/** An entry older than this is no longer sent (long suspension, prolonged outage)… */
export const DAILY_HORIZON = 14 * DAY;
/** …except in a monthly digest, which covers a whole month. */
const MONTHLY_HORIZON = 35 * DAY;
const RETRY_DELAY = 15 * 60_000;
/** Overlap with the previous digest, against clock jitter; the deliveries table prevents duplicates. */
const SINCE_MARGIN = 5 * 60_000;
/** The trial's end is announced in the digests of its last week. */
const TRIAL_NOTICE = 7 * DAY;

// What a subscription is owed: entries that appeared after the subscription *request* (not after
// the confirmation). What is published between the request and the click is sent after the
// click, whether or not the feed was already followed; nothing leaves before the click.

export interface Owed {
  subscription_id: number;
  subscriber_id: number;
  feed_id: number;
  entry_id: number;
}

export function owedEntries(ctx: Ctx, subscriptionId: number, horizon: number): Owed[] {
  const now = ctx.now();
  return stmt(ctx.db, `
    SELECT s.id AS subscription_id, s.subscriber_id, s.feed_id, e.id AS entry_id
    FROM subscriptions s
    JOIN entries e ON e.feed_id = s.feed_id AND e.baseline = 0 AND e.first_seen_at >= s.created_at AND e.first_seen_at >= ?
    LEFT JOIN deliveries d ON d.subscription_id = s.id AND d.entry_id = e.id
    WHERE s.id = ? AND s.status = 'active'
      AND (d.status IS NULL OR (d.status = 'failed' AND d.attempts < ? AND d.updated_at <= ?))
    ORDER BY e.first_seen_at, e.id`)
    .all(now - horizon, subscriptionId, MAX_ATTEMPTS, now - RETRY_DELAY) as unknown as Owed[];
}

export interface SendReport {
  mails: number;
  entries: number;
  failures: number;
  /** Sending cap reached: the rest waits for the next round. */
  deferred: boolean;
}

const LONGEST: Cadence[] = ['monthly', 'weekly', 'daily'];

/**
 * Sends the digests that are due. Only readers whose `next_digest_at` has come are looked at:
 * on most minutes, none. For each, every subscription whose slot (by its effective cadence)
 * has passed since its last digest goes into one email.
 */
export async function sendDigests(ctx: Ctx): Promise<SendReport> {
  const report: SendReport = { mails: 0, entries: 0, failures: 0, deferred: false };
  const { db, config } = ctx;
  const now = ctx.now();
  const readers = stmt(db, "SELECT * FROM subscribers WHERE status = 'active' AND next_digest_at <= ? ORDER BY next_digest_at, id")
    .all(now) as unknown as SubscriberRow[];
  if (readers.length === 0) return report;
  const sponsorship = new Sponsorship(ctx);
  const subsOf = stmt(db, `SELECT id, feed_id, COALESCE(last_digest_at, confirmed_at) AS since, COALESCE(last_digest_at, created_at) AS covered
    FROM subscriptions WHERE subscriber_id = ? AND status = 'active' ORDER BY id`);
  // What could be owed at all: a feed's latest entry, and the subscriptions with a send to retry.
  // A due subscription whose feed published nothing since its last digest is not queried.
  const latest = new Map((stmt(db, 'SELECT feed_id, MAX(first_seen_at) AS seen FROM entries WHERE baseline = 0 AND first_seen_at >= ? GROUP BY feed_id')
    .all(now - MONTHLY_HORIZON) as { feed_id: number; seen: number }[]).map((r) => [r.feed_id, r.seen]));
  const retry = new Set((stmt(db, `SELECT DISTINCT subscription_id FROM deliveries INDEXED BY deliveries_failed
    WHERE status = 'failed' AND updated_at >= ? AND attempts < ?`).all(now - MONTHLY_HORIZON, MAX_ATTEMPTS) as { subscription_id: number }[]).map((r) => r.subscription_id));
  const mayOwe = (s: { id: number; feed_id: number; covered: number }) => (latest.get(s.feed_id) ?? 0) >= s.covered - SINCE_MARGIN || retry.has(s.id);
  const setNext = stmt(db, 'UPDATE subscribers SET next_digest_at = ? WHERE id = ?');
  const done = stmt(db, 'UPDATE subscriptions SET last_digest_at = ? WHERE id = ?');
  // Written in batches: one commit per reader would cost more than everything else. Losing a
  // batch (a crash) only means looking at those readers again: what was sent is in deliveries.
  const nextOf: [number, number][] = [];
  const doneOf: number[] = [];
  const flush = () => {
    if (nextOf.length === 0 && doneOf.length === 0) return;
    transaction(db, () => {
      for (const id of doneOf) done.run(now, id);
      for (const [at, id] of nextOf) setNext.run(at, id);
    });
    nextOf.length = 0;
    doneOf.length = 0;
  };
  // Slots depend only on the schedule (a few hundred combinations at most): computed once each.
  const slots = new Map<string, { last: number; next: number }>();
  const slotOf = (cadence: Cadence, hour: number, weekday: number) => {
    const key = `${cadence}:${hour}:${weekday}`;
    let s = slots.get(key);
    if (!s) {
      s = { last: slotStart(now, config.timeZone, hour, cadence, weekday), next: nextSlot(now, config.timeZone, hour, cadence, weekday) };
      slots.set(key, s);
    }
    return s;
  };
  // Publishers' looks, read once per feed and pass.
  const looks = new Map<number, MailBranding | null>();
  const lookOf = (feed: FeedRow): MailBranding | null => {
    let look = looks.get(feed.id);
    if (look === undefined) {
      look = feedBranding(ctx, feed);
      looks.set(feed.id, look);
    }
    return look;
  };
  for (const u of readers) {
    const hour = u.digest_hour ?? config.digestHour;
    const weekday = u.digest_weekday ?? config.digestWeekday;
    // Looked at again at their next slot, and when the trial or plan ends (a change of plan,
    // settings or sponsor reschedules them at once: src/schedule.ts).
    let next = Infinity;
    for (const end of [trialEnd(config, u, now), u.plan_until]) if (end !== null && end > now) next = Math.min(next, end);
    const due: { id: number; cadence: Cadence }[] = [];
    for (const s of subsOf.all(u.id) as { id: number; feed_id: number; since: number; covered: number }[]) {
      const cadence = effectiveCadence(config, u, now, sponsorship.covers(s.feed_id, s.id));
      const slot = slotOf(cadence, hour, weekday);
      next = Math.min(next, slot.next);
      if (s.since >= slot.last) continue;
      // Due, but nothing can be owed: done without asking the database.
      if (mayOwe(s)) due.push({ id: s.id, cadence });
      else doneOf.push(s.id);
    }
    if (next === Infinity) next = now + DAY;
    if (due.length) {
      const owed = due.flatMap((d) => owedEntries(ctx, d.id, d.cadence === 'monthly' ? MONTHLY_HORIZON : DAILY_HORIZON));
      // Readers' filters and pauses (watch plan): what they hold back is recorded, never sent.
      const { send: rows, held } = screen(ctx, owed);
      markHeld(ctx, held);
      let ok = true;
      if (rows.length) {
        if (!canSendBulk(ctx)) {
          flush();
          return { ...report, deferred: true };
        }
        const kind = LONGEST.find((c) => due.some((d) => d.cadence === c)) as Cadence;
        ok = await deliver(ctx, u, rows, lookOf, (sections) => {
          const extra = notice(ctx, u, now);
          const briefing = takeBriefing(ctx, u, rows);
          return sections.length === 1
            ? renderDigestMail(config, u.locale, sections[0].feed, sections[0].entries, u.email, sections[0].subscriptionId, kind, extra, { style: u.mail_style, branding: sections[0].branding, briefing })
            : renderMergedDigestMail(config, u.locale, sections, u.email, u.id, kind, extra, u.mail_style, briefing);
        });
        report.mails += ok ? 1 : 0;
        report.entries += ok ? rows.length : 0;
        report.failures += ok ? 0 : 1;
      }
      if (ok) for (const d of due) doneOf.push(d.id);
      else next = Math.min(next, now + RETRY_DELAY);
    }
    nextOf.push([next, u.id]);
    if (nextOf.length >= 1000) flush();
  }
  flush();
  return report;
}

/** A line about the reader's plan: their trial ends soon, or daily digests need a plan. */
function notice(ctx: Ctx, u: SubscriberRow, now: number): DigestNotice | null {
  const { config } = ctx;
  if (u.cadence !== 'daily') return null;
  const end = trialEnd(config, u, now);
  if (end !== null) return end - now <= TRIAL_NOTICE ? { kind: 'trial-ends', at: end, then: config.freeCadence, url: config.upgradeUrl } : null;
  return allowsDaily(config, u, now) || !config.upgradeUrl ? null : { kind: 'daily-needs-plan', then: config.freeCadence, url: config.upgradeUrl };
}

/** Sends one email for `rows` (one reader; one or several subscriptions). */
export async function deliver(ctx: Ctx, u: SubscriberRow, rows: Owed[], lookOf: (feed: FeedRow) => MailBranding | null, build: (sections: MailSection[]) => OutgoingMail): Promise<boolean> {
  const { db } = ctx;
  const now = ctx.now();
  const feedOf = new Map<number, FeedRow>();
  for (const r of rows) {
    if (!feedOf.has(r.feed_id)) feedOf.set(r.feed_id, stmt(db, 'SELECT * FROM feeds WHERE id = ?').get(r.feed_id) as unknown as FeedRow);
  }
  const entryOf = (r: Owed) => stmt(db, 'SELECT * FROM entries WHERE id = ?').get(r.entry_id) as unknown as EntryRow;

  transaction(db, () => {
    const mark = stmt(db, `INSERT INTO deliveries (subscription_id, entry_id, status, attempts, updated_at) VALUES (?, ?, 'sending', 0, ?)
      ON CONFLICT (subscription_id, entry_id) DO UPDATE SET status = 'sending', updated_at = excluded.updated_at`);
    for (const r of rows) mark.run(r.subscription_id, r.entry_id, now);
  });

  const subscriptionIds = [...new Set(rows.map((r) => r.subscription_id))];
  const sections = subscriptionIds.map((id) => {
    const own = rows.filter((r) => r.subscription_id === id);
    const feed = feedOf.get(own[0].feed_id) as FeedRow;
    return { subscriptionId: id, feed, entries: own.map(entryOf), branding: lookOf(feed) };
  });
  const mail = build(sections);
  try {
    await sendCounted(ctx, mail);
  } catch (e) {
    const permanent = e instanceof MailError && e.permanent;
    transaction(db, () => {
      const fail = stmt(db, `UPDATE deliveries SET status = 'failed', attempts = attempts + 1, updated_at = ? WHERE subscription_id = ? AND entry_id = ?`);
      for (const r of rows) fail.run(ctx.now(), r.subscription_id, r.entry_id);
      if (permanent) {
        db.prepare("UPDATE subscribers SET status = 'suspended', suspended_at = ?, suspended_reason = 'rejected' WHERE id = ?").run(ctx.now(), u.id);
      }
    });
    count(ctx, 'mail.failed');
    ctx.log(`subscription(s) ${subscriptionIds.join(', ')}: send failed: ${(e as Error).message}`);
    return false;
  }
  const sent = stmt(db, `UPDATE deliveries SET status = 'sent', attempts = attempts + 1, updated_at = ? WHERE subscription_id = ? AND entry_id = ?`);
  transaction(db, () => { for (const r of rows) sent.run(ctx.now(), r.subscription_id, r.entry_id); });
  count(ctx, 'mail.updates');
  return true;
}
