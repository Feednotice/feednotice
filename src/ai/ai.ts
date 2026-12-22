// Optional AI briefings and questions on a reader's feeds. Off unless the operator sets
// AI_ENABLED=1 with their own key; then only for readers whose plan includes it ('focus', or
// 'questions' which adds questions), who read what is sent to the provider and agreed to it.
//
// This file: who may use it, which feeds may be sent, and the daily ceiling on tokens.

import type { Ctx } from '../context.ts';
import { stmt, transaction } from '../db.ts';
import type { FeedRow, SubscriberRow } from '../model.ts';
import { publisherForFeedUrl } from '../publishers.ts';
import { paidPlan } from '../schedule.ts';
import { count, dayOf, totals } from '../stats.ts';
import type { Usage } from './provider.ts';

export const FOCUS_MAX = 200;

/** Does the reader's plan include briefings (and, for `questions`, questions)? */
export function hasAi(ctx: Ctx, u: Pick<SubscriberRow, 'plan' | 'plan_until'>, what: 'focus' | 'questions' = 'focus'): boolean {
  if (!ctx.ai) return false;
  const plan = paidPlan(u, ctx.now());
  return plan === 'questions' || (what === 'focus' && plan === 'focus');
}

/**
 * May this feed's entries be sent to the provider? Not when its verified publisher said no,
 * when the operator excluded it, or when its server reserves text and data mining rights
 * (the "tdm-reservation: 1" header).
 */
export function feedAllowed(ctx: Ctx, feed: Pick<FeedRow, 'url' | 'ai_excluded' | 'tdm_reserved'>): boolean {
  if (feed.ai_excluded || feed.tdm_reserved) return false;
  return !publisherForFeedUrl(ctx, feed.url)?.ai_optout;
}

/** The same, remembered for the time of one round. */
export function allowedFeeds(ctx: Ctx): (feedId: number) => boolean {
  const known = new Map<number, boolean>();
  return (id) => {
    let ok = known.get(id);
    if (ok === undefined) {
      const feed = stmt(ctx.db, 'SELECT url, ai_excluded, tdm_reserved FROM feeds WHERE id = ?').get(id) as unknown as FeedRow | undefined;
      ok = feed ? feedAllowed(ctx, feed) : false;
      known.set(id, ok);
    }
    return ok;
  };
}

export function record(ctx: Ctx, usage: Usage): void {
  count(ctx, 'ai.tokens_in', usage.tokensIn);
  count(ctx, 'ai.tokens_out', usage.tokensOut);
}

/** False once today's tokens reach AI_DAILY_TOKENS: nothing more is asked until tomorrow. */
export function withinBudget(ctx: Ctx): boolean {
  const limit = ctx.config.ai.dailyTokens;
  if (limit <= 0) return true;
  const day = dayOf(ctx.now(), ctx.config.timeZone);
  const t = totals(ctx.db, day, day);
  return (t['ai.tokens_in'] ?? 0) + (t['ai.tokens_out'] ?? 0) < limit;
}

export function getFocuses(ctx: Ctx, subscriberId: number): string[] {
  return (stmt(ctx.db, 'SELECT text FROM focuses WHERE subscriber_id = ? ORDER BY id').all(subscriberId) as { text: string }[]).map((r) => r.text);
}

/** Saves the reader's focuses with their agreement; without it, everything of theirs is erased. */
export function setFocuses(ctx: Ctx, subscriberId: number, input: string[], agreed: boolean): void {
  const focuses = [...new Set(input.map((f) => f.replace(/\s+/g, ' ').trim().slice(0, FOCUS_MAX)).filter(Boolean))].slice(0, ctx.config.ai.maxFocuses);
  transaction(ctx.db, () => {
    ctx.db.prepare('DELETE FROM focuses WHERE subscriber_id = ?').run(subscriberId);
    ctx.db.prepare('DELETE FROM briefings WHERE subscriber_id = ?').run(subscriberId);
    ctx.db.prepare('UPDATE subscribers SET ai_consent_at = CASE WHEN ? THEN COALESCE(ai_consent_at, ?) ELSE NULL END WHERE id = ?').run(agreed ? 1 : 0, ctx.now(), subscriberId);
    if (agreed) for (const f of focuses) ctx.db.prepare('INSERT INTO focuses (subscriber_id, text) VALUES (?, ?)').run(subscriberId, f);
  });
}
