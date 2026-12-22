// Who gets their digest how often. Every reader gets one email per period, gathering all their
// feeds (src/delivery.ts); the period is their choice (daily, weekly or monthly), within what
// their plan gives them:
//
// - a paid reader plan ('daily', 'watch', 'focus' or 'questions'), or the first TRIAL_DAYS after the reader's first
//   subscription, give daily digests;
// - otherwise a reader who asked for daily gets FREE_CADENCE (weekly by default);
// - a sponsored feed reaches its readers daily all the same: the operator sponsors it
//   (`cli.ts feed sponsor`), or its verified publisher has a paid plan, for the first
//   SPONSOR_CEILING_* subscribers of all their feeds (by date of confirmation).
//
// A reader who chose weekly or monthly is never sent more often than that.

import type { Config } from './config.ts';
import type { Ctx } from './context.ts';
import { stmt } from './db.ts';
import { sendCounted } from './mail/quota.ts';
import { renderCeilingMail } from './mail/render.ts';
import { formatDate, messages, type Locale } from './i18n/index.ts';
import type { Cadence, FeedRow, SubscriberRow } from './model.ts';
import { effectivePlan, publisherFeedIds, publisherForFeedUrl, type PublisherRow } from './publishers.ts';
import { DAY } from './ratelimit.ts';
import { getState, setState } from './stats.ts';

export type ReaderPlan = SubscriberRow['plan'];
export const READER_PLANS: readonly ReaderPlan[] = ['free', 'daily', 'watch', 'focus', 'questions'];

type Reader = Pick<SubscriberRow, 'plan' | 'plan_until' | 'created_at' | 'cadence'>;

/** The reader's paid plan, if it is still running. */
export function paidPlan(u: Pick<SubscriberRow, 'plan' | 'plan_until'>, now: number): ReaderPlan {
  return u.plan !== 'free' && (u.plan_until === null || u.plan_until > now) ? u.plan : 'free';
}

/** End of the reader's trial of daily digests, or null if there is none (or it no longer matters). */
export function trialEnd(config: Config, u: Reader, now: number): number | null {
  if (config.trialDays <= 0 || config.freeCadence === 'daily' || paidPlan(u, now) !== 'free') return null;
  const end = u.created_at + config.trialDays * DAY;
  return end > now ? end : null;
}

/** May this reader get daily digests of every feed? */
export function allowsDaily(config: Config, u: Reader, now: number): boolean {
  return config.freeCadence === 'daily' || paidPlan(u, now) !== 'free' || trialEnd(config, u, now) !== null;
}

/** How often this reader gets a feed: their choice, within their plan (or the feed's sponsor). */
export function effectiveCadence(config: Config, u: Reader, now: number, sponsored: boolean): Cadence {
  if (u.cadence !== 'daily' || sponsored || allowsDaily(config, u, now)) return u.cadence;
  return config.freeCadence;
}

/** What the reader gets, in words: "a daily digest until 14 January, then a weekly digest". */
export function describeSchedule(config: Config, locale: Locale, u: Reader, now: number): string {
  const m = messages(locale);
  const end = u.cadence === 'daily' ? trialEnd(config, u, now) : null;
  if (end !== null) return m.scheduleUntil(m.cadence.daily, formatDate(locale, config.timeZone, end), m.cadence[config.freeCadence]);
  return m.cadence[effectiveCadence(config, u, now, false)];
}

/**
 * Which subscriptions are sponsored. Built once per sending pass: it reads each feed's
 * publisher and, for publishers with a ceiling, ranks their subscribers once.
 */
export class Sponsorship {
  private readonly feeds = new Map<number, { all: boolean; publisherId: number | null }>();
  private readonly covered = new Map<number, Set<number>>();
  private readonly ctx: Ctx;

  constructor(ctx: Ctx) {
    this.ctx = ctx;
  }

  /** Is this subscription's feed sent daily to all its readers? */
  covers(feedId: number, subscriptionId: number): boolean {
    const feed = this.feed(feedId);
    if (feed.all) return true;
    if (feed.publisherId === null) return false;
    let set = this.covered.get(feed.publisherId);
    if (!set) {
      set = this.rank(feed.publisherId);
      this.covered.set(feed.publisherId, set);
    }
    return set.has(subscriptionId);
  }

  private feed(feedId: number): { all: boolean; publisherId: number | null } {
    let f = this.feeds.get(feedId);
    if (f) return f;
    const { config } = this.ctx;
    const row = stmt(this.ctx.db, 'SELECT url, sponsored FROM feeds WHERE id = ?').get(feedId) as Pick<FeedRow, 'url' | 'sponsored'> | undefined;
    f = { all: false, publisherId: null };
    if (row?.sponsored) f = { all: true, publisherId: null };
    else if (row) {
      const publisher = publisherForFeedUrl(this.ctx, row.url);
      const plan = publisher ? effectivePlan(publisher, this.ctx.now()) : 'free';
      if (publisher && plan !== 'free') f = config.sponsorCeiling[plan] > 0 ? { all: false, publisherId: publisher.id } : { all: true, publisherId: null };
    }
    this.feeds.set(feedId, f);
    return f;
  }

  /** The first subscriptions of the publisher's feeds, up to their plan's ceiling. */
  private rank(publisherId: number): Set<number> {
    const { db, config } = this.ctx;
    const plan = effectivePlan(stmt(db, 'SELECT plan, plan_until FROM publishers WHERE id = ?').get(publisherId) as never, this.ctx.now());
    const ceiling = plan === 'free' ? 0 : config.sponsorCeiling[plan];
    const ids = publisherFeedIds(this.ctx, publisherId);
    if (ids.length === 0 || ceiling <= 0) return new Set();
    const rows = db.prepare(`SELECT id FROM subscriptions WHERE status = 'active' AND feed_id IN (${ids.map(() => '?').join(', ')})
      ORDER BY confirmed_at, id LIMIT ?`).all(...ids, ceiling) as { id: number }[];
    return new Set(rows.map((r) => r.id));
  }
}

/** Active subscribers of a publisher's feeds, and the ceiling of their plan (0 = none). */
export function publisherAudience(ctx: Ctx, publisherId: number): { subscribers: number; ceiling: number } {
  const p = stmt(ctx.db, 'SELECT plan, plan_until FROM publishers WHERE id = ?').get(publisherId) as never;
  const plan = p ? effectivePlan(p, ctx.now()) : 'free';
  const ceiling = plan === 'free' ? 0 : ctx.config.sponsorCeiling[plan];
  const ids = publisherFeedIds(ctx, publisherId);
  if (ids.length === 0) return { subscribers: 0, ceiling };
  const { n } = ctx.db.prepare(`SELECT COUNT(*) AS n FROM subscriptions WHERE status = 'active' AND feed_id IN (${ids.map(() => '?').join(', ')})`)
    .get(...ids) as { n: number };
  return { subscribers: n, ceiling };
}

/** Publishers are told twice, a month apart, when they pass their plan's ceiling. */
const CEILING_NOTICES = 2;
const CEILING_NOTICE_GAP = 30 * DAY;

/**
 * Once a day: publishers whose feeds have more subscribers than their plan sponsors are told
 * (readers beyond the ceiling get their own plan's cadence). Returns how many were told.
 */
export async function sendCeilingNotices(ctx: Ctx): Promise<number> {
  const { db, config } = ctx;
  const now = ctx.now();
  const slot = slotStart(now, config.timeZone, config.opsReportHour, 'daily', 1);
  if (Number(getState(db, 'ceiling.checked') ?? 0) >= slot) return 0;
  setState(db, 'ceiling.checked', String(now));
  let told = 0;
  for (const p of db.prepare("SELECT * FROM publishers WHERE plan <> 'free'").all() as unknown as (PublisherRow & { ceiling_notices: number; ceiling_notice_at: number | null })[]) {
    const plan = effectivePlan(p, now);
    if (plan === 'free') continue;
    const { subscribers, ceiling } = publisherAudience(ctx, p.id);
    if (ceiling <= 0) continue;
    if (subscribers <= ceiling) {
      if (p.ceiling_notices) db.prepare('UPDATE publishers SET ceiling_notices = 0, ceiling_notice_at = NULL WHERE id = ?').run(p.id);
      continue;
    }
    if (p.ceiling_notices >= CEILING_NOTICES || (p.ceiling_notice_at !== null && now - p.ceiling_notice_at < CEILING_NOTICE_GAP)) continue;
    ctx.log(`publisher ${p.id}: ${subscribers} subscribers, above the ${plan} ceiling of ${ceiling}`);
    await sendCounted(ctx, renderCeilingMail(config, p.locale, p.email, { plan: messages(p.locale).planNames[plan], subscribers, ceiling }));
    db.prepare('UPDATE publishers SET ceiling_notices = ceiling_notices + 1, ceiling_notice_at = ? WHERE id = ?').run(now, p.id);
    told++;
  }
  return told;
}

/** A new or changed setting, plan or subscription: look at this reader again on the next pass. */
export function rescheduleReader(ctx: Ctx, subscriberId: number): void {
  stmt(ctx.db, 'UPDATE subscribers SET next_digest_at = 0 WHERE id = ?').run(subscriberId);
}

/** Same, for every reader of a feed (its sponsorship changed). */
export function rescheduleFeed(ctx: Ctx, feedId: number): void {
  ctx.db.prepare('UPDATE subscribers SET next_digest_at = 0 WHERE id IN (SELECT subscriber_id FROM subscriptions WHERE feed_id = ?)').run(feedId);
}

// --- Digest times ---

/**
 * Start of the most recent digest slot (≤ now), at `hour` local time: every day; every week on
 * `weekday` (1 = Monday); or every month on its first day.
 */
export function slotStart(now: number, timeZone: string, hour: number, cadence: Cadence, weekday: number): number {
  const parts = localParts(now, timeZone);
  if (cadence === 'monthly') {
    let candidate = zonedToUtc(parts.year, parts.month, 1, hour, timeZone);
    if (candidate > now) candidate = zonedToUtc(parts.year, parts.month - 1, 1, hour, timeZone);
    return candidate;
  }
  const dayOffset = cadence === 'weekly' ? (parts.weekday - weekday + 7) % 7 : 0;
  let candidate = zonedToUtc(parts.year, parts.month, parts.day - dayOffset, hour, timeZone);
  if (candidate > now) candidate = zonedToUtc(parts.year, parts.month, parts.day - dayOffset - (cadence === 'weekly' ? 7 : 1), hour, timeZone);
  return candidate;
}

/** The slot after the one that contains `now`. */
export function nextSlot(now: number, timeZone: string, hour: number, cadence: Cadence, weekday: number): number {
  const current = slotStart(now, timeZone, hour, cadence, weekday);
  // A little past one period later, so that a daylight-saving change cannot land before it.
  const step = cadence === 'daily' ? DAY : cadence === 'weekly' ? 7 * DAY : 32 * DAY;
  return slotStart(current + step + 2 * 3_600_000, timeZone, hour, cadence, weekday);
}

const formats = new Map<string, Intl.DateTimeFormat>();
function format(key: string, make: () => Intl.DateTimeFormat): Intl.DateTimeFormat {
  let f = formats.get(key);
  if (!f) {
    f = make();
    formats.set(key, f);
  }
  return f;
}

function localParts(ms: number, timeZone: string): { year: number; month: number; day: number; weekday: number } {
  const f = format(`parts|${timeZone}`, () => new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short' }));
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  const weekday = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday) + 1;
  return { year: +p.year, month: +p.month, day: +p.day, weekday };
}

function zonedToUtc(year: number, month: number, day: number, hour: number, timeZone: string): number {
  const guess = Date.UTC(year, month - 1, day, hour);
  const offset = tzOffsetMinutes(guess, timeZone);
  return guess - offset * 60_000;
}

function tzOffsetMinutes(ms: number, timeZone: string): number {
  const name = format(`offset|${timeZone}`, () => new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' })).formatToParts(new Date(ms))
    .find((p) => p.type === 'timeZoneName')?.value ?? 'GMT';
  const m = /GMT([+-])(\d{2}):?(\d{2})?/.exec(name);
  if (!m) return 0;
  const v = +m[2] * 60 + +(m[3] ?? 0);
  return m[1] === '-' ? -v : v;
}
