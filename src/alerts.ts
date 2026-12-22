// Keyword alerts (watch plan): a word or phrase the reader chose appears in one of their
// feeds, and they get that entry at once instead of in their next digest. An entry sent as an
// alert is not sent again in the digest. At most ALERTS_PER_DAY emails a day per reader; what
// comes after waits for the digest. Filters and pauses apply first (src/watch.ts).

import type { Ctx } from './context.ts';
import { stmt } from './db.ts';
import { deliver, type Owed } from './delivery.ts';
import { canSendBulk } from './mail/quota.ts';
import { renderAlertMail } from './mail/render.ts';
import type { SubscriberRow } from './model.ts';
import { feedBranding } from './publishers.ts';
import { allow, DAY } from './ratelimit.ts';
import { count, getState, setState } from './stats.ts';
import { cleanWords, matchedWords, readerHasWatch, screen } from './watch.ts';

export const ALERTS_PER_DAY = 10;
const STATE = 'alerts.entry';

/** Looks at the entries that appeared since the last round. Returns how many emails went out. */
export async function sendAlerts(ctx: Ctx): Promise<number> {
  const { db } = ctx;
  const now = ctx.now();
  const { top } = db.prepare('SELECT COALESCE(MAX(id), 0) AS top FROM entries').get() as { top: number };
  const last = getState(db, STATE);
  // Advanced first: an entry is looked at once. If this round is cut short, digests carry the rest.
  if (last === null || Number(last) !== top) setState(db, STATE, String(top));
  if (last === null || top <= Number(last)) return 0;
  const readers = (db.prepare("SELECT * FROM subscribers WHERE status = 'active' AND alert_words <> ''").all() as unknown as SubscriberRow[]).filter((u) => readerHasWatch(u, now));
  if (readers.length === 0) return 0;

  const fresh = new Map<number, { id: number; text: string; seen: number }[]>();
  for (const e of db.prepare('SELECT id, feed_id, title, summary, first_seen_at FROM entries WHERE id > ? AND id <= ? AND baseline = 0').all(Number(last), top) as { id: number; feed_id: number; title: string; summary: string; first_seen_at: number }[]) {
    const list = fresh.get(e.feed_id) ?? [];
    list.push({ id: e.id, text: `${e.title}\n${e.summary}`, seen: e.first_seen_at });
    fresh.set(e.feed_id, list);
  }
  if (fresh.size === 0) return 0;

  let sent = 0;
  const subsOf = stmt(db, "SELECT id, feed_id, created_at FROM subscriptions WHERE subscriber_id = ? AND status = 'active' ORDER BY id");
  for (const u of readers) {
    const words = new Set<string>();
    const rows: Owed[] = [];
    for (const s of subsOf.all(u.id) as { id: number; feed_id: number; created_at: number }[]) {
      for (const e of fresh.get(s.feed_id) ?? []) {
        if (e.seen < s.created_at) continue;
        const hits = matchedWords(u.alert_words, e.text);
        if (hits.length === 0) continue;
        rows.push({ subscription_id: s.id, subscriber_id: u.id, feed_id: s.feed_id, entry_id: e.id });
        for (const h of hits) words.add(h);
      }
    }
    if (rows.length === 0) continue;
    // What filters hold back stays for the digest pass, which records it.
    const { send } = screen(ctx, rows);
    if (send.length === 0) continue;
    if (!canSendBulk(ctx)) return sent;
    if (!allow(db, `alert:${u.id}`, ALERTS_PER_DAY, DAY, now)) continue;
    const ok = await deliver(ctx, u, send, (feed) => feedBranding(ctx, feed), (sections) => renderAlertMail(ctx.config, u.locale, sections, u.email, u.id, [...words], u.mail_style));
    if (ok) {
      sent++;
      count(ctx, 'mail.alerts');
    }
  }
  return sent;
}

export function setAlertWords(ctx: Ctx, subscriberId: number, words: string): void {
  ctx.db.prepare('UPDATE subscribers SET alert_words = ? WHERE id = ?').run(cleanWords(words), subscriberId);
}
