// A reader's briefing: what is new on their focuses, at the top of their digest. Prepared in
// the hour before the digest, so that sending never waits for the provider; a briefing that is
// not ready is simply left out. Every point is checked: it must name a focus of the reader and
// at least one entry of that very digest, which it links to.

import type { Ctx } from '../context.ts';
import { stmt } from '../db.ts';
import { DAILY_HORIZON, owedEntries, type Owed } from '../delivery.ts';
import { messages } from '../i18n/index.ts';
import type { Briefing } from '../mail/render.ts';
import type { SubscriberRow } from '../model.ts';
import { HOUR } from '../ratelimit.ts';
import { effectiveCadence, slotStart, Sponsorship } from '../schedule.ts';
import { count } from '../stats.ts';
import { screen } from '../watch.ts';
import { allowedFeeds, getFocuses, hasAi, record, withinBudget } from './ai.ts';
import type { AiEntry, BriefPoint } from './provider.ts';

/** How long before a digest its briefing may be prepared, and how long it stays good. */
const LEAD = HOUR;
const KEEP = 6 * HOUR;
const CONCURRENCY = 4;
/** One round of the service must not wait too long for the provider. */
const ROUND_BUDGET_MS = 90_000;
/** Entries one briefing reads: the most recent. */
const ENTRIES_MAX = 150;
const POINT_MAX = 500;
const POINTS_PER_FOCUS = 5;

interface StoredPoint { focus: string; text: string; entries: number[] }
interface Stored { focuses: string[]; points: StoredPoint[] }

export async function prepareBriefings(ctx: Ctx): Promise<number> {
  if (!ctx.ai) return 0;
  const { db } = ctx;
  const now = ctx.now();
  db.prepare('DELETE FROM briefings WHERE created_at < ?').run(now - KEEP);
  const readers = (db.prepare(`SELECT * FROM subscribers u WHERE status = 'active' AND plan IN ('focus', 'questions') AND ai_consent_at IS NOT NULL AND next_digest_at <= ?
      AND EXISTS (SELECT 1 FROM focuses o WHERE o.subscriber_id = u.id) AND NOT EXISTS (SELECT 1 FROM briefings b WHERE b.subscriber_id = u.id)
    ORDER BY next_digest_at, id`).all(now + LEAD) as unknown as SubscriberRow[]).filter((u) => hasAi(ctx, u));
  if (readers.length === 0) return 0;
  const sponsorship = new Sponsorship(ctx);
  const allowed = allowedFeeds(ctx);
  const started = Date.now();
  let made = 0;
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, readers.length) }, async () => {
    for (let u = readers.shift(); u; u = readers.shift()) {
      if (Date.now() - started > ROUND_BUDGET_MS || !withinBudget(ctx)) return;
      try {
        if (await prepare(ctx, u, sponsorship, allowed)) made++;
      } catch (e) {
        ctx.log(`briefing of subscriber ${u.id} failed: ${(e as Error).message}`);
        // Not tried again for this digest: an empty briefing is never shown.
        store(ctx, u.id, { focuses: [], points: [] });
      }
    }
  }));
  return made;
}

/** The entries the reader's next digest will hold. */
function upcoming(ctx: Ctx, u: SubscriberRow, sponsorship: Sponsorship): Owed[] {
  const { config, db } = ctx;
  const at = Math.max(ctx.now(), u.next_digest_at);
  const subs = stmt(db, "SELECT id, feed_id, COALESCE(last_digest_at, confirmed_at) AS since FROM subscriptions WHERE subscriber_id = ? AND status = 'active'").all(u.id) as { id: number; feed_id: number; since: number }[];
  const due = subs.filter((s) => {
    const cadence = effectiveCadence(config, u, at, sponsorship.covers(s.feed_id, s.id));
    return s.since < slotStart(at, config.timeZone, u.digest_hour ?? config.digestHour, cadence, u.digest_weekday ?? config.digestWeekday);
  });
  return screen(ctx, due.flatMap((s) => owedEntries(ctx, s.id, DAILY_HORIZON))).send;
}

async function prepare(ctx: Ctx, u: SubscriberRow, sponsorship: Sponsorship, allowed: (feedId: number) => boolean): Promise<boolean> {
  const { db } = ctx;
  const rows = upcoming(ctx, u, sponsorship).filter((r) => allowed(r.feed_id)).sort((a, b) => a.entry_id - b.entry_id).slice(-ENTRIES_MAX);
  if (rows.length === 0) return false;
  const read = stmt(db, `SELECT f.title AS feed, e.title, COALESCE(x.summary, substr(e.summary, 1, 700)) AS text FROM entries e JOIN feeds f ON f.id = e.feed_id
    LEFT JOIN entry_summaries x ON x.entry_id = e.id AND x.status = 'done' WHERE e.id = ?`);
  const focuses = getFocuses(ctx, u.id);
  const { points, usage } = await ctx.ai!.brief({
    language: messages(u.locale).ai.languageName, focuses, entries: rows.map((r) => read.get(r.entry_id) as unknown as AiEntry),
  });
  record(ctx, usage);
  count(ctx, 'ai.briefings');
  store(ctx, u.id, points ? { focuses, points: checked(points, focuses, rows.map((r) => r.entry_id)) } : { focuses: [], points: [] });
  return points !== null;
}

/** Only points on a real focus, resting on real entries, as plain text without addresses. */
export function checked(points: BriefPoint[], focuses: string[], entryIds: number[]): StoredPoint[] {
  const out: StoredPoint[] = [];
  const perFocus = new Map<string, number>();
  for (const p of Array.isArray(points) ? points : []) {
    const focus = focuses[p?.focus];
    const text = typeof p?.text === 'string' ? withoutAddresses(p.text).slice(0, POINT_MAX) : '';
    const entries = Array.isArray(p?.items) ? [...new Set(p.items.map((i) => entryIds[i]).filter((id) => id !== undefined))] : [];
    if (!focus || !text || entries.length === 0) continue;
    const n = perFocus.get(focus) ?? 0;
    if (n >= POINTS_PER_FOCUS) continue;
    perFocus.set(focus, n + 1);
    out.push({ focus, text, entries });
  }
  return out;
}

/** An address in the text can only come from an entry that tries to place it there: links are ours. */
export function withoutAddresses(s: string): string {
  return s.replace(/\b(?:https?:\/\/|www\.)\S+/gi, '').replace(/[ \t]+/g, ' ').trim();
}

function store(ctx: Ctx, subscriberId: number, b: Stored): void {
  // Nothing for a reader who left, or withdrew, while the provider was answering.
  ctx.db.prepare(`INSERT INTO briefings (subscriber_id, created_at, body) SELECT id, ?, ? FROM subscribers WHERE id = ? AND ai_consent_at IS NOT NULL
    ON CONFLICT (subscriber_id) DO UPDATE SET created_at = excluded.created_at, body = excluded.body`).run(ctx.now(), JSON.stringify(b), subscriberId);
}

/** The briefing for a digest holding these entries, taken out of store; null if there is none. */
export function takeBriefing(ctx: Ctx, u: SubscriberRow, rows: Owed[]): Briefing | null {
  if (!ctx.ai || !u.ai_consent_at) return null;
  const row = stmt(ctx.db, 'SELECT body FROM briefings WHERE subscriber_id = ?').get(u.id) as { body: string } | undefined;
  if (!row) return null;
  stmt(ctx.db, 'DELETE FROM briefings WHERE subscriber_id = ?').run(u.id);
  if (!hasAi(ctx, u)) return null;
  const { focuses, points } = JSON.parse(row.body) as Stored;
  if (focuses.length === 0) return null;
  const inDigest = new Set(rows.map((r) => r.entry_id));
  const read = stmt(ctx.db, 'SELECT e.title, COALESCE(e.link, f.site_url, f.url) AS link FROM entries e JOIN feeds f ON f.id = e.feed_id WHERE e.id = ?');
  return {
    subscriberId: u.id,
    focuses: focuses.map((focus) => ({
      focus,
      points: points.filter((p) => p.focus === focus && p.entries.every((id) => inDigest.has(id)))
        .map((p) => ({ text: p.text, sources: p.entries.map((id) => read.get(id) as { title: string; link: string }) })),
    })),
  };
}
