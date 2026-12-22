// HTTP API for publishers on the business plan (docs/api.md). It gives what the publisher
// space shows, and lets their own forms ask for subscriptions. It never says who subscribed:
// no address comes out of it, and small counts are withheld as everywhere else.

import { createHash, randomBytes } from 'node:crypto';
import type { Ctx } from './context.ts';
import { cleanFeedUrls, MAX_LINK_FEEDS, requestMany } from './many.ts';
import { isLocale, type Locale } from './i18n/index.ts';
import { COUNT_FLOOR, effectivePlan, publisherForFeedUrl, publisherGrowth, publisherStats, type PublisherRow } from './publishers.ts';
import { allow, HOUR } from './ratelimit.ts';
import { normalizeEmail, requestSubscription } from './subscriptions.ts';

const CALLS_PER_HOUR = 600;
/** Confirmation emails one publisher can ask for: a share of everyone's ceiling, not all of it. */
const SUBSCRIPTIONS_PER_HOUR = 100;

const hashKey = (key: string) => createHash('sha256').update(key).digest('hex');

/** A new key, replacing the previous one. Only its hash is kept: it is shown once. */
export function createApiKey(ctx: Ctx, publisherId: number): string {
  const key = `fnk_${randomBytes(32).toString('base64url')}`;
  ctx.db.prepare('UPDATE publishers SET api_key_hash = ?, api_key_hint = ? WHERE id = ?').run(hashKey(key), key.slice(-4), publisherId);
  return key;
}

export function revokeApiKey(ctx: Ctx, publisherId: number): void {
  ctx.db.prepare("UPDATE publishers SET api_key_hash = NULL, api_key_hint = '' WHERE id = ?").run(publisherId);
}

export interface ApiResponse {
  status: number;
  body: unknown;
}

const error = (status: number, code: string, message: string): ApiResponse => ({ status, body: { error: { code, message } } });

export async function handleApi(ctx: Ctx, req: { method: string; path: string; authorization: string; body: () => Promise<string> }): Promise<ApiResponse> {
  const now = ctx.now();
  const key = /^Bearer (fnk_[\w-]{43})$/.exec(req.authorization)?.[1];
  const publisher = key ? (ctx.db.prepare('SELECT * FROM publishers WHERE api_key_hash = ?').get(hashKey(key)) as unknown as PublisherRow | undefined) : undefined;
  if (!publisher) return error(401, 'unauthorized', 'Missing or unknown API key.');
  if (effectivePlan(publisher, now) !== 'business') return error(403, 'plan', 'The API comes with the business plan.');
  if (!allow(ctx.db, `api:${publisher.id}`, CALLS_PER_HOUR, HOUR, now)) return error(429, 'rate-limited', `At most ${CALLS_PER_HOUR} calls an hour.`);

  if (req.path === '/api/v1/feeds') {
    if (req.method !== 'GET') return error(405, 'method', 'Use GET.');
    const stats = publisherStats(ctx, publisher.id);
    const growth = publisherGrowth(ctx, stats);
    return {
      status: 200,
      body: {
        feeds: stats.map((s) => ({
          url: s.url,
          title: s.title,
          // Withheld below the floor, like in the publisher space: null means "fewer than 5".
          subscribers: s.total >= COUNT_FLOOR ? s.total : null,
          weeks: s.total >= COUNT_FLOOR ? (growth.get(s.feedId) ?? []) : [],
        })),
      },
    };
  }

  if (req.path === '/api/v1/subscriptions') {
    if (req.method !== 'POST') return error(405, 'method', 'Use POST.');
    let input: { email?: unknown; feeds?: unknown; lang?: unknown };
    try {
      input = JSON.parse(await req.body()) as typeof input;
    } catch {
      return error(400, 'json', 'The body is not valid JSON.');
    }
    const email = typeof input?.email === 'string' ? normalizeEmail(input.email) : null;
    if (!email) return error(422, 'email', '"email" is missing or not an address.');
    const raw = Array.isArray(input.feeds) ? input.feeds.filter((f): f is string => typeof f === 'string') : [];
    const urls = cleanFeedUrls(raw, MAX_LINK_FEEDS);
    if (urls.length === 0) return error(422, 'feeds', `"feeds" must list 1 to ${MAX_LINK_FEEDS} feed addresses.`);
    const foreign = urls.find((u) => publisherForFeedUrl(ctx, u)?.id !== publisher.id);
    if (foreign) return error(403, 'not-yours', `${foreign} is not on one of your verified domains.`);
    const locale: Locale = isLocale(input.lang) ? input.lang : publisher.locale;
    if (urls.length > 1) {
      if (!allow(ctx.db, `api-sub:${publisher.id}`, SUBSCRIPTIONS_PER_HOUR, HOUR, now)) return error(429, 'rate-limited', `At most ${SUBSCRIPTIONS_PER_HOUR} subscription requests an hour.`);
      requestMany(ctx, { email, urls, locale });
    } else {
      const r = await requestSubscription(ctx, { email, feedUrl: urls[0], locale, limit: { key: `api-sub:${publisher.id}`, max: SUBSCRIPTIONS_PER_HOUR } });
      if (r.kind === 'rate-limited') return error(429, 'rate-limited', `At most ${SUBSCRIPTIONS_PER_HOUR} subscription requests an hour.`);
      if (r.kind === 'feed-error') return error(422, 'feed-unreadable', `The feed cannot be read (${r.code}).`);
    }
    // Always the same, whether or not the address already follows the feed.
    return { status: 202, body: { status: 'confirmation-sent' } };
  }
  return error(404, 'not-found', 'Unknown address. See the documentation.');
}
