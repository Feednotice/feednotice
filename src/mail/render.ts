// Email templates. Text first: everything must read without images or HTML. The HTML version
// (src/mail/design.ts) adds the look and clickable links: nothing loaded from a server, no
// pixel, no rewritten link. Each email is written in the subscriber's language, in the style
// they chose; 'text' sends no HTML at all.

import type { Config } from '../config.ts';
import { truncate } from '../feed/text.ts';
import { formatDate, messages, type Locale } from '../i18n/index.ts';
import type { Cadence, EntryRow, FeedRow } from '../model.ts';
import { signToken } from '../tokens.ts';
import {
  esc, heading as title, Images, item, letter, link, mailPage, note as noteBox, paragraphs, sectionHeader, soft, subheading,
  type MailBranding, type MailStyle, type PageOptions,
} from './design.ts';
import type { MailAttachment, OutgoingMail } from './mailer.ts';

export function entryLink(entry: Pick<EntryRow, 'link'>, feed: Pick<FeedRow, 'site_url' | 'url'>): string {
  return entry.link ?? feed.site_url ?? feed.url;
}

export function unsubscribeUrl(config: Config, subscriptionId: number): string {
  return `${config.baseUrl}/u/${signToken(config.secret, 'unsubscribe', subscriptionId)}`;
}

/** The HTML of an email, unless the reader wants plain text. */
function dressed(style: MailStyle, build: () => { html: string; attachments?: MailAttachment[] }): { html?: string; attachments?: MailAttachment[] } {
  if (style === 'text') return {};
  const { html, attachments } = build();
  return attachments?.length ? { html, attachments } : { html };
}

function pageOptions(config: Config, locale: Locale, style: MailStyle, preheader = '', color = config.mailColor): PageOptions {
  return { locale, service: config.serviceName, color, style, preheader };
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
  const html = `${esc(m.footerWhyShort(feed.title))}<br>
${link(unsub, m.footerUnsubscribe, config.mailColor)} · ${link(manage, m.footerManage, config.mailColor)}<br>
${esc(m.footerNoTracking(config.serviceName))}`;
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
function digestSections<S extends { feed: FeedRow; entries: EntryRow[] }>(config: Config, locale: Locale, sections: S[], summaryMax: number, style: MailStyle): DigestSection<S>[] {
  const out = sections.map((s) => {
    const shown = s.entries.slice(-config.digestMaxPerFeed);
    return {
      source: s,
      feed: s.feed,
      items: shown.map((e) => ({ e, date: formatDate(locale, config.timeZone, e.published_at), summary: style === 'compact' ? '' : truncate(e.summary, summaryMax), link: entryLink(e, s.feed) })),
      more: s.entries.length - shown.length,
      moreLink: s.feed.site_url ?? s.feed.url,
    };
  });
  // The HTML around each entry and each feed, measured (test/mail-design.test.ts checks the total).
  const weight = (i: DigestItem) => Buffer.byteLength(i.e.title) + Buffer.byteLength(i.link) + i.date.length + 300;
  const summaries = (s: DigestSection<S>) => s.items.reduce((n, i) => n + Buffer.byteLength(i.summary), 0);
  let size = out.reduce((n, s) => n + s.items.reduce((m, i) => m + weight(i), 0) + summaries(s) + 700, 3300);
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
    html: noteBox(`${esc(line)}${n.url ? ` ${link(n.url, m.keepDaily, config.mailColor)}` : ''}`),
  };
}

function moreLine(config: Config, locale: Locale, s: { more: number; moreLink: string }): { text: string[]; html: string } {
  if (s.more <= 0) return { text: [], html: '' };
  const label = messages(locale).mail.moreOn(s.more, hostOf(s.moreLink));
  return { text: [`${label}: ${s.moreLink}`, ''], html: `<p style="margin:20px 0 0">${link(s.moreLink, label, config.mailColor)}</p>` };
}

/** What is new on the reader's focuses, written by a model from entries of the same digest (src/ai/). */
export interface Briefing {
  subscriberId: number;
  focuses: { focus: string; points: { text: string; sources: { title: string; link: string }[] }[] }[];
}

function briefingBlock(config: Config, locale: Locale, b: Briefing | null, style: MailStyle): { text: string[]; html: string } {
  if (!b) return { text: [], html: '' };
  const msg = messages(locale);
  const m = msg.ai;
  const report = `${config.baseUrl}/u/ai/${signToken(config.secret, 'report-ai', b.subscriberId)}`;
  return {
    text: [
      `== ${m.briefingHeading} ==`, '',
      ...b.focuses.flatMap((f) => [`${f.focus}`, ...(f.points.length
        ? f.points.flatMap((p) => [`- ${p.text}`, ...p.sources.map((s) => `  ${s.title}: ${s.link}`)])
        : [`  ${m.briefingNothing}`]), '']),
      m.briefingNote, `${msg.label(m.briefingReport)} ${report}`, '',
    ],
    html: `<div class="note" style="margin:18px 0 0;padding:14px 18px;background:#f3f1ea">
${subheading(m.briefingHeading, 2, style)}
${b.focuses.map((f) => `${subheading(f.focus, 3, style)}
${f.points.length ? `<ul style="margin:4px 0 0;padding-left:20px">${f.points.map((p) => `<li style="margin:0 0 6px">${esc(p.text)} ${p.sources.map((s, i) => `[${link(s.link, p.sources.length > 1 ? `${i + 1}. ${truncate(s.title, 40)}` : truncate(s.title, 60), config.mailColor)}]`).join(' ')}</li>`).join('')}</ul>` : soft(esc(m.briefingNothing), style, '2px 0 0')}`).join('\n')}
${soft(`${esc(m.briefingNote)} ${link(report, m.briefingReport, SOFT_LINK)}`, style, '12px 0 0')}
</div>`,
  };
}

/** What a digest looks like: the reader's style, and the publisher's look (paid plans). */
export interface DigestLook { style?: MailStyle; branding?: MailBranding | null; briefing?: Briefing | null }

/** Shown next to the subject in the list of messages: the first titles. */
function preheaderOf(sections: { items: DigestItem[] }[]): string {
  return truncate(sections.flatMap((s) => s.items.slice(-2).reverse().map((i) => i.e.title)).slice(0, 4).join(' · '), 140);
}

function itemsHtml(config: Config, s: { items: DigestItem[] }, style: MailStyle, branding: MailBranding | null, level: 2 | 3): string {
  return s.items.map((i) => item({ title: i.e.title, link: i.link, date: i.date, summary: i.summary }, style, config.mailColor, branding?.font ?? 'serif', level)).join('\n');
}

/** A digest with a single feed: it comes from that feed, as before. */
export function renderDigestMail(
  config: Config, locale: Locale, feed: FeedRow, entries: EntryRow[], to: string, subscriptionId: number, kind: Cadence,
  extra: DigestNotice | null = null, look: DigestLook = {},
): OutgoingMail {
  const m = messages(locale).mail;
  const n = entries.length;
  const heading = m.digestHeading[kind];
  const { style = 'classic', branding = null } = look;
  const brief = briefingBlock(config, locale, look.briefing ?? null, style);
  const f = footer(config, locale, feed, subscriptionId);
  const [section] = digestSections(config, locale, [{ feed, entries }], 400, style);
  const note = noticeLines(config, locale, extra);
  const more = moreLine(config, locale, section);
  const text = [
    `${heading} — ${feed.title}`,
    '',
    ...note.text,
    ...brief.text,
    ...section.items.flatMap((b) => [`* ${b.e.title}`, ...(b.date ? [`  ${b.date}`] : []), ...(b.summary ? [indent(b.summary)] : []), `  ${b.link}`, '']),
    ...more.text,
    f.text,
  ].join('\n');
  return {
    to,
    fromName: fromName(config, locale, feed),
    subject: `${heading} (${m.count(n)}) — ${truncate(headerText(feed.title), 80)}`,
    text,
    ...dressed(style, () => {
      const images = new Images();
      const body = `${title(heading, style)}
${soft(esc(m.count(n)), style)}
${note.html}
${brief.html}
${sectionHeader(feed.title, style, config.mailColor, branding, images)}
${itemsHtml(config, section, style, branding, 3)}
${more.html}`;
      return { html: mailPage(pageOptions(config, locale, style, preheaderOf([section])), body, f.html), attachments: images.attachments };
    }),
    headers: listHeaders(config, feed, subscriptionId),
  };
}

/** Stops every subscription of the reader: the one-click link of a digest gathering several feeds. */
export function stopDigestUrl(config: Config, subscriberId: number): string {
  return `${config.baseUrl}/u/digest/${signToken(config.secret, 'stop-digest', subscriberId)}`;
}

/** Links that should not draw the eye. */
const SOFT_LINK = '#5b5b57';

/** One feed's part of an email. */
export interface MailSection { subscriptionId: number; feed: FeedRow; entries: EntryRow[]; branding?: MailBranding | null }

/** One digest gathering several feeds: a section per feed, each with its own unsubscribe link. */
export function renderMergedDigestMail(
  config: Config, locale: Locale, sections: MailSection[],
  to: string, subscriberId: number, kind: Cadence, extra: DigestNotice | null = null, style: MailStyle = 'classic', briefing: Briefing | null = null,
): OutgoingMail {
  const msg = messages(locale);
  const m = msg.mail;
  const n = sections.reduce((sum, s) => sum + s.entries.length, 0);
  const heading = m.digestHeading[kind];
  const stop = stopDigestUrl(config, subscriberId);
  const manage = `${config.baseUrl}/account?lang=${locale}`;
  const note = noticeLines(config, locale, extra);
  const brief = briefingBlock(config, locale, briefing, style);
  const blocks = digestSections(config, locale, sections, 300, style).map((s) => ({ ...s, unsub: unsubscribeUrl(config, s.source.subscriptionId), moreOn: moreLine(config, locale, s) }));
  const text = [
    heading,
    '',
    ...note.text,
    ...brief.text,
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
  const host = new URL(config.baseUrl).hostname;
  return {
    to,
    fromName: config.serviceName,
    subject: m.mergedSubject(kind, n, sections.length),
    text,
    ...dressed(style, () => {
      const images = new Images();
      const body = `${title(heading, style)}
${soft(blocks.map((b) => `${esc(b.feed.title)}&nbsp;(${b.source.entries.length})`).join(' · '), style)}
${note.html}
${brief.html}
${blocks.map((b) => `${sectionHeader(b.feed.title, style, config.mailColor, b.source.branding ?? null, images)}
${itemsHtml(config, b, style, b.source.branding ?? null, 3)}
${b.moreOn.html}
${soft(link(b.unsub, m.mergedUnsubscribeFeed, SOFT_LINK), style, '16px 0 0')}`).join('\n')}`;
      const foot = `${esc(m.mergedWhy(sections.length, kind))}<br>
${link(stop, m.mergedStop, config.mailColor)} · ${link(manage, m.footerManage, config.mailColor)}<br>
${esc(m.footerNoTracking(config.serviceName))}`;
      return { html: mailPage(pageOptions(config, locale, style, preheaderOf(blocks)), body, foot), attachments: images.attachments };
    }),
    headers: {
      'List-Unsubscribe': `<${stop}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      'List-Id': `<digest.${host}>`,
    },
  };
}

/** Subject, text and HTML of one of the service's own letters: the text is the reference. */
function asLetter(config: Config, locale: Locale, style: MailStyle, subject: string, text: string, action: { url: string; label: string } | null = null): Pick<OutgoingMail, 'subject' | 'text' | 'html'> {
  return { subject, text, ...dressed(style, () => ({ html: letter(pageOptions(config, locale, style), subject, text, action, config.baseUrl) })) };
}

/** A publisher has more subscribers than their plan sponsors (src/schedule.ts). */
export function renderCeilingMail(config: Config, locale: Locale, to: string, p: { plan: string; subscribers: number; ceiling: number }): OutgoingMail {
  const m = messages(locale).mail;
  return {
    to,
    fromName: config.serviceName,
    ...asLetter(config, locale, 'classic', m.ceilingSubject(config.serviceName), m.ceilingBody({ ...p, service: config.serviceName, contact: config.contactEmail })),
    headers: { 'Auto-Submitted': 'auto-generated' },
  };
}

/** New entries with a word the reader watches for (src/alerts.ts). */
export function renderAlertMail(config: Config, locale: Locale, sections: MailSection[], to: string, subscriberId: number, words: string[], style: MailStyle = 'classic'): OutgoingMail {
  const msg = messages(locale);
  const m = msg.join;
  const stop = `${config.baseUrl}/u/alerts/${signToken(config.secret, 'stop-alerts', subscriberId)}`;
  const manage = `${config.baseUrl}/account?lang=${locale}`;
  const blocks = digestSections(config, locale, sections, 600, style);
  const list = words.join(', ');
  const heading = m.alertHeading(truncate(list, 60));
  const text = [
    heading,
    '',
    ...blocks.flatMap((b) => [
      `== ${b.feed.title} ==`,
      '',
      ...b.items.flatMap((i) => [`* ${i.e.title}`, ...(i.date ? [`  ${i.date}`] : []), ...(i.summary ? [indent(i.summary)] : []), `  ${i.link}`, '']),
      ...moreLine(config, locale, b).text,
    ]),
    '-- ',
    m.alertWhy,
    `${msg.label(m.alertStop)} ${stop}`,
    `${msg.label(msg.mail.footerManage)} ${manage}`,
    msg.mail.footerNoTracking(config.serviceName),
  ].join('\n');
  return {
    to,
    fromName: config.serviceName,
    subject: m.alertSubject(truncate(list, 40), truncate(headerText(blocks[0].items[0].e.title), 90)),
    text,
    ...dressed(style, () => {
      const images = new Images();
      const body = `${title(heading, style)}
${blocks.map((b) => `${sectionHeader(b.feed.title, style, config.mailColor, b.source.branding ?? null, images)}
${itemsHtml(config, b, style, b.source.branding ?? null, 3)}
${moreLine(config, locale, b).html}`).join('\n')}`;
      const foot = `${esc(m.alertWhy)}<br>
${link(stop, m.alertStop, config.mailColor)} · ${link(manage, msg.mail.footerManage, config.mailColor)}<br>
${esc(msg.mail.footerNoTracking(config.serviceName))}`;
      return { html: mailPage(pageOptions(config, locale, style, preheaderOf(blocks)), body, foot), attachments: images.attachments };
    }),
    headers: {
      'List-Unsubscribe': `<${stop}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      'List-Id': `<alerts.${new URL(config.baseUrl).hostname}>`,
    },
  };
}

/** One confirmation for several feeds (src/many.ts). */
export function renderManyConfirmationMail(
  config: Config, locale: Locale, feeds: FeedRow[], failed: string[], to: string, confirmUrl: string, schedule: string, style: MailStyle = 'classic',
): OutgoingMail {
  const msg = messages(locale);
  const m = msg.join;
  const line = (s: string) => `  ${truncate(headerText(s), 150)}`;
  const text = m.confirmBody({
    feeds: feeds.map((f) => line(`${f.title} (${hostOf(f.url)})`)).join('\n'),
    failed: failed.map((u) => line(u)).join('\n'),
    cadence: schedule, link: confirmUrl, days: config.pendingTtlDays, service: config.serviceName, baseUrl: config.baseUrl, contact: config.contactEmail,
  });
  return {
    to,
    fromName: config.serviceName,
    ...asLetter(config, locale, style, m.confirmSubject(feeds.length), text, { url: confirmUrl, label: msg.confirmButton }),
    headers: { 'Auto-Submitted': 'auto-generated' },
  };
}

/** The feed no longer answers: what happens next, and how to stop now. */
export function renderDeadFeedMail(config: Config, locale: Locale, feed: FeedRow, to: string, subscriptionId: number, endsAt: number, style: MailStyle = 'classic'): OutgoingMail {
  const msg = messages(locale);
  const m = msg.mail;
  const since = formatDate(locale, config.timeZone, feed.last_success_at ?? feed.created_at);
  const until = formatDate(locale, config.timeZone, endsAt);
  const f = footer(config, locale, feed, subscriptionId);
  const body = m.deadBody({ feed: feed.title, url: feed.url, since, until });
  const subject = m.deadSubject(truncate(headerText(feed.title), 100));
  return {
    to,
    fromName: fromName(config, locale, feed),
    subject,
    text: [...body.flatMap((p) => [p, '']), f.text].join('\n'),
    ...dressed(style, () => ({ html: mailPage(pageOptions(config, locale, style), `${title(subject, style)}\n${body.map((p) => paragraphs(p, ';margin-top:14px')).join('\n')}`, f.html) })),
    headers: listHeaders(config, feed, subscriptionId),
  };
}

/** The operator blocked the feed: the subscription has ended. */
export function renderFeedRemovedMail(config: Config, locale: Locale, feed: FeedRow, to: string, style: MailStyle = 'classic'): OutgoingMail {
  const m = messages(locale).mail;
  return {
    to,
    fromName: config.serviceName,
    ...asLetter(config, locale, style, m.removedSubject(truncate(headerText(feed.title || hostOf(feed.url)), 100)),
      m.removedBody({ feed: feed.title, url: feed.url, service: config.serviceName, contact: config.contactEmail })),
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
  look: DigestLook = {},
): OutgoingMail {
  const msg = messages(locale);
  const quoted = welcome ? `\n\n${msg.mail.welcomeFrom(welcome.name)}\n\n${welcome.text.trim().split('\n').map((l) => `  ${l}`.trimEnd()).join('\n')}` : '';
  const { style = 'classic', branding = null } = look;
  const subject = msg.mail.confirmSubject(hostOf(feed.url));
  const text = msg.mail.confirmBody({
    feed: feed.title, url: feed.url, welcome: quoted, cadence: schedule, link: confirmUrl, days: config.pendingTtlDays,
    service: config.serviceName, baseUrl: config.baseUrl, contact: config.contactEmail,
  });
  return {
    to,
    fromName: config.serviceName,
    subject,
    text,
    ...dressed(style, () => {
      const images = new Images();
      const header = branding ? sectionHeader(branding.name, style, config.mailColor, branding, images).replace(/margin:\d+px 0 0/, 'margin:0') : '';
      // The button keeps the service's colour: this email asks for a decision, in the service's name.
      const html = letter(pageOptions(config, locale, style), subject, text, { url: confirmUrl, label: msg.confirmButton }, config.baseUrl, header);
      return { html, attachments: images.attachments };
    }),
    headers: { 'Auto-Submitted': 'auto-generated' },
  };
}

export function renderAlreadySubscribedMail(config: Config, locale: Locale, feed: FeedRow, to: string, style: MailStyle = 'classic'): OutgoingMail {
  const m = messages(locale).mail;
  return {
    to,
    fromName: config.serviceName,
    ...asLetter(config, locale, style, m.alreadySubject(hostOf(feed.url)),
      m.alreadyBody({ feed: feed.title, manage: `${config.baseUrl}/account?lang=${locale}`, service: config.serviceName, baseUrl: config.baseUrl })),
    headers: { 'Auto-Submitted': 'auto-generated' },
  };
}

export function renderPublisherLinkMail(config: Config, locale: Locale, to: string, url: string): OutgoingMail {
  const msg = messages(locale);
  return {
    to,
    fromName: config.serviceName,
    ...asLetter(config, locale, 'classic', msg.mail.publisherSubject(config.serviceName),
      msg.mail.publisherBody({ link: url, service: config.serviceName, baseUrl: config.baseUrl }), { url, label: msg.publisherTitle }),
    headers: { 'Auto-Submitted': 'auto-generated' },
  };
}

export function renderManageLinkMail(config: Config, locale: Locale, to: string, manageUrl: string, style: MailStyle = 'classic'): OutgoingMail {
  const msg = messages(locale);
  return {
    to,
    fromName: config.serviceName,
    ...asLetter(config, locale, style, msg.mail.manageSubject(config.serviceName),
      msg.mail.manageBody({ link: manageUrl, service: config.serviceName, baseUrl: config.baseUrl }), { url: manageUrl, label: msg.accountTitle }),
    headers: { 'Auto-Submitted': 'auto-generated' },
  };
}

function indent(s: string): string {
  return s.split('\n').map((l) => `  ${l}`).join('\n');
}

function hostOf(url: string): string {
  try { return new URL(url).hostname; } catch { return url; }
}
