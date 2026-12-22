// Search in the entries of a reader's feeds: SQLite's full-text index (FTS5) over titles and
// summaries, ignoring case and accents. Only the feeds the reader follows now. It comes with
// daily digests: a paid plan, the trial, or everyone where FREE_CADENCE=daily.

import type { Ctx } from './context.ts';
import { stmt } from './db.ts';

export const SEARCH_LIMIT = 50;
export const QUERY_MAX = 200;

export interface Found {
  id: number;
  feed_id: number;
  title: string;
  summary: string;
  link: string | null;
  published_at: number | null;
  first_seen_at: number;
  feed_title: string;
  feed_url: string;
  site_url: string | null;
}

/**
 * What the reader typed, as an FTS5 query. Every word is quoted, so nothing they type is read
 * as an operator. `all`: every word must appear, the last one may be the start of a word;
 * otherwise any of them (questions in plain language: src/ai/).
 */
export function ftsQuery(input: string, all = true): string | null {
  const words = [...new Set((input.slice(0, QUERY_MAX).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []))].slice(0, 20);
  if (words.length === 0) return null;
  return words.map((w, i) => `"${w}"${all && i === words.length - 1 && w.length > 2 ? '*' : ''}`).join(all ? ' AND ' : ' OR ');
}

const COLUMNS = `e.id, e.feed_id, e.title, e.summary, e.link, e.published_at, e.first_seen_at, f.title AS feed_title, f.url AS feed_url, f.site_url
  FROM entries_fts JOIN entries e ON e.id = entries_fts.rowid
  JOIN subscriptions s ON s.feed_id = e.feed_id AND s.subscriber_id = ? AND s.status = 'active'
  JOIN feeds f ON f.id = e.feed_id WHERE entries_fts MATCH ?`;

/** The latest entries with every word typed, newest first; one more than shown tells there are more. */
export function searchEntries(ctx: Ctx, subscriberId: number, input: string, limit = SEARCH_LIMIT): Found[] {
  const q = ftsQuery(input);
  if (!q) return [];
  return stmt(ctx.db, `SELECT ${COLUMNS} ORDER BY COALESCE(e.published_at, e.first_seen_at) DESC, e.id DESC LIMIT ?`).all(subscriberId, q, limit + 1) as unknown as Found[];
}
