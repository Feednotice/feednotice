// Several feeds at once: a link that names more than one, or an OPML file. One request, one
// confirmation email, one click. Feeds are read in the background: the visitor does not wait,
// and the page answers the same whatever the address.

import type { Ctx } from './context.ts';
import { transaction } from './db.ts';
import { loadFeedCached, normalizeFeedUrl, upsertFeed, type LoadedFeed } from './feeds.ts';
import type { Locale } from './i18n/index.ts';
import { inBackground, sendCounted } from './mail/quota.ts';
import { renderAlreadySubscribedMail, renderManyConfirmationMail } from './mail/render.ts';
import type { FeedRow, SubscriberRow } from './model.ts';
import { DAY } from './ratelimit.ts';
import { describeSchedule, rescheduleReader } from './schedule.ts';
import { count, countFeedWeek } from './stats.ts';
import { confirmationAllowed, MAX_SUBSCRIPTIONS_PER_ADDRESS, normalizeEmail } from './subscriptions.ts';
import { signToken } from './tokens.ts';

/** Feeds one link can name. */
export const MAX_LINK_FEEDS = 20;
const CONCURRENCY = 6;

/** Addresses as given in a link or a file: valid ones, once each, up to `max`. */
export function cleanFeedUrls(raw: string[], max: number): string[] {
  return [...new Set(raw.map((r) => normalizeFeedUrl(r)).filter((u): u is string => u !== null))].slice(0, max);
}

/** Reads feeds a few at a time; keeps the order given. */
export async function loadMany(ctx: Ctx, urls: string[]): Promise<{ loaded: LoadedFeed[]; failed: string[] }> {
  const results: (LoadedFeed | null)[] = new Array(urls.length).fill(null);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, urls.length) }, async () => {
    while (next < urls.length) {
      const i = next++;
      const r = await loadFeedCached(ctx, urls[i]).catch(() => null);
      if (r?.ok) results[i] = r;
    }
  }));
  // Two addresses can lead to the same feed (a page and its feed).
  const seen = new Set<string>();
  const loaded = results.filter((r): r is LoadedFeed => r !== null && !seen.has(r.url) && Boolean(seen.add(r.url)));
  return { loaded, failed: urls.filter((_, i) => results[i] === null) };
}

/**
 * Asks to follow several feeds: one email lists them, one link confirms them all. The caller
 * has checked the address and the visitor's rate limit.
 */
export function requestMany(ctx: Ctx, input: { email: string; urls: string[]; locale: Locale }): void {
  const email = normalizeEmail(input.email);
  if (!email || input.urls.length === 0) return;
  if (!confirmationAllowed(ctx, email)) return;
  inBackground(ctx, async () => {
    const { config, db } = ctx;
    const { loaded, failed } = await loadMany(ctx, input.urls);
    if (loaded.length === 0) return ctx.log('request for several feeds: none could be read');
    const feeds = loaded.map((l) => upsertFeed(ctx, l));
    const now = ctx.now();
    const { subscriber, requestId, pending } = transaction(db, () => {
      db.prepare('INSERT INTO subscribers (email, locale, created_at) VALUES (?, ?, ?) ON CONFLICT (email) DO UPDATE SET locale = excluded.locale').run(email, input.locale, now);
      const subscriber = db.prepare('SELECT * FROM subscribers WHERE email = ?').get(email) as unknown as SubscriberRow;
      const requestId = Number(db.prepare('INSERT INTO subscription_requests (subscriber_id, created_at) VALUES (?, ?)').run(subscriber.id, now).lastInsertRowid);
      let { n } = db.prepare('SELECT COUNT(*) AS n FROM subscriptions WHERE subscriber_id = ?').get(subscriber.id) as { n: number };
      const pending: FeedRow[] = [];
      for (const feed of feeds) {
        const existing = db.prepare('SELECT id, status FROM subscriptions WHERE subscriber_id = ? AND feed_id = ?').get(subscriber.id, feed.id) as { id: number; status: string } | undefined;
        if (existing?.status === 'active') continue;
        if (existing) {
          db.prepare('UPDATE subscriptions SET request_id = ? WHERE id = ?').run(requestId, existing.id);
        } else {
          if (n >= MAX_SUBSCRIPTIONS_PER_ADDRESS) continue;
          n++;
          db.prepare("INSERT INTO subscriptions (subscriber_id, feed_id, cadence, created_at, request_id) VALUES (?, ?, 'daily', ?, ?)").run(subscriber.id, feed.id, now, requestId);
        }
        pending.push(feed);
      }
      return { subscriber, requestId, pending };
    });
    if (subscriber.status === 'suspended') return;
    if (pending.length === 0) return sendCounted(ctx, renderAlreadySubscribedMail(config, subscriber.locale, feeds[0], email, subscriber.mail_style));
    const token = signToken(config.secret, 'confirm-many', requestId, now + config.pendingTtlDays * DAY);
    await sendCounted(ctx, renderManyConfirmationMail(config, subscriber.locale, pending, failed, email, `${config.baseUrl}/c/all/${token}`,
      describeSchedule(config, subscriber.locale, subscriber, now), subscriber.mail_style));
    count(ctx, 'sub.requested');
  });
}

export interface ManyRequest {
  subscriber: SubscriberRow;
  feeds: { subscription: number; feed: number; title: string; status: string }[];
}

export function getRequest(ctx: Ctx, id: number): ManyRequest | null {
  const { db } = ctx;
  const subscriber = db.prepare('SELECT u.* FROM subscription_requests r JOIN subscribers u ON u.id = r.subscriber_id WHERE r.id = ?').get(id) as unknown as SubscriberRow | undefined;
  if (!subscriber) return null;
  const feeds = db.prepare(`SELECT s.id AS subscription, f.id AS feed, f.title, s.status FROM subscriptions s JOIN feeds f ON f.id = s.feed_id
    WHERE s.request_id = ? AND s.subscriber_id = ? ORDER BY s.id`).all(id, subscriber.id) as unknown as ManyRequest['feeds'];
  return feeds.length ? { subscriber, feeds } : null;
}

export function confirmRequest(ctx: Ctx, id: number): void {
  const request = getRequest(ctx, id);
  const pending = request?.feeds.filter((f) => f.status === 'pending') ?? [];
  if (!request || pending.length === 0) return;
  transaction(ctx.db, () => {
    ctx.db.prepare("UPDATE subscriptions SET status = 'active', confirmed_at = ? WHERE request_id = ? AND subscriber_id = ? AND status = 'pending'").run(ctx.now(), id, request.subscriber.id);
    // One request, one confirmation: the operator's confirmation rate compares the two.
    count(ctx, 'sub.confirmed');
    countFeedWeek(ctx, 'confirmed', pending.map((f) => f.feed));
    rescheduleReader(ctx, request.subscriber.id);
  });
}

export interface ImportResult {
  added: number;
  already: number;
  failed: string[];
  /** Left out: past the number of feeds one address can follow. */
  over: number;
}

/** Follows feeds for a reader signed in by their link: their address is proven, nothing to confirm. */
export async function importFeeds(ctx: Ctx, subscriberId: number, urls: string[]): Promise<ImportResult> {
  const { db } = ctx;
  const { loaded, failed } = await loadMany(ctx, urls);
  const result: ImportResult = { added: 0, already: 0, failed, over: 0 };
  const feeds = loaded.map((l) => upsertFeed(ctx, l));
  const now = ctx.now();
  transaction(db, () => {
    // They may have erased their address while the feeds were being read.
    if (!db.prepare('SELECT 1 FROM subscribers WHERE id = ?').get(subscriberId)) return;
    let { n } = db.prepare('SELECT COUNT(*) AS n FROM subscriptions WHERE subscriber_id = ?').get(subscriberId) as { n: number };
    const added: number[] = [];
    for (const feed of feeds) {
      const existing = db.prepare('SELECT id, status FROM subscriptions WHERE subscriber_id = ? AND feed_id = ?').get(subscriberId, feed.id) as { id: number; status: string } | undefined;
      if (existing?.status === 'active') {
        result.already++;
        continue;
      }
      if (existing) db.prepare("UPDATE subscriptions SET status = 'active', confirmed_at = ? WHERE id = ?").run(now, existing.id);
      else if (n >= MAX_SUBSCRIPTIONS_PER_ADDRESS) {
        result.over++;
        continue;
      } else {
        n++;
        db.prepare("INSERT INTO subscriptions (subscriber_id, feed_id, cadence, status, created_at, confirmed_at) VALUES (?, ?, 'daily', 'active', ?, ?)").run(subscriberId, feed.id, now, now);
      }
      added.push(feed.id);
    }
    result.added = added.length;
    countFeedWeek(ctx, 'confirmed', added);
    rescheduleReader(ctx, subscriberId);
  });
  return result;
}
