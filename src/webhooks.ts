// Webhooks for publishers on the business plan (docs/api.md): their server is told of new
// entries seen in their feeds, feeds that stop or resume answering, and weekly numbers.
// Nothing about any subscriber, nor anything a single subscription could be guessed from.
//
// Events are written to a queue first, then posted with an HMAC signature, and retried for
// about two days. Addresses must be https and public, checked at connection time.

import { createHmac, randomBytes } from 'node:crypto';
import type { Ctx } from './context.ts';
import { transaction } from './db.ts';
import { postJson } from './feed/fetch.ts';
import { COUNT_FLOOR, effectivePlan, publisherFeedIds, publisherGrowth, publisherStats, type PublisherRow } from './publishers.ts';
import { DAY } from './ratelimit.ts';
import { getState, setState, weekOf } from './stats.ts';

export type WebhookEvent = 'ping' | 'entries.new' | 'feed.dead' | 'feed.alive' | 'feeds.weekly';

const MINUTE = 60_000;
/** Waits after each failure; past the last one, the event is given up. */
const RETRIES = [1, 5, 30, 120, 360, 720, 1440].map((m) => m * MINUTE);
/** One round of the service must not wait long for other people's servers. */
const ROUND_BUDGET_MS = 30_000;
const CONCURRENCY = 8;
const ENTRIES_PER_EVENT = 50;
export const WEBHOOK_KEEP = 30 * DAY;

export interface WebhookRow {
  id: number;
  publisher_id: number;
  type: WebhookEvent;
  body: string;
  attempts: number;
  next_at: number | null;
  created_at: number;
  delivered_at: number | null;
  last_error: string | null;
}

/** Sets or clears the address. A secret is made with the first address and kept. */
export function setWebhook(ctx: Ctx, publisherId: number, input: string): 'saved' | 'webhook-invalid' {
  const url = input.trim();
  if (url) {
    let u: URL;
    try {
      u = new URL(url);
    } catch {
      return 'webhook-invalid';
    }
    if ((u.protocol !== 'https:' && !ctx.config.allowPrivateFeeds) || u.username || u.password || url.length > 500) return 'webhook-invalid';
  }
  ctx.db.prepare("UPDATE publishers SET webhook_url = ?, webhook_secret = CASE WHEN webhook_secret = '' THEN ? ELSE webhook_secret END WHERE id = ?")
    .run(url, `whs_${randomBytes(24).toString('base64url')}`, publisherId);
  // What was waiting was meant for the previous address.
  ctx.db.prepare('DELETE FROM webhook_events WHERE publisher_id = ? AND next_at IS NOT NULL').run(publisherId);
  return 'saved';
}

export function enqueue(ctx: Ctx, publisherId: number, type: WebhookEvent, data: object): void {
  const now = ctx.now();
  ctx.db.prepare('INSERT INTO webhook_events (publisher_id, type, body, next_at, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(publisherId, type, JSON.stringify({ type, created_at: new Date(now).toISOString(), ...data }), now, now);
}

export function recentEvents(ctx: Ctx, publisherId: number, n = 5): WebhookRow[] {
  return ctx.db.prepare('SELECT * FROM webhook_events WHERE publisher_id = ? ORDER BY id DESC LIMIT ?').all(publisherId, n) as unknown as WebhookRow[];
}

/** Turns what happened since the last round into events. */
export function collectEvents(ctx: Ctx): void {
  const { db, config } = ctx;
  const now = ctx.now();
  const { top } = db.prepare('SELECT COALESCE(MAX(id), 0) AS top FROM entries').get() as { top: number };
  const last = getState(db, 'webhooks.entry');
  if (last === null || Number(last) !== top) setState(db, 'webhooks.entry', String(top));
  const publishers = (db.prepare("SELECT * FROM publishers WHERE webhook_url <> '' AND plan = 'business'").all() as unknown as PublisherRow[]).filter((p) => effectivePlan(p, now) === 'business');
  const week = weekOf(now, config.timeZone);
  for (const p of publishers) {
    const ids = publisherFeedIds(ctx, p.id);
    transaction(db, () => {
      const deadKey = `webhooks.dead.${p.id}`;
      const before = new Set(JSON.parse(getState(db, deadKey) ?? '[]') as number[]);
      const dead: number[] = [];
      for (const id of ids) {
        const feed = db.prepare('SELECT url, title, status, last_error FROM feeds WHERE id = ?').get(id) as { url: string; title: string; status: string; last_error: string | null };
        if (feed.status === 'dead') dead.push(id);
        if (feed.status === 'dead' && !before.has(id)) enqueue(ctx, p.id, 'feed.dead', { feed: { url: feed.url, title: feed.title }, error: feed.last_error });
        if (feed.status === 'active' && before.has(id)) enqueue(ctx, p.id, 'feed.alive', { feed: { url: feed.url, title: feed.title } });
        if (last === null || top <= Number(last)) continue;
        const entries = db.prepare('SELECT title, link, published_at FROM entries WHERE feed_id = ? AND id > ? AND id <= ? AND baseline = 0 ORDER BY id LIMIT ?')
          .all(id, Number(last), top, ENTRIES_PER_EVENT) as { title: string; link: string | null; published_at: number | null }[];
        if (entries.length) {
          enqueue(ctx, p.id, 'entries.new', {
            feed: { url: feed.url, title: feed.title },
            entries: entries.map((e) => ({ title: e.title, link: e.link, published: e.published_at === null ? null : new Date(e.published_at).toISOString() })),
          });
        }
      }
      if (dead.length !== before.size || dead.some((d) => !before.has(d))) setState(db, deadKey, JSON.stringify(dead));

      // The week that just ended, once; a publisher who has just set their address waits for the next.
      const weekKey = `webhooks.week.${p.id}`;
      const told = getState(db, weekKey);
      if (told !== week) {
        setState(db, weekKey, week);
        if (told !== null) {
          const stats = publisherStats(ctx, p.id).filter((s) => s.total >= COUNT_FLOOR);
          const growth = publisherGrowth(ctx, stats);
          const ended = weekOf(Date.parse(`${week}T12:00:00Z`) - 7 * DAY, 'UTC');
          if (stats.length) {
            enqueue(ctx, p.id, 'feeds.weekly', {
              week: ended,
              feeds: stats.map((s) => {
                const w = growth.get(s.feedId)?.find((g) => g.week === ended);
                return { url: s.url, title: s.title, subscribers: s.total, confirmed: w?.confirmed ?? 0, stopped: w?.stopped ?? 0 };
              }),
            });
          }
        }
      }
    });
  }
}

export function signature(secret: string, timestamp: number, body: string): string {
  return `t=${timestamp},v1=${createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex')}`;
}

/** Posts the events that are due. Returns how many were accepted. */
export async function deliverWebhooks(ctx: Ctx): Promise<number> {
  const { db, config } = ctx;
  const due = db.prepare(`SELECT w.*, p.webhook_url, p.webhook_secret, p.plan, p.plan_until FROM webhook_events w JOIN publishers p ON p.id = w.publisher_id
    WHERE w.next_at <= ? ORDER BY w.next_at, w.id LIMIT 200`).all(ctx.now()) as unknown as (WebhookRow & Pick<PublisherRow, 'plan' | 'plan_until'> & { webhook_url: string; webhook_secret: string })[];
  // In order for each publisher; several publishers at a time, so that a slow one delays only itself.
  const byPublisher = new Map<number, typeof due>();
  for (const e of due) byPublisher.set(e.publisher_id, [...(byPublisher.get(e.publisher_id) ?? []), e]);
  const queues = [...byPublisher.values()];
  // Taken for a few minutes before posting: a test sent from the page and the round never both post it.
  const take = db.prepare('UPDATE webhook_events SET next_at = ? WHERE id = ? AND next_at = ?');
  const started = Date.now();
  let delivered = 0;
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queues.length) }, async () => {
    for (let queue = queues.shift(); queue; queue = queues.shift()) {
      for (const e of queue) {
        if (Date.now() - started > ROUND_BUDGET_MS) return;
        if (!e.webhook_url || effectivePlan(e, ctx.now()) !== 'business') {
          db.prepare("UPDATE webhook_events SET next_at = NULL, last_error = 'no address, or plan ended' WHERE id = ?").run(e.id);
          continue;
        }
        if (!take.run(ctx.now() + 5 * MINUTE, e.id, e.next_at).changes) continue;
        const t = Math.floor(ctx.now() / 1000);
        const res = await postJson(e.webhook_url, e.body, {
          'X-FeedNotice-Event': e.type, 'X-FeedNotice-Delivery': String(e.id), 'X-FeedNotice-Signature': signature(e.webhook_secret, t, e.body),
        }, { userAgent: config.userAgent, allowPrivate: config.allowPrivateFeeds });
        if (res.ok) {
          delivered++;
          db.prepare('UPDATE webhook_events SET attempts = attempts + 1, next_at = NULL, delivered_at = ?, last_error = NULL WHERE id = ?').run(ctx.now(), e.id);
        } else {
          const wait = RETRIES[e.attempts];
          db.prepare('UPDATE webhook_events SET attempts = attempts + 1, next_at = ?, last_error = ? WHERE id = ?').run(wait === undefined ? null : ctx.now() + wait, res.error, e.id);
          // The server is in trouble: its other events wait for the next round.
          break;
        }
      }
    }
  }));
  return delivered;
}
