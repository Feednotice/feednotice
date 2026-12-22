// Questions on the entries of a reader's feeds: a full-text search finds candidates, the model
// answers from those only, citing them. An answer that cites nothing is not shown. Neither the
// question nor the answer is kept: only how many were asked this month.

import type { Ctx } from '../context.ts';
import { messages } from '../i18n/index.ts';
import type { FeedRow, SubscriberRow } from '../model.ts';
import { DAY } from '../ratelimit.ts';
import { ftsQuery } from '../search.ts';
import { count, dayOf } from '../stats.ts';
import { feedAllowed, record, withinBudget } from './ai.ts';
import { withoutAddresses } from './briefing.ts';

export const QUESTION_MAX = 300;
const CANDIDATES = 80;
const DOCUMENTS = 20;
const TEXT_MAX = 6000;

export interface Source { title: string; link: string; feed: string; date: number }
export type Answer =
  | { kind: 'answer'; parts: { text: string; sources: number[] }[]; sources: Source[] }
  | { kind: 'nothing' | 'quota' | 'failed' };

const month = (ctx: Ctx) => dayOf(ctx.now(), ctx.config.timeZone).slice(0, 7);

export function questionsLeft(ctx: Ctx, subscriberId: number): number {
  const row = ctx.db.prepare('SELECT questions FROM ai_usage WHERE subscriber_id = ? AND month = ?').get(subscriberId, month(ctx)) as { questions: number } | undefined;
  return Math.max(0, ctx.config.ai.questionsPerMonth - (row?.questions ?? 0));
}

/** The caller has checked the reader's plan and agreement (src/ai/ai.ts). */
export async function ask(ctx: Ctx, u: SubscriberRow, input: string): Promise<Answer> {
  const { db, config } = ctx;
  const question = input.replace(/\s+/g, ' ').trim().slice(0, QUESTION_MAX);
  const q = ftsQuery(question, false);
  if (!q) return { kind: 'nothing' };
  if (questionsLeft(ctx, u.id) <= 0) return { kind: 'quota' };
  if (!withinBudget(ctx)) return { kind: 'failed' };
  const found = (db.prepare(`SELECT e.title, substr(e.summary, 1, ?) AS text, COALESCE(e.link, f.site_url, f.url) AS link, COALESCE(e.published_at, e.first_seen_at) AS date,
      f.title AS feed, f.url, f.ai_excluded, f.tdm_reserved
    FROM entries_fts JOIN entries e ON e.id = entries_fts.rowid JOIN subscriptions s ON s.feed_id = e.feed_id AND s.subscriber_id = ? AND s.status = 'active' JOIN feeds f ON f.id = e.feed_id
    WHERE entries_fts MATCH ? AND COALESCE(e.published_at, e.first_seen_at) >= ? ORDER BY entries_fts.rank LIMIT ?`)
    .all(TEXT_MAX, u.id, q, ctx.now() - config.ai.historyDays * DAY, CANDIDATES) as unknown as (Source & { text: string } & Pick<FeedRow, 'url' | 'ai_excluded' | 'tdm_reserved'>)[])
    .filter((e) => feedAllowed(ctx, e)).slice(0, DOCUMENTS);
  // Nothing to read: nothing is sent, and it does not count.
  if (found.length === 0) return { kind: 'nothing' };

  const at = month(ctx);
  // Counted before asking, so that questions sent together cannot pass the quota.
  db.prepare('INSERT INTO ai_usage (subscriber_id, month, questions) VALUES (?, ?, 1) ON CONFLICT (subscriber_id, month) DO UPDATE SET questions = questions + 1').run(u.id, at);
  const giveBack = () => db.prepare('UPDATE ai_usage SET questions = questions - 1 WHERE subscriber_id = ? AND month = ?').run(u.id, at);
  try {
    const { parts, usage } = await ctx.ai!.answer({ language: messages(u.locale).ai.languageName, question, entries: found.map(({ feed, title, text }) => ({ feed, title, text })) });
    record(ctx, usage);
    count(ctx, 'ai.questions');
    if (!parts) {
      giveBack();
      return { kind: 'failed' };
    }
    const cited = [...new Set(parts.flatMap((p) => p.sources))].filter((i) => found[i]);
    if (cited.length === 0) return { kind: 'nothing' };
    return {
      kind: 'answer',
      parts: parts.map((p) => ({ text: clean(p.text), sources: p.sources.filter((i) => found[i]).map((i) => cited.indexOf(i)) })),
      sources: cited.map((i) => ({ title: found[i].title, link: found[i].link, feed: found[i].feed, date: found[i].date })),
    };
  } catch (e) {
    giveBack();
    ctx.log(`question failed: ${(e as Error).message}`);
    return { kind: 'failed' };
  }
}

/** Keeps the spaces around a part: parts follow one another inside a sentence. */
function clean(s: string): string {
  const [, before, body, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(s)!;
  return before + body.split('\n').map(withoutAddresses).join('\n') + after;
}
