// One short summary per long entry, whatever the number of readers: a briefing then reads
// summaries instead of whole articles. Asked in batches (half the price; digests are not
// urgent). A summary that is late or failed never holds anything back: the start of the entry
// is used instead.

import type { Ctx } from '../context.ts';
import { transaction } from '../db.ts';
import { DAY } from '../ratelimit.ts';
import { getState, setState } from '../stats.ts';
import { allowedFeeds, record, withinBudget } from './ai.ts';

/** Shorter entries are used as they are. */
export const LONG = 700;
/** The part of an entry that is sent: enough for a summary, whatever the feed carries. */
const TEXT_MAX = 12_000;
const BATCH_MAX = 1000;
const ATTEMPTS = 2;
const MINUTE = 60_000;
/** Between two batches, and between two looks at a running one. */
const PACE = 10 * MINUTE;
const BATCH_LIFE = 26 * 60 * MINUTE;

export async function summarizeEntries(ctx: Ctx): Promise<void> {
  if (!ctx.ai) return;
  await collect(ctx);
  await submit(ctx);
}

async function collect(ctx: Ctx): Promise<void> {
  const { db } = ctx;
  const now = ctx.now();
  for (const b of db.prepare('SELECT * FROM ai_batches WHERE checked_at <= ?').all(now - PACE) as { id: string; created_at: number }[]) {
    db.prepare('UPDATE ai_batches SET checked_at = ? WHERE id = ?').run(now, b.id);
    let done: Awaited<ReturnType<NonNullable<Ctx['ai']>['collectSummaries']>> = null;
    try {
      done = await ctx.ai!.collectSummaries(b.id);
    } catch (e) {
      ctx.log(`AI batch ${b.id}: ${(e as Error).message}`);
    }
    if (!done && now - b.created_at < BATCH_LIFE) continue;
    transaction(db, () => {
      const save = db.prepare("UPDATE entry_summaries SET summary = ?, status = 'done', batch_id = NULL WHERE entry_id = ? AND batch_id = ?");
      for (const r of done?.results ?? []) if (r.summary) save.run(r.summary.slice(0, 1000), r.id, b.id);
      // What the batch did not give is asked again, once.
      db.prepare("UPDATE entry_summaries SET status = 'failed', batch_id = NULL WHERE batch_id = ?").run(b.id);
      db.prepare('DELETE FROM ai_batches WHERE id = ?').run(b.id);
      if (done) record(ctx, done.usage);
    });
  }
}

async function submit(ctx: Ctx): Promise<void> {
  const { db } = ctx;
  const now = ctx.now();
  if (now - Number(getState(db, 'ai.submitted') ?? 0) < PACE || !withinBudget(ctx)) return;
  // Only feeds that a reader with a briefing follows.
  const rows = db.prepare(`SELECT e.id, e.feed_id, e.title, e.summary AS text, f.title AS feed FROM entries e JOIN feeds f ON f.id = e.feed_id
    LEFT JOIN entry_summaries x ON x.entry_id = e.id
    WHERE e.baseline = 0 AND e.first_seen_at >= ? AND length(e.summary) > ? AND (x.entry_id IS NULL OR (x.status = 'failed' AND x.attempts < ?))
      AND e.feed_id IN (SELECT s.feed_id FROM subscriptions s JOIN subscribers u ON u.id = s.subscriber_id
        WHERE s.status = 'active' AND u.status = 'active' AND u.ai_consent_at IS NOT NULL AND u.plan IN ('focus', 'questions') AND (u.plan_until IS NULL OR u.plan_until > ?)
          AND EXISTS (SELECT 1 FROM focuses o WHERE o.subscriber_id = u.id))
    ORDER BY e.id LIMIT ?`).all(now - 2 * DAY, LONG, ATTEMPTS, now, BATCH_MAX) as { id: number; feed_id: number; title: string; text: string; feed: string }[];
  const allowed = allowedFeeds(ctx);
  const entries = rows.filter((r) => allowed(r.feed_id)).map((r) => ({ id: r.id, feed: r.feed, title: r.title, text: r.text.slice(0, TEXT_MAX) }));
  if (entries.length === 0) return;
  setState(db, 'ai.submitted', String(now));
  const batch = await ctx.ai!.submitSummaries(entries);
  transaction(db, () => {
    db.prepare('INSERT INTO ai_batches (id, created_at, checked_at) VALUES (?, ?, ?)').run(batch, now, now);
    const mark = db.prepare(`INSERT INTO entry_summaries (entry_id, status, attempts, batch_id) VALUES (?, 'asked', 1, ?)
      ON CONFLICT (entry_id) DO UPDATE SET status = 'asked', attempts = attempts + 1, batch_id = excluded.batch_id`);
    for (const e of entries) mark.run(e.id, batch);
  });
}
