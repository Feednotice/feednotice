// Email templates. Text first: everything must read without images or HTML.
// The HTML version only adds clickable links: no image, no pixel, no rewritten link.
// Each email is written in the subscriber's language.

import type { Config } from '../config.ts';
import { truncate } from '../feed/text.ts';
import { formatDate, messages, type Locale } from '../i18n/index.ts';
import type { Cadence, EntryRow, FeedRow } from '../model.ts';
import { signToken } from '../tokens.ts';
import type { OutgoingMail } from './mailer.ts';

export function entryLink(entry: Pick<EntryRow, 'link'>, feed: Pick<FeedRow, 'site_url' | 'url'>): string {
  return entry.link ?? feed.site_url ?? feed.url;
}

export function unsubscribeUrl(config: Config, subscriptionId: number): string {
  return `${config.baseUrl}/u/${signToken(config.secret, 'unsubscribe', subscriptionId)}`;
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}

function htmlParagraphs(text: string): string {
  return text.split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('\n');
}

function htmlPage(locale: Locale, body: string): string {
  return `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="font-family: Georgia, serif; font-size: 17px; line-height: 1.5; color: #1a1a1a; max-width: 38em; margin: 0 auto; padding: 1em;">
${body}
</body></html>`;
}

/** Common footer of subscription emails. */
function footer(config: Config, locale: Locale, feed: FeedRow, subscriptionId: number): { text: string; html: string } {
  const msg = messages(locale);
  const m = msg.mail;
  const unsub = unsubscribeUrl(config, subscriptionId);
  const manage = `${config.baseUrl}/account?lang=${locale}`;
  const text = [
    '-- ',
    m.footerWhy(feed.title, feed.url),
    `${msg.label(m.footerUnsubscribe)} ${unsub}`,
    `${msg.label(m.footerManage)} ${manage}`,
    m.footerNoTracking(config.serviceName),
  ].join('\n');
  const html = `<hr style="border: 0; border-top: 1px solid #ccc; margin-top: 2em;">
<p style="font-size: 14px; color: #555;">${esc(m.footerWhyShort(feed.title))}<br>
<a href="${esc(unsub)}">${esc(m.footerUnsubscribe)}</a> · <a href="${esc(manage)}">${esc(m.footerManage)}</a><br>
${esc(m.footerNoTracking(config.serviceName))}</p>`;
  return { text, html };
}

/** List headers: one-click unsubscribe (RFC 2369, RFC 8058). */
function listHeaders(config: Config, feed: FeedRow, subscriptionId: number): Record<string, string> {
  const host = new URL(config.baseUrl).hostname;
  return {
    'List-Unsubscribe': `<${unsubscribeUrl(config, subscriptionId)}>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    // No label: an accented label would get the whole header encoded, identifier included.
    'List-Id': `<feed-${feed.id}.${host}>`,
  };
}

/**
 * Text from a feed going into a header (sender name, subject): invisible and control
 * characters removed, and anything looking like an encoded word (=?…?=), which some mail apps
 * would decode into a fake address.
 */
export function headerText(s: string): string {
  return s.replace(/\s+/g, ' ').replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/=\?[^?\s]*\?[bq]\?[^?\s]*\?=/gi, '').replace(/[<>"]/g, '').replace(/\s+/g, ' ').trim();
}

/** "Feed via Service": the feed's part kept short, so the service's name always shows. */
function fromName(config: Config, locale: Locale, feed: FeedRow): string {
  return messages(locale).mail.via(truncate(headerText(feed.title), 30), config.serviceName);
}

/** A line about the reader's plan, at the top of their digest (src/delivery.ts). */
export type DigestNotice =
  | { kind: 'trial-ends'; at: number; then: Cadence; url: string }
  | { kind: 'daily-needs-plan'; then: Cadence; url: string };

interface DigestItem { e: EntryRow; date: string; summary: string; link: string }
interface DigestSection<S> { source: S; feed: FeedRow; items: DigestItem[]; more: number; moreLink: string }

/**
 * Entries as they go into a digest: at most DIGEST_MAX_PER_FEED per feed (the most recent),
 * then "N more on <site>"; past DIGEST_MAX_BYTES (Gmail clips long emails), summaries are left
 * out, feed by feed from the one that takes the most room.
 */
function digestSections<S extends { feed: FeedRow; entries: EntryRow[] }>(config: Config, locale: Locale, sections: S[], summaryMax: number): DigestSection<S>[] {
  const out = sections.map((s) => {
    const shown = s.entries.slice(-config.digestMaxPerFeed);
    return {
      source: s,
      feed: s.feed,
      items: shown.map((e) => ({ e, date: formatDate(locale, config.timeZone, e.published_at), summary: truncate(e.summary, summaryMax), link: entryLink(e, s.feed) })),
      more: s.entries.length - shown.length,
      moreLink: s.feed.site_url ?? s.feed.url,
    };
  });
  const weight = (i: DigestItem) => Buffer.byteLength(i.e.title) + 2 * Buffer.byteLength(i.link) + i.date.length + 200;
  const summaries = (s: DigestSection<S>) => s.items.reduce((n, i) => n + Buffer.byteLength(i.summary), 0);
  let size = out.reduce((n, s) => n + s.items.reduce((m, i) => m + weight(i), 0) + summaries(s) + 300, 2000);
  for (const s of [...out].sort((a, b) => summaries(b) - summaries(a))) {
    if (size <= config.digestMaxBytes) break;
    size -= summaries(s);
    for (const i of s.items) i.summary = '';
  }
  return out;
}

function noticeLines(config: Config, locale: Locale, n: DigestNotice | null): { text: string[]; html: string } {
  if (!n) return { text: [], html: '' };
  const msg = messages(locale);
  const m = msg.mail;
  const line = n.kind === 'trial-ends' ? m.trialEnds(formatDate(locale, config.timeZone, n.at), msg.cadence[n.then]) : m.dailyNeedsPlan(msg.cadence[n.then]);
  return {
    text: [line, ...(n.url ? [`${msg.label(m.keepDaily)} ${n.url}`] : []), ''],
    html: `<p style="background: #f3f1ea; padding: 0.6em 0.8em; font-size: 15px;">${esc(line)}${n.url ? ` <a href="${esc(n.url)}">${esc(m.keepDaily)}</a>` : ''}</p>`,
  };
}

function moreLine(locale: Locale, s: { more: number; moreLink: string }): { text: string[]; html: string } {
  if (s.more <= 0) return { text: [], html: '' };
  const label = messages(locale).mail.moreOn(s.more, hostOf(s.moreLink));
  return { text: [`${label}: ${s.moreLink}`, ''], html: `<p><a href="${esc(s.moreLink)}">${esc(label)}</a></p>` };
}

/** A digest with a single feed: it comes from that feed, as before. */
export function renderDigestMail(
  config: Config, locale: Locale, feed: FeedRow, entries: EntryRow[], to: string, subscriptionId: number, kind: Cadence,
  extra: DigestNotice | null = null,
): OutgoingMail {
  const m = messages(locale).mail;
  const n = entries.length;
  const heading = m.digestHeading[kind];
  const f = footer(config, locale, feed, subscriptionId);
  const [section] = digestSections(config, locale, [{ feed, entries }], 400);
  const note = noticeLines(config, locale, extra);
  const more = moreLine(locale, section);
  const text = [
    `${heading} — ${feed.title}`,
    '',
    ...note.text,
    ...section.items.flatMap((b) => [`* ${b.e.title}`, ...(b.date ? [`  ${b.date}`] : []), ...(b.summary ? [indent(b.summary)] : []), `  ${b.link}`, '']),
    ...more.text,
    f.text,
  ].join('\n');
  const html = htmlPage(locale, `<h1 style="font-size: 22px;">${esc(heading)}</h1>
<p style="color: #555;">${esc(feed.title)}</p>
${note.html}
${section.items.map((b) => `<h2 style="font-size: 18px; margin-bottom: 0.2em;"><a href="${esc(b.link)}">${esc(b.e.title)}</a></h2>
${b.date ? `<p style="color: #555; margin-top: 0;">${esc(b.date)}</p>` : ''}
${b.summary ? htmlParagraphs(b.summary) : ''}`).join('\n')}
${more.html}
${f.html}`);
  return {
    to,
    fromName: fromName(config, locale, feed),
    subject: `${heading} (${m.count(n)}) — ${truncate(headerText(feed.title), 80)}`,
    text,
    html,
    headers: listHeaders(config, feed, subscriptionId),
  };
}

/** Stops every subscription of the reader: the one-click link of a digest gathering several feeds. */
export function stopDigestUrl(config: Config, subscriberId: number): string {
  return `${config.baseUrl}/u/digest/${signToken(config.secret, 'stop-digest', subscriberId)}`;
}

/** One digest gathering several feeds: a section per feed, each with its own unsubscribe link. */
export function renderMergedDigestMail(
  config: Config, locale: Locale, sections: { subscriptionId: number; feed: FeedRow; entries: EntryRow[] }[],
  to: string, subscriberId: number, kind: Cadence, extra: DigestNotice | null = null,
): OutgoingMail {
  const msg = messages(locale);
  const m = msg.mail;
  const n = sections.reduce((sum, s) => sum + s.entries.length, 0);
  const heading = m.digestHeading[kind];
  const stop = stopDigestUrl(config, subscriberId);
  const manage = `${config.baseUrl}/account?lang=${locale}`;
  const note = noticeLines(config, locale, extra);
  const blocks = digestSections(config, locale, sections, 300).map((s) => ({ ...s, unsub: unsubscribeUrl(config, s.source.subscriptionId), moreOn: moreLine(locale, s) }));
  const text = [
    heading,
    '',
    ...note.text,
    ...blocks.flatMap((b) => [
      `== ${b.feed.title} ==`,
      '',
      ...b.items.flatMap((i) => [`* ${i.e.title}`, ...(i.date ? [`  ${i.date}`] : []), ...(i.summary ? [indent(i.summary)] : []), `  ${i.link}`, '']),
      ...b.moreOn.text,
      `${msg.label(m.mergedUnsubscribeFeed)} ${b.unsub}`,
      '',
    ]),
    '-- ',
    m.mergedWhy(sections.length, kind),
    `${msg.label(m.mergedStop)} ${stop}`,
    `${msg.label(m.footerManage)} ${manage}`,
    m.footerNoTracking(config.serviceName),
  ].join('\n');
  const html = htmlPage(locale, `<h1 style="font-size: 22px;">${esc(heading)}</h1>
${note.html}
${blocks.map((b) => `<h2 style="font-size: 20px; margin-top: 1.6em; border-bottom: 1px solid #ccc;">${esc(b.feed.title)}</h2>
${b.items.map((i) => `<h3 style="font-size: 17px; margin-bottom: 0.2em;"><a href="${esc(i.link)}">${esc(i.e.title)}</a></h3>
${i.date ? `<p style="color: #555; margin-top: 0;">${esc(i.date)}</p>` : ''}
${i.summary ? htmlParagraphs(i.summary) : ''}`).join('\n')}
${b.moreOn.html}
<p style="font-size: 14px;"><a href="${esc(b.unsub)}">${esc(m.mergedUnsubscribeFeed)}</a></p>`).join('\n')}
<hr style="border: 0; border-top: 1px solid #ccc; margin-top: 2em;">
<p style="font-size: 14px; color: #555;">${esc(m.mergedWhy(sections.length, kind))}<br>
<a href="${esc(stop)}">${esc(m.mergedStop)}</a> · <a href="${esc(manage)}">${esc(m.footerManage)}</a><br>
${esc(m.footerNoTracking(config.serviceName))}</p>`);
  const host = new URL(config.baseUrl).hostname;
  return {
    to,
    fromName: config.serviceName,
    subject: m.mergedSubject(kind, n, sections.length),
    text,
    html,
    headers: {
      'List-Unsubscribe': `<${stop}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      'List-Id': `<digest.${host}>`,
    },
  };
}

/** A publisher has more subscribers than their plan sponsors (src/schedule.ts). */
export function renderCeilingMail(config: Config, locale: Locale, to: string, p: { plan: string; subscribers: number; ceiling: number }): OutgoingMail {
  const m = messages(locale).mail;
  return {
    to,
    fromName: config.serviceName,
    subject: m.ceilingSubject(config.serviceName),
    text: m.ceilingBody({ ...p, service: config.serviceName, contact: config.contactEmail }),
    headers: { 'Auto-Submitted': 'auto-generated' },
  };
}

/** The feed no longer answers: what happens next, and how to stop now. */
export function renderDeadFeedMail(config: Config, locale: Locale, feed: FeedRow, to: string, subscriptionId: number, endsAt: number): OutgoingMail {
  const msg = messages(locale);
  const m = msg.mail;
  const since = formatDate(locale, config.timeZone, feed.last_success_at ?? feed.created_at);
  const until = formatDate(locale, config.timeZone, endsAt);
  const f = footer(config, locale, feed, subscriptionId);
  const paragraphs = m.deadBody({ feed: feed.title, url: feed.url, since, until });
  return {
    to,
    fromName: fromName(config, locale, feed),
    subject: m.deadSubject(truncate(headerText(feed.title), 100)),
    text: [...paragraphs.flatMap((p) => [p, '']), f.text].join('\n'),
    html: htmlPage(locale, `${paragraphs.map((p) => `<p>${esc(p)}</p>`).join('\n')}\n${f.html}`),
    headers: listHeaders(config, feed, subscriptionId),
  };
}

/** The operator blocked the feed: the subscription has ended. */
export function renderFeedRemovedMail(config: Config, locale: Locale, feed: FeedRow, to: string): OutgoingMail {
  const m = messages(locale).mail;
  return {
    to,
    fromName: config.serviceName,
    subject: m.removedSubject(truncate(headerText(feed.title || hostOf(feed.url)), 100)),
    text: m.removedBody({ feed: feed.title, url: feed.url, service: config.serviceName, contact: config.contactEmail }),
    headers: { 'Auto-Submitted': 'auto-generated' },
  };
}

/** A publisher's own words in the confirmation email (paid plans), set apart and attributed. */
export interface ConfirmWelcome {
  name: string;
  text: string;
}

export function renderConfirmationMail(
  config: Config, locale: Locale, feed: FeedRow, to: string, confirmUrl: string, schedule: string, welcome: ConfirmWelcome | null = null,
): OutgoingMail {
  const msg = messages(locale);
  const quoted = welcome ? `\n\n${msg.mail.welcomeFrom(welcome.name)}\n\n${welcome.text.trim().split('\n').map((l) => `  ${l}`.trimEnd()).join('\n')}` : '';
  return {
    to,
    fromName: config.serviceName,
    subject: msg.mail.confirmSubject(hostOf(feed.url)),
    text: msg.mail.confirmBody({
      feed: feed.title, url: feed.url, welcome: quoted, cadence: schedule, link: confirmUrl, days: config.pendingTtlDays,
      service: config.serviceName, baseUrl: config.baseUrl, contact: config.contactEmail,
    }),
    headers: { 'Auto-Submitted': 'auto-generated' },
  };
}

export function renderAlreadySubscribedMail(config: Config, locale: Locale, feed: FeedRow, to: string): OutgoingMail {
  const m = messages(locale).mail;
  return {
    to,
    fromName: config.serviceName,
    subject: m.alreadySubject(hostOf(feed.url)),
    text: m.alreadyBody({ feed: feed.title, manage: `${config.baseUrl}/account?lang=${locale}`, service: config.serviceName, baseUrl: config.baseUrl }),
    headers: { 'Auto-Submitted': 'auto-generated' },
  };
}

export function renderPublisherLinkMail(config: Config, locale: Locale, to: string, link: string): OutgoingMail {
  const m = messages(locale).mail;
  return {
    to,
    fromName: config.serviceName,
    subject: m.publisherSubject(config.serviceName),
    text: m.publisherBody({ link, service: config.serviceName, baseUrl: config.baseUrl }),
    headers: { 'Auto-Submitted': 'auto-generated' },
  };
}

export function renderManageLinkMail(config: Config, locale: Locale, to: string, manageUrl: string): OutgoingMail {
  const m = messages(locale).mail;
  return {
    to,
    fromName: config.serviceName,
    subject: m.manageSubject(config.serviceName),
    text: m.manageBody({ link: manageUrl, service: config.serviceName, baseUrl: config.baseUrl }),
    headers: { 'Auto-Submitted': 'auto-generated' },
  };
}

function indent(s: string): string {
  return s.split('\n').map((l) => `  ${l}`).join('\n');
}

function hostOf(url: string): string {
  try { return new URL(url).hostname; } catch { return url; }
}
