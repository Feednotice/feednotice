// HTML pages. No JavaScript: everything works with links and forms.
// Every text comes from the message catalogs (src/i18n).

import type { Config } from '../config.ts';
import type { ParsedEntry, ParsedFeed } from '../feed/parse.ts';
import { truncate } from '../feed/text.ts';
import { formatDate, INTL_TAGS, LOCALES, messages, type Locale, type Messages } from '../i18n/index.ts';
import { MAIL_FONTS, MAIL_LOGO_MAX_BYTES, MAIL_STYLES, type MailFont, type MailStyle } from '../mail/design.ts';
import type { Cadence } from '../model.ts';
import { CADENCES } from '../model.ts';
import type { DiscoveredFeed } from '../feed/discover.ts';
import type { Section } from '../i18n/en.ts';
import {
  COUNT_FLOOR, LOGO_MAX_BYTES, NAME_MAX, TAGLINE_MAX, TERMS_DATE, verificationDnsName, verificationFileUrl, verificationRecord, WELCOME_MAX,
  type DomainRow, type FeedStats, type Plan, type PublisherRow, type WeekRow,
} from '../publishers.ts';
import { MAX_SUBSCRIPTIONS_PER_ADDRESS, type SubscriptionListItem } from '../subscriptions.ts';
import { ALERTS_PER_DAY } from '../alerts.ts';
import type { ImportResult } from '../many.ts';
import { FOCUS_MAX } from '../ai/ai.ts';
import { QUESTION_MAX, type Answer } from '../ai/questions.ts';
import type { ReaderPlan } from '../schedule.ts';
import { QUERY_MAX, SEARCH_LIMIT, type Found } from '../search.ts';
import type { WebhookRow } from '../webhooks.ts';
import { WORDS_MAX } from '../watch.ts';
import type { Brand } from './brand.ts';
import { navPages, newsItems, pageIn, type SitePage } from './pages.ts';

const API_DOCS = 'https://github.com/Feednotice/feednotice/blob/main/docs/api.md';

/** What every page needs: configuration, language, and the address to switch language on. */
export interface Page {
  config: Config;
  brand: Brand;
  locale: Locale;
  m: Messages;
  /** Path (with query) the language links point to; '/' for pages reached by POST. */
  here: string;
}

export function page(config: Config, brand: Brand, locale: Locale, here = '/'): Page {
  return { config, brand, locale, m: messages(locale), here };
}

export function esc(s: string | null | undefined): string {
  return (s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}

/** Adds (or replaces) lang= on a local URL. */
function withLang(url: string, locale: Locale): string {
  // Always a path on this site: leading slashes collapsed, so "//host" cannot point elsewhere.
  const u = new URL(url.replace(/^[/\\]+/, '/'), 'http://x');
  u.searchParams.set('lang', locale);
  return `${u.pathname}${u.search}`;
}

function langInput(p: Page): string {
  return `<input type="hidden" name="lang" value="${p.locale}">`;
}

/** Head links to the operator's icons, only those provided. */
function brandLinks(brand: Brand): string {
  const has = (path: string) => brand.files.has(path);
  return [
    has('/favicon.ico') ? '<link rel="icon" href="/favicon.ico" sizes="any">' : '',
    has('/favicon.svg') ? '<link rel="icon" href="/favicon.svg" type="image/svg+xml">' : '',
    has('/apple-touch-icon.png') ? '<link rel="apple-touch-icon" href="/apple-touch-icon.png">' : '',
  ].filter(Boolean).map((l) => `${l}\n`).join('');
}

/** The operator's mark before the service name, with its dark variant if provided. */
function brandMark(brand: Brand): string {
  if (!brand.files.has('/brand/mark.svg')) return '';
  const img = '<img class="mark" src="/brand/mark.svg" alt="">';
  if (!brand.files.has('/brand/mark-dark.svg')) return img;
  return `<picture><source media="(prefers-color-scheme: dark)" srcset="/brand/mark-dark.svg">${img}</picture>`;
}

/** Absolute URL of this page in a language: canonical and alternate links for search engines. */
function absoluteIn(p: Page, locale: Locale): string {
  return `${p.config.baseUrl}${withLang(p.here, locale)}`;
}

export function layout(p: Page, title: string, body: string, opts: { description?: string } = {}): string {
  const { config, m, locale } = p;
  const switcher = LOCALES.filter((l) => l !== locale)
    .map((l) => `<a href="${esc(withLang(p.here, l))}" hreflang="${l}" lang="${l}">${esc(messages(l).langName)}</a>`).join(' · ');
  const link = (path: string, label: string) => `<a href="${esc(withLang(path, locale))}">${esc(label)}</a>`;
  const pages = p.brand.pages;
  const news = pages ? newsItems(pages, locale, config.defaultLocale) : [];
  const extra = pages ? navPages(pages, locale, config.defaultLocale) : [];
  const own = [...extra.map((pg) => link(pg.path, pg.title)), ...(news.length ? [link('/news', m.newsTitle)] : [])];
  return `<!doctype html>
<html lang="${locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>${esc(title)} — ${esc(config.serviceName)}</title>
${opts.description ? `<meta name="description" content="${esc(opts.description)}">\n` : ''}<link rel="canonical" href="${esc(absoluteIn(p, locale))}">
${LOCALES.map((l) => `<link rel="alternate" hreflang="${l}" href="${esc(absoluteIn(p, l))}">`).join('\n')}
${news.length ? `<link rel="alternate" type="application/atom+xml" title="${esc(m.newsTitle)} — ${esc(config.serviceName)}" href="/news.xml?lang=${locale}">\n` : ''}<link rel="stylesheet" href="/style.css">
<link rel="manifest" href="/manifest.webmanifest">
${brandLinks(p.brand)}</head>
<body>
<header><a class="brand" href="${esc(withLang('/', locale))}">${brandMark(p.brand)}${esc(config.serviceName)}</a><nav aria-label="${esc(m.languageSwitch)}">${switcher}</nav></header>
<main>
${body}
</main>
<footer>
${own.length ? `${own.join(' · ')}<br>\n` : ''}${link('/privacy', m.nav.privacy)} · ${link('/account', m.nav.account)} · ${link('/publishers', m.nav.publishers)} · ${link('/robot', m.nav.robot)}<br>
${link('/terms', m.nav.terms)} · ${link('/legal', m.nav.legal)} · <a href="${esc(config.sourceUrl)}">${esc(m.nav.source)}</a>
</footer>
</body>
</html>`;
}

/** One of the operator's pages (src/web/pages.ts). */
export function sitePage(p: Page, page: SitePage): string {
  const date = page.date !== null ? `<p class="muted">${esc(formatDate(p.locale, p.config.timeZone, page.date))}</p>\n` : '';
  return layout(p, page.title, `<article class="page">\n${date}${page.html}\n</article>`, { description: page.description });
}

/** The list of news items, with the feed to follow them. */
export function newsPage(p: Page, items: SitePage[]): string {
  const { m, locale, config } = p;
  const feed = `${config.baseUrl}/news.xml?lang=${locale}`;
  return layout(p, m.newsTitle, `
<h1>${esc(m.newsTitle)}</h1>
<ul class="entries">
${items.map((i) => `<li><span class="title"><a href="${esc(withLang(i.path, locale))}">${esc(i.title)}</a></span><br><span class="muted">${esc(formatDate(locale, config.timeZone, i.date))}</span>${i.description ? `<br>${esc(i.description)}` : ''}</li>`).join('\n')}
</ul>
<p class="muted">${esc(m.newsFollow)} <a href="${esc(withLang(`/s?feed=${encodeURIComponent(feed)}`, locale))}">${esc(m.newsByEmail)}</a> · <a href="${esc(feed)}">${esc(m.newsFeed)}</a></p>`, { description: m.newsTitle });
}

export const STYLE = `
:root { color-scheme: light dark; --bg: #fdfcf8; --text: #1d1d1b; --muted: #5b5b57; --accent: #3d5570; --border: #d9d6cc; }
@media (prefers-color-scheme: dark) { :root { --bg: #17191a; --text: #ecebe6; --muted: #a9a8a2; --accent: #9db4cc; --border: #3a3d3f; } }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--text); font: 18px/1.55 Georgia, 'Times New Roman', serif; }
header, main, footer { max-width: 40rem; margin: 0 auto; padding: 1rem; }
header { border-bottom: 1px solid var(--border); display: flex; justify-content: space-between; align-items: center; gap: 1rem; }
header nav { font-size: .9rem; }
.brand { font-weight: bold; color: var(--text); text-decoration: none; letter-spacing: .02em; display: inline-flex; align-items: center; gap: .5rem; }
.brand picture { display: contents; }
.mark { width: 1.75rem; height: 1.75rem; flex: none; }
footer { border-top: 1px solid var(--border); margin-top: 3rem; font-size: .9rem; color: var(--muted); }
a { color: var(--accent); }
h1 { font-size: 1.6rem; line-height: 1.25; }
.muted { color: var(--muted); font-size: .95rem; }
.entries { list-style: none; padding: 0; }
.entries li { border-left: 3px solid var(--border); padding: .2rem 0 .2rem .8rem; margin-bottom: 1rem; }
.entries .title { font-weight: bold; }
form { margin: 1.5rem 0; }
label { display: block; margin: .8rem 0 .3rem; font-weight: bold; }
input[type=email], input[type=url], input[type=text] { width: 100%; font: inherit; padding: .5rem; border: 1px solid var(--border); border-radius: 4px; background: transparent; color: inherit; }
fieldset { border: 1px solid var(--border); border-radius: 4px; margin: 1rem 0; }
fieldset label { display: inline; font-weight: normal; }
button { font: inherit; padding: .5rem 1.2rem; border: 0; border-radius: 4px; background: var(--accent); color: var(--bg); cursor: pointer; margin-top: 1rem; }
button.quiet { background: transparent; color: var(--accent); border: 1px solid var(--accent); padding: .2rem .7rem; margin: 0; }
input + button.quiet { margin-top: .6rem; }
.error { border-left: 4px solid #b3261e; padding: .5rem 1rem; background: rgba(179,38,30,.08); }
pre { white-space: pre-wrap; word-break: break-all; background: rgba(127,127,127,.12); padding: .8rem; border-radius: 4px; font-size: .85rem; }
table { border-collapse: collapse; width: 100%; }
td, th { text-align: left; padding: .5rem .3rem; border-bottom: 1px solid var(--border); vertical-align: top; }
td form { margin: 0; display: inline; }
select { font: inherit; }
textarea { width: 100%; min-height: 6rem; font: inherit; padding: .5rem; border: 1px solid var(--border); border-radius: 4px; background: transparent; color: inherit; }
.publisher { border-left: 3px solid var(--accent); padding: .3rem 0 .3rem .8rem; }
.publisher-logo { display: block; max-height: 64px; max-width: 240px; width: auto; height: auto; margin: .3rem 0; }
details.growth { margin: .5rem 0; }
.notice { border-left: 4px solid var(--accent); padding: .5rem 1rem; }
.check { margin-top: .8rem; }
.lead { font-size: 1.1rem; }
.steps { padding-left: 1.4rem; }
.steps li, .promises li { margin-bottom: .5rem; }
.cta { display: inline-block; padding: .5rem 1.2rem; border: 1px solid var(--accent); border-radius: 4px; text-decoration: none; }
.faq dt { font-weight: bold; margin-top: 1rem; }
.faq dd { margin: .2rem 0 0; }
.page img { max-width: 100%; height: auto; }
.page table { margin: 1rem 0; }
.page .plans { display: grid; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); gap: 1rem; margin: 1.5rem 0; }
.page .plan { border: 1px solid var(--border); border-radius: 6px; padding: .8rem 1rem; }
.page .plan h2, .page .plan h3 { margin-top: 0; }
.page .price { font-size: 1.4rem; font-weight: bold; }
.page .note { border-left: 4px solid var(--accent); padding: .5rem 1rem; }
.check label { display: inline; font-weight: normal; }
code.proof { word-break: break-all; }
`;

export function homePage(p: Page): string {
  const { m, config } = p;
  const h = m.home;
  return layout(p, m.homeTitle, `
<h1>${esc(m.homeHeading)}</h1>
<p class="lead">${esc(m.homeIntro(config.serviceName))}</p>
${feedUrlForm(p, '')}
<p class="muted"><a href="${esc(withLang('/import', p.locale))}">${esc(m.join.importTitle)}</a> · <a href="${esc(withLang('/share', p.locale))}">${esc(m.join.shareTitle)}</a></p>
<h2>${esc(h.stepsHeading)}</h2>
<ol class="steps">${h.steps.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>
<h2>${esc(h.promisesHeading)}</h2>
<ul class="promises">${h.promises.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
<h2>${esc(h.publishersHeading)}</h2>
<p>${esc(h.publishersText(config.serviceName))}</p>
<p><a class="cta" href="${esc(withLang('/publishers', p.locale))}">${esc(h.publishersCta)}</a></p>
<h2>${esc(h.faqHeading)}</h2>
<dl class="faq">${h.faq.map((f) => `<dt>${esc(f.q)}</dt><dd>${esc(f.a)}</dd>`).join('')}</dl>`, { description: m.homeIntro(config.serviceName) });
}

export function feedUrlForm(p: Page, value: string, error?: string): string {
  return `<form action="/s" method="get">
${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}
${langInput(p)}
<label for="feed">${esc(p.m.feedUrlLabel)}</label>
<input id="feed" name="feed" type="url" inputmode="url" required placeholder="https://example.org/feed.xml" value="${esc(value)}">
<button type="submit">${esc(p.m.feedUrlButton)}</button>
</form>`;
}

export function latestEntries(feed: ParsedFeed, n: number): ParsedEntry[] {
  const entries = [...feed.entries];
  if (entries.every((e) => e.published)) entries.sort((a, b) => (b.published as Date).getTime() - (a.published as Date).getTime());
  return entries.slice(0, n);
}

export interface PublisherBranding {
  name: string;
  welcome_text: string;
  domain: string;
  /** Path of the logo on this service (paid plans), if any. */
  logo?: string | null;
}

export function subscribePage(
  p: Page, feedUrl: string, feed: ParsedFeed,
  opts: { email?: string; error?: string; publisher?: PublisherBranding | null } = {},
): string {
  const { m, config, locale } = p;
  const entries = latestEntries(feed, 3);
  const pub = opts.publisher;
  return layout(p, m.subscribeTitle(feed.title), `
<h1>${esc(feed.title)}</h1>
${pub ? `<div class="publisher">${pub.logo ? `<img class="publisher-logo" src="${esc(pub.logo)}" alt="${esc(m.logoAlt(pub.name || pub.domain))}">` : ''}<p><strong>${esc(m.publishedBy(pub.name || pub.domain))}</strong> <span class="muted">(${esc(m.verifiedDomain(pub.domain))})</span></p>
${pub.welcome_text ? pub.welcome_text.split(/\n{2,}/).map((t) => `<p>${esc(t).replace(/\n/g, '<br>')}</p>`).join('\n') : ''}</div>` : ''}
${feed.description ? `<p>${esc(truncate(feed.description, 400))}</p>` : ''}
<p class="muted">${esc(m.label(m.feedLabel))} <a href="${esc(feedUrl)}">${esc(feedUrl)}</a>${feed.siteUrl ? ` · ${esc(m.label(m.siteLabel))} <a href="${esc(feed.siteUrl)}">${esc(hostOf(feed.siteUrl))}</a>` : ''}</p>

<h2>${esc(m.latestHeading)}</h2>
${entries.length === 0 ? `<p>${esc(m.noEntries)}</p>` : `<ul class="entries">
${entries.map((e) => `<li><span class="title">${e.link ? `<a href="${esc(e.link)}">${esc(e.title || m.untitled)}</a>` : esc(e.title || m.untitled)}</span>
${e.published ? `<br><span class="muted">${esc(formatDate(locale, config.timeZone, e.published))}</span>` : ''}
${e.summary ? `<br>${esc(truncate(e.summary, 240))}` : ''}</li>`).join('\n')}
</ul>`}

<h2>${esc(m.receiveHeading)}</h2>
<form action="/s" method="post">
${opts.error ? `<p class="error" role="alert">${esc(opts.error)}</p>` : ''}
<input type="hidden" name="feed" value="${esc(feedUrl)}">
${langInput(p)}
<label for="email">${esc(m.emailLabel)}</label>
<input id="email" name="email" type="email" autocomplete="email" required value="${esc(opts.email)}">
<p class="muted">${esc(m.digestPromise(config.trialDays, config.freeCadence === 'daily' ? null : m.cadence[config.freeCadence]))}</p>
<button type="submit">${esc(m.subscribeButton)}</button>
</form>
${subscribeNotice(p)}`);
}

export interface ManyItem { url: string; title: string; latest: string | null; readable: boolean }

/** A link naming several feeds: tick, give one address, confirm once (src/many.ts). */
export function manyPage(p: Page, items: ManyItem[], opts: { error?: string; publisher?: PublisherBranding | null } = {}): string {
  const { m, config, locale } = p;
  const ok = items.filter((i) => i.readable);
  if (ok.length === 0) return messagePage(p, m.feedErrorTitle, m.join.manyNone);
  const pub = opts.publisher;
  return layout(p, m.join.manyTitle, `
<h1>${esc(m.join.manyHeading(ok.length))}</h1>
${pub ? `<div class="publisher">${pub.logo ? `<img class="publisher-logo" src="${esc(pub.logo)}" alt="${esc(m.logoAlt(pub.name || pub.domain))}">` : ''}<p><strong>${esc(m.publishedBy(pub.name || pub.domain))}</strong> <span class="muted">(${esc(m.verifiedDomain(pub.domain))})</span></p></div>` : ''}
<p>${esc(m.join.manyIntro)}</p>
<form action="/s" method="post">
${opts.error ? `<p class="error" role="alert">${esc(opts.error)}</p>` : ''}
<input type="hidden" name="many" value="1">${langInput(p)}
<fieldset><legend>${esc(m.join.manyLegend)}</legend>
${items.map((i, n) => (i.readable
    ? `<div class="check"><input id="feed-${n}" name="feed" type="checkbox" value="${esc(i.url)}" checked> <label for="feed-${n}">${esc(i.title)}</label> <span class="muted">${esc(hostOf(i.url))}${i.latest ? `<br>${esc(truncate(i.latest, 120))}` : ''}</span></div>`
    : `<div class="check muted">${esc(i.url)}: ${esc(m.join.manyUnavailable)}</div>`)).join('\n')}
</fieldset>
<label for="email">${esc(m.emailLabel)}</label>
<input id="email" name="email" type="email" autocomplete="email" required>
<p class="muted">${esc(m.digestPromise(config.trialDays, config.freeCadence === 'daily' ? null : m.cadence[config.freeCadence]))}</p>
<button type="submit">${esc(m.subscribeButton)}</button>
</form>
${subscribeNotice(p)}`);
}

export function confirmManyPage(p: Page, action: string, feeds: string[], schedule: string): string {
  const { m } = p;
  return layout(p, m.confirmTitle, `
<h1>${esc(m.confirmHeading)}</h1>
<p>${esc(m.join.confirmManyText(feeds.length, schedule))}</p>
<ul>${feeds.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
<form action="${esc(action)}" method="post">${langInput(p)}<button type="submit">${esc(m.confirmButton)}</button></form>
<p class="muted">${esc(m.confirmNote)}</p>`);
}

export function confirmedManyPage(p: Page, n: number): string {
  const { m } = p;
  return layout(p, m.confirmedTitle, `
<h1>${esc(m.confirmedHeading)}</h1>
<p>${esc(m.join.confirmedManyText(n))}</p>
<p class="muted">${esc(m.confirmedManage)} <a href="${esc(withLang('/account', p.locale))}">${esc(m.nav.account)}</a>.</p>`);
}

/** OPML import, for a visitor: the file and an address. */
export function importPage(p: Page, error?: string): string {
  const { m } = p;
  return layout(p, m.join.importTitle, `
<h1>${esc(m.join.importTitle)}</h1>
<p>${esc(m.join.importIntro)}</p>
<form action="/import" method="post" enctype="multipart/form-data">
${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}
${langInput(p)}
<label for="opml">${esc(m.join.importFile)}</label>
<input id="opml" name="opml" type="file" accept=".opml,.xml,text/xml,application/xml,text/x-opml" required>
<label for="email">${esc(m.emailLabel)}</label>
<input id="email" name="email" type="email" autocomplete="email" required>
<button type="submit">${esc(m.join.importButton)}</button>
</form>
${subscribeNotice(p)}`);
}

/** What an import from the account page did. */
export function importedPage(p: Page, back: string, r: ImportResult): string {
  const { m, locale } = p;
  return layout(p, m.join.importTitle, `
<h1>${esc(m.join.importTitle)}</h1>
<p class="notice" role="status">${esc(m.join.importDone(r))}</p>
${r.over ? `<p>${esc(m.join.importOver(r.over, MAX_SUBSCRIPTIONS_PER_ADDRESS))}</p>` : ''}
${r.failed.length ? `<p>${esc(m.join.importFailed)}</p>\n<ul>${r.failed.map((u) => `<li>${esc(u)}</li>`).join('')}</ul>` : ''}
<p><a href="${esc(withLang(back, locale))}">${esc(m.accountTitle)}</a></p>`);
}

/** Focuses, the reader's agreement, and questions (src/ai/). */
function aiSection(p: Page, account: string, ai: AccountAi): string {
  const { m, config } = p;
  const n = config.ai.maxFocuses;
  return `<h2>${esc(m.ai.heading)}</h2>
<p>${esc(m.ai.intro(n))}</p>
<form action="${esc(account)}" method="post">
<input type="hidden" name="action" value="focuses">${langInput(p)}
${Array.from({ length: n }, (_, i) => `<label for="focus-${i}">${esc(m.ai.focusLabel(i + 1))}</label>
<input id="focus-${i}" name="focus" type="text" maxlength="${FOCUS_MAX}" value="${esc(ai.focuses[i])}"${i === 0 ? ` placeholder="${esc(m.ai.focusExample)}"` : ''}>`).join('\n')}
<div class="check"><input id="ai-agree" name="agree" type="checkbox" value="1"${ai.agreed ? ' checked' : ''}> <label for="ai-agree">${esc(m.ai.consent)}</label></div>
${ai.agreed ? `<p class="muted">${esc(m.ai.withdraw)}</p>` : ''}
<button type="submit">${esc(m.ai.save)}</button>
</form>
${ai.agreed && ai.questionsLeft !== null ? questionForm(p, account, ai.questionsLeft, '') : ''}`;
}

function questionForm(p: Page, account: string, left: number, question: string): string {
  const { m, config } = p;
  return `<h2>${esc(m.ai.questionHeading)}</h2>
${left > 0 ? `<form action="${esc(`${account}/ask`)}" method="post">
${langInput(p)}
<label for="question">${esc(m.ai.questionLabel(config.ai.historyDays))}</label>
<input id="question" name="question" type="text" maxlength="${QUESTION_MAX}" required value="${esc(question)}">
<button type="submit">${esc(m.ai.questionButton)}</button>
</form>
<p class="muted">${esc(m.ai.questionLeft(left))} ${esc(m.ai.questionNote)}</p>` : `<p>${esc(m.ai.answerQuota)}</p>`}`;
}

export function answerPage(p: Page, account: string, question: string, a: Answer, left: number): string {
  const { m, config, locale } = p;
  const mark = (i: number) => `<sup><a href="#source-${i + 1}">${i + 1}</a></sup>`;
  const body = a.kind === 'answer'
    ? `<p>${a.parts.map((x) => `${esc(x.text).replace(/\n{2,}/g, '</p><p>').replace(/\n/g, '<br>')}${x.sources.map(mark).join(' ')}`).join('')}</p>
<p class="muted">${esc(m.ai.answerNote)}</p>
<h2>${esc(m.ai.answerSources)}</h2>
<ol class="entries">${a.sources.map((s, i) => `<li id="source-${i + 1}"><span class="title">${i + 1}. <a href="${esc(s.link)}">${esc(s.title || m.untitled)}</a></span><br><span class="muted">${esc(s.feed)} · ${esc(formatDate(locale, config.timeZone, s.date))}</span></li>`).join('')}</ol>`
    : `<p class="notice" role="status">${esc({ nothing: m.ai.answerNothing, quota: m.ai.answerQuota, failed: m.ai.answerFailed }[a.kind])}</p>`;
  return layout(p, m.ai.questionHeading, `
<p><a href="${esc(withLang(account, locale))}">${esc(m.accountTitle)}</a></p>
<h1>${esc(question || m.ai.questionHeading)}</h1>
${body}
${questionForm(p, account, left, a.kind === 'answer' ? '' : question)}`);
}

export function reportBriefingPage(p: Page, action: string, done: boolean): string {
  const { m } = p;
  return layout(p, m.ai.briefingReport, `<h1>${esc(m.ai.briefingReport)}</h1>
<p>${esc(done ? m.ai.reported : m.ai.reportText)}</p>
${done ? '' : `<form action="${esc(action)}" method="post">${langInput(p)}<button type="submit">${esc(m.ai.briefingReport)}</button></form>`}`);
}

function searchForm(p: Page, account: string, q: string): string {
  const { m } = p;
  return `<h2>${esc(m.search.heading)}</h2>
<form action="${esc(`${account}/search`)}" method="get">
${langInput(p)}
<label for="q">${esc(m.search.label)}</label>
<input id="q" name="q" type="text" maxlength="${QUERY_MAX}" required value="${esc(q)}">
<button class="quiet" type="submit">${esc(m.search.button)}</button>
</form>`;
}

/** Past entries of the reader's feeds with the words they typed. */
export function searchPage(p: Page, account: string, q: string, found: Found[]): string {
  const { m, config, locale } = p;
  const shown = found.slice(0, SEARCH_LIMIT);
  return layout(p, m.search.heading, `
<p><a href="${esc(withLang(account, locale))}">${esc(m.accountTitle)}</a></p>
${searchForm(p, account, q)}
${q === '' ? '' : shown.length === 0 ? `<p>${esc(m.search.none)}</p>` : `<ul class="entries">
${shown.map((e) => `<li><span class="title"><a href="${esc(e.link ?? e.site_url ?? e.feed_url)}">${esc(e.title || m.untitled)}</a></span><br><span class="muted">${esc(e.feed_title)} · ${esc(formatDate(locale, config.timeZone, e.published_at ?? e.first_seen_at))}</span>${e.summary ? `<br>${esc(truncate(e.summary, 240))}` : ''}</li>`).join('\n')}
</ul>${found.length > SEARCH_LIMIT ? `\n<p class="muted">${esc(m.search.more(SEARCH_LIMIT))}</p>` : ''}`}`);
}

/** A new API key, shown this once. */
export function apiKeyPage(p: Page, back: string, key: string): string {
  const { m, locale } = p;
  return layout(p, m.api.heading, `<h1>${esc(m.api.keyNew)}</h1>
<p>${esc(m.api.keyOnce)}</p>
<pre>${esc(key)}</pre>
<p><a href="${esc(withLang(back, locale))}">${esc(m.publisherTitle)}</a></p>`);
}

/** Key and webhook settings (business plan). */
function apiSection(p: Page, action: string, publisher: PublisherRow, events: WebhookRow[]): string {
  const { m, config, locale } = p;
  const a = m.api;
  const form = (name: string, label: string, body = '') => `<form action="${esc(action)}" method="post"><input type="hidden" name="action" value="${name}">${langInput(p)}${body}<button class="quiet" type="submit">${esc(label)}</button></form>`;
  const state = (e: WebhookRow) => (e.delivered_at !== null ? a.delivered : e.next_at !== null ? a.waiting(e.last_error ?? '') : a.failed(e.last_error ?? ''));
  return `
<h2>${esc(a.heading)}</h2>
<p>${esc(a.intro)} <a href="${esc(API_DOCS)}">${esc(a.docs)}</a></p>
<p>${esc(publisher.api_key_hint ? a.keyCurrent(publisher.api_key_hint) : a.keyNone)}</p>
${form('api-key', publisher.api_key_hint ? a.keyReplace : a.keyCreate)}
${publisher.api_key_hint ? form('api-revoke', a.keyRevoke) : ''}
${form('webhook', m.publisherSave, `
<label for="webhook-url">${esc(a.webhookLabel)}</label>
<input id="webhook-url" name="url" type="url" maxlength="500" placeholder="https://" value="${esc(publisher.webhook_url)}">
`)}
${publisher.webhook_url ? `<p class="muted">${esc(a.secret)} <code class="proof">${esc(publisher.webhook_secret)}</code></p>
${form('webhook-test', a.test)}
${events.length ? `<ul>${events.map((e) => `<li><code>${esc(e.type)}</code> · ${esc(formatDate(locale, config.timeZone, e.created_at))} · ${esc(state(e))}</li>`).join('')}</ul>` : ''}` : ''}`;
}

/** Following the page one is on: a bookmark on a computer, the Share menu on Android. */
export function sharePage(p: Page, notice?: string): string {
  const { m, config } = p;
  const j = m.join;
  const name = config.serviceName;
  // Dragged, not clicked: this site's security policy runs no script, this one included.
  const bookmark = `javascript:location.href='${config.baseUrl}/s?feed='+encodeURIComponent(location.href)`;
  return layout(p, j.shareTitle, `
<h1>${esc(j.shareTitle)}</h1>
${notice ? `<p class="error" role="alert">${esc(notice)}</p>` : ''}
<p>${esc(j.shareIntro(name))}</p>
<h2>${esc(j.shareBookmarkHeading)}</h2>
<p>${esc(j.shareBookmarkText)}</p>
<p><a class="cta" href="${esc(bookmark)}">${esc(j.shareBookmarkLabel(name))}</a></p>
<h2>${esc(j.sharePhoneHeading)}</h2>
<ol class="steps">${j.sharePhoneSteps(name).map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
<p class="muted">${esc(j.shareNote)}</p>
${feedUrlForm(p, '')}`);
}

export function stopAlertsPage(p: Page, action: string, done: boolean): string {
  const { m } = p;
  return layout(p, m.join.alertStop, `<h1>${esc(m.join.alertStop)}</h1>
<p>${esc(done ? m.join.alertStopped : m.join.alertStopText)}</p>
${done ? '' : `<form action="${esc(action)}" method="post">${langInput(p)}<button type="submit">${esc(m.join.alertStop)}</button></form>`}`);
}

/** What happens to the address, under every form that asks for one. */
function subscribeNotice(p: Page): string {
  const { m, config, locale } = p;
  return `<p class="muted">${esc(m.subscribeNotice(config.pendingTtlDays))} <a href="${esc(withLang('/privacy', locale))}">${esc(m.privacyLink)}</a>.
${esc(m.subscribeTerms)} <a href="${esc(withLang('/terms', locale))}">${esc(m.termsLink)}</a>.</p>`;
}

export function chooseFeedPage(p: Page, candidates: DiscoveredFeed[]): string {
  const { m, locale } = p;
  return layout(p, m.chooseTitle, `
<h1>${esc(m.chooseHeading)}</h1>
<p>${esc(m.chooseText)}</p>
<ul class="entries">
${candidates.map((c) => `<li><span class="title"><a href="${esc(withLang(`/s?feed=${encodeURIComponent(c.url)}`, locale))}">${esc(c.title || m.chooseUntitled)}</a></span><br><span class="muted">${esc(c.url)}</span></li>`).join('\n')}
</ul>`);
}

export function feedErrorPage(p: Page, feedUrl: string, message: string): string {
  const { m, config } = p;
  return layout(p, m.feedErrorTitle, `
<h1>${esc(m.feedErrorHeading)}</h1>
<p class="error" role="alert">${esc(message)}</p>
<p>${esc(m.feedErrorHelp(config.serviceName))}</p>
${feedUrlForm(p, feedUrl)}`);
}

export function checkMailboxPage(p: Page): string {
  const { m } = p;
  return layout(p, m.checkMailboxTitle, `
<h1>${esc(m.checkMailboxHeading)}</h1>
<p>${esc(m.checkMailboxText)}</p>
<p class="muted">${esc(m.checkMailboxNote)}</p>`);
}

export function confirmPage(p: Page, action: string, feedTitle: string, schedule: string): string {
  const { m } = p;
  return layout(p, m.confirmTitle, `
<h1>${esc(m.confirmHeading)}</h1>
<p>${esc(m.confirmText(feedTitle, schedule))}</p>
<form action="${esc(action)}" method="post">${langInput(p)}<button type="submit">${esc(m.confirmButton)}</button></form>
<p class="muted">${esc(m.confirmNote)}</p>`);
}

export function confirmedPage(p: Page, feedTitle: string, unsubscribeUrl: string): string {
  const { m } = p;
  return layout(p, m.confirmedTitle, `
<h1>${esc(m.confirmedHeading)}</h1>
<p>${esc(m.confirmedText(feedTitle))}</p>
<p class="muted">${esc(m.confirmedManage)} <a href="${esc(withLang('/account', p.locale))}">${esc(m.nav.account)}</a>
· <a href="${esc(unsubscribeUrl)}">${esc(m.confirmedUnsubscribe)}</a>.</p>`);
}

export function unsubscribePage(p: Page, action: string, feedTitle: string): string {
  const { m } = p;
  return layout(p, m.unsubscribeTitle, `
<h1>${esc(m.unsubscribeHeading)}</h1>
<p>${esc(m.unsubscribeText(feedTitle))}</p>
<form action="${esc(action)}" method="post">${langInput(p)}<button type="submit">${esc(m.unsubscribeButton)}</button></form>`);
}

export function stopDigestPage(p: Page, action: string, feeds: string[]): string {
  const { m } = p;
  return layout(p, m.stopDigestTitle, `
<h1>${esc(m.stopDigestTitle)}</h1>
<p>${esc(m.stopDigestText(feeds.length))}</p>
<ul>${feeds.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
<form action="${esc(action)}" method="post">${langInput(p)}<button type="submit">${esc(m.stopDigestButton)}</button></form>
<p class="muted">${esc(m.stopDigestOther)} <a href="${esc(withLang('/account', p.locale))}">${esc(m.nav.account)}</a>.</p>`);
}

export function stoppedDigestPage(p: Page): string {
  const { m } = p;
  return layout(p, m.unsubscribedTitle, `
<h1>${esc(m.unsubscribedHeading)}</h1>
<p>${esc(m.stoppedDigestText)}</p>
<p class="muted">${esc(m.unsubscribedNote)}</p>`);
}

export function unsubscribedPage(p: Page): string {
  const { m } = p;
  return layout(p, m.unsubscribedTitle, `
<h1>${esc(m.unsubscribedHeading)}</h1>
<p>${esc(m.unsubscribedText)}</p>
<p class="muted">${esc(m.unsubscribedNote)}</p>`);
}

export function messagePage(p: Page, title: string, message: string): string {
  return layout(p, title, `<h1>${esc(title)}</h1><p>${esc(message)}</p>`);
}

export function accountRequestPage(p: Page, error?: string): string {
  const { m } = p;
  return layout(p, m.accountTitle, `
<h1>${esc(m.accountTitle)}</h1>
<p>${esc(m.accountRequestText)}</p>
<form action="/account" method="post">
${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}
${langInput(p)}
<label for="email">${esc(m.emailLabel)}</label>
<input id="email" name="email" type="email" autocomplete="email" required>
<button type="submit">${esc(m.accountRequestButton)}</button>
</form>`);
}

export function accountLinkSentPage(p: Page): string {
  return layout(p, p.m.accountSentTitle, `
<h1>${esc(p.m.checkMailboxHeading)}</h1>
<p>${esc(p.m.accountSentText)}</p>`);
}

/** The reader's digest settings, as the account page shows them. */
export interface AccountDigest {
  cadence: Cadence;
  hour: number;
  weekday: number;
  /** What they get, in words (src/schedule.ts). */
  description: string;
  /** They asked for daily digests, which their plan does not give. */
  needsPlan: boolean;
  upgradeUrl: string;
}

/** The reader's paid plan and digest, as the account page needs them. */
export interface AccountExtras {
  now: number;
  watch: boolean;
  planUntil: number | null;
  result: string | null;
  digest?: AccountDigest;
  mailStyle?: MailStyle;
  /** Watch plan: the words that send an alert. */
  alertWords?: string;
  /** May search past entries (src/search.ts). */
  search?: boolean;
  /** The plan in force. */
  plan?: ReaderPlan;
  /** AI briefings and questions, when the service offers them and the plan includes them. */
  ai?: AccountAi | null;
}

export interface AccountAi {
  focuses: string[];
  agreed: boolean;
  /** Questions left this month; null when the plan has none. */
  questionsLeft: number | null;
}

export function accountPage(
  p: Page, action: string, email: string, subs: SubscriptionListItem[],
  extras: AccountExtras = { now: Date.now(), watch: false, planUntil: null, result: null },
): string {
  const { m, config, locale } = p;
  const hidden = (name: string, value: string | number) => `<input type="hidden" name="${name}" value="${esc(String(value))}">`;
  const { now } = extras;
  const pauseState = (s: SubscriptionListItem): string | null => {
    if (s.paused_from === null || (s.paused_until !== null && s.paused_until <= now)) return null;
    return s.paused_until === null ? m.accountPausedOpen : m.accountPausedUntil(formatDate(locale, config.timeZone, s.paused_until));
  };
  const tags = (s: SubscriptionListItem): string => {
    if (!extras.watch) return '';
    const t = [pauseState(s), s.include_words || s.exclude_words ? m.accountFiltered : null].filter(Boolean) as string[];
    return t.length ? `<br><span class="muted">${esc(t.join(' · '))}</span>` : '';
  };
  const notice = extras.result && Object.hasOwn(m.accountResult, extras.result) ? `<p class="notice" role="status">${esc(m.accountResult[extras.result])}</p>` : '';
  return layout(p, m.accountTitle, `
<h1>${esc(m.accountTitle)}</h1>
<p class="muted">${esc(m.accountAddress(email))}${extras.watch ? ` · ${esc(m.accountPlan(extras.plan && Object.hasOwn(m.ai.planNames, extras.plan) ? m.ai.planNames[extras.plan] : m.watchPlanName))}${extras.planUntil ? ` ${esc(m.publisherPlanUntil(formatDate(locale, config.timeZone, extras.planUntil)))}` : ''}` : ''}</p>
${notice}
${extras.digest && subs.length ? digestForm(p, action, extras.digest) : ''}
${extras.mailStyle && subs.length ? styleForm(p, action, extras.mailStyle) : ''}
${subs.length === 0 ? `<p>${esc(m.accountNone)}</p>` : `<table>
<thead><tr><th>${esc(m.accountColFeed)}</th><th></th></tr></thead>
<tbody>
${subs.map((s) => `<tr>
<td><a href="${esc(s.site_url ?? s.feed_url)}">${esc(s.feed_title)}</a>${s.status === 'pending' ? `<br><span class="muted">${esc(m.accountPending)}</span>` : tags(s)}</td>
<td><form action="${esc(action)}" method="post">
${hidden('action', 'stop')}${hidden('subscription', s.id)}${langInput(p)}
<button class="quiet" type="submit">${esc(m.accountStop)}</button></form></td>
</tr>`).join('\n')}
</tbody></table>`}
${extras.ai ? aiSection(p, action, extras.ai) : ''}
${extras.search && subs.some((s) => s.status === 'active') ? searchForm(p, action, '') : ''}
${extras.watch ? `<h2>${esc(m.join.alertsHeading)}</h2>
<form action="${esc(action)}" method="post">
${hidden('action', 'alerts')}${langInput(p)}
<p>${esc(m.join.alertsIntro(ALERTS_PER_DAY))}</p>
<label for="alerts">${esc(m.join.alertsLabel)}</label>
<input id="alerts" name="words" type="text" maxlength="${WORDS_MAX}" value="${esc(extras.alertWords)}">
<button class="quiet" type="submit">${esc(m.join.alertsSave)}</button>
</form>` : ''}
${subs.some((s) => s.status === 'active') ? watchSection(p, action, subs.filter((s) => s.status === 'active'), extras.watch, pauseState) : ''}
<h2>${esc(m.join.moveHeading)}</h2>
<p>${subs.length ? `<a href="${esc(`${action}/feeds.opml`)}">${esc(m.join.exportLink)}</a>. ` : ''}${esc(m.join.moveText)}</p>
<form action="${esc(`${action}/import`)}" method="post" enctype="multipart/form-data">
${langInput(p)}
<label for="opml">${esc(m.join.importFile)}</label>
<input id="opml" name="opml" type="file" accept=".opml,.xml,text/xml,application/xml,text/x-opml" required>
<button class="quiet" type="submit">${esc(m.join.importButton)}</button>
</form>
<h2>${esc(m.accountDeleteHeading)}</h2>
<form action="${esc(action)}" method="post">
${hidden('action', 'delete-all')}${langInput(p)}
<p>${esc(m.accountDeleteText)}</p>
<button type="submit">${esc(m.accountDeleteButton)}</button>
</form>`);
}

/** Keyword filters and pauses, per subscription (watch plan); without it, one line about it. */
function watchSection(p: Page, action: string, subs: SubscriptionListItem[], watch: boolean, pauseState: (s: SubscriptionListItem) => string | null): string {
  const { m, config, locale } = p;
  if (!watch) {
    const pricing = p.brand.pages?.byPath.get('/pricing');
    return `<p class="muted">${esc(m.accountWatchHint(m.watchPlanName))}${pricing ? ` <a href="${esc(withLang('/pricing', locale))}">${esc(pageIn(pricing, locale, config.defaultLocale).title)}</a>` : ''}</p>`;
  }
  const hidden = (name: string, value: string | number) => `<input type="hidden" name="${name}" value="${esc(String(value))}">`;
  return `
<h2>${esc(m.accountWatchHeading)}</h2>
<p>${esc(m.accountWatchIntro)}</p>
${subs.map((s) => {
    const paused = pauseState(s);
    const options = [
      ...(paused ? [`<option value="keep" selected>${esc(paused)}</option>`] : []),
      `<option value="resume"${paused ? '' : ' selected'}>${esc(m.accountPauseNone)}</option>`,
      ...[7, 14, 30].map((d) => `<option value="${d}">${esc(m.accountPauseDays(d))}</option>`),
      `<option value="open">${esc(m.accountPauseOpen)}</option>`,
    ];
    return `<details class="growth"${s.include_words || s.exclude_words || paused ? ' open' : ''}><summary>${esc(s.feed_title)}</summary>
<form action="${esc(action)}" method="post">
${hidden('action', 'filters')}${hidden('subscription', s.id)}${langInput(p)}
<label for="inc-${s.id}">${esc(m.accountIncludeLabel)}</label>
<input id="inc-${s.id}" name="include" type="text" maxlength="${WORDS_MAX}" value="${esc(s.include_words)}">
<label for="exc-${s.id}">${esc(m.accountExcludeLabel)}</label>
<input id="exc-${s.id}" name="exclude" type="text" maxlength="${WORDS_MAX}" value="${esc(s.exclude_words)}">
<button class="quiet" type="submit">${esc(m.accountFiltersSave)}</button>
</form>
<form action="${esc(action)}" method="post">
${hidden('action', 'pause')}${hidden('subscription', s.id)}${langInput(p)}
<label for="pause-${s.id}">${esc(m.accountPauseLabel)}</label>
<select id="pause-${s.id}" name="pause">${options.join('')}</select>
<button class="quiet" type="submit">${esc(m.accountPauseSave)}</button>
</form>
</details>`;
  }).join('\n')}
<p class="muted">${esc(m.accountPauseNote)}</p>`;
}

/** How the reader's emails look, with an example of each style. */
function styleForm(p: Page, action: string, current: MailStyle): string {
  const { m, locale } = p;
  return `<h2>${esc(m.accountStyleHeading)}</h2>
<form action="${esc(action)}" method="post">
<input type="hidden" name="action" value="style">${langInput(p)}
<fieldset><legend>${esc(m.accountStyleLabel)}</legend>
${MAIL_STYLES.map((s) => `<div class="check"><input id="style-${s}" name="style" type="radio" value="${s}"${s === current ? ' checked' : ''}> <label for="style-${s}">${esc(m.mailStyles[s])}</label> · <a href="${esc(withLang(`/email-preview?style=${s}`, locale))}" aria-label="${esc(`${m.accountStyleExample}: ${m.mailStyles[s]}`)}">${esc(m.accountStyleExample)}</a></div>`).join('\n')}
</fieldset>
<button type="submit">${esc(m.accountDigestSave)}</button>
</form>`;
}

/** How often, at what time and on what day: one digest for all the reader's feeds. */
function digestForm(p: Page, action: string, d: AccountDigest): string {
  const { m, config, locale } = p;
  const hours = Array.from({ length: 24 }, (_, h) => `<option value="${h}"${h === d.hour ? ' selected' : ''}>${esc(m.atHour(h))}</option>`).join('');
  const days = m.weekdays.map((w, i) => `<option value="${i + 1}"${i + 1 === d.weekday ? ' selected' : ''}>${esc(w)}</option>`).join('');
  const pricing = p.brand.pages?.byPath.get('/pricing');
  const plans = d.upgradeUrl || (pricing ? withLang('/pricing', locale) : '');
  const plansLabel = !d.upgradeUrl && pricing ? pageIn(pricing, locale, config.defaultLocale).title : m.accountPlansLink;
  return `<h2>${esc(m.accountDigestHeading)}</h2>
<p>${esc(m.accountDigestNow(d.description))}</p>
${d.needsPlan ? `<p class="muted">${esc(m.accountDailyNeedsPlan(m.cadence[config.freeCadence]))}${plans ? ` <a href="${esc(plans)}">${esc(plansLabel)}</a>` : ''}</p>` : ''}
<form action="${esc(action)}" method="post">
<input type="hidden" name="action" value="schedule">${langInput(p)}
<label for="cadence">${esc(m.cadenceLegend)}</label>
<select id="cadence" name="cadence">${CADENCES.map((c) => `<option value="${c}"${c === d.cadence ? ' selected' : ''}>${esc(capitalize(m.cadence[c]))}</option>`).join('')}</select>
<label for="hour">${esc(m.accountHourLabel)}</label>
<select id="hour" name="hour">${hours}</select>
<label for="day">${esc(m.accountDayLabel)}</label>
<select id="day" name="day">${days}</select>
<p class="muted">${esc(m.accountMonthlyNote)}</p>
<button type="submit">${esc(m.accountDigestSave)}</button>
</form>`;
}

/** The publisher's button: their colour, their readers' language. */
export interface ButtonOptions {
  readers: Locale | null;
  color: string;
}
export const DEFAULT_BUTTON_COLOR = '#3d5570';

const ENVELOPE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>';

/** Inline style of the button: self-contained, so it works on any page. Text colour follows the background's lightness. */
export function buttonStyle(color: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16) / 255);
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const light = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b) > 0.18;
  return `display:inline-flex;align-items:center;gap:.5em;padding:.6em 1.1em;border-radius:6px;background:${color};color:${light ? '#111111' : '#ffffff'};font:600 15px/1.2 system-ui,sans-serif;text-decoration:none`;
}

export function buttonCode(config: Config, feedUrl: string | string[], opts: ButtonOptions): { link: string; linkHtml: string; buttonHtml: string; formHtml: string } {
  const feeds = Array.isArray(feedUrl) ? feedUrl : [feedUrl];
  const link = `${config.baseUrl}/s?${feeds.map((f) => `feed=${encodeURIComponent(f)}`).join('&')}${opts.readers ? `&lang=${opts.readers}` : ''}`;
  const rm = messages(opts.readers ?? 'en');
  const label = rm.publishersLinkText;
  return {
    link,
    linkHtml: `<a href="${esc(link)}">${esc(label)}</a>`,
    buttonHtml: `<a href="${esc(link)}" style="${buttonStyle(opts.color)}">${ENVELOPE}${esc(label)}</a>`,
    // No style of ours: it takes the look of the page it is on.
    formHtml: `<form action="${esc(config.baseUrl)}/s" method="post">
${feeds.map((f) => `<input type="hidden" name="feed" value="${esc(f)}">`).join('\n')}${opts.readers ? `\n<input type="hidden" name="lang" value="${opts.readers}">` : ''}
<label>${esc(rm.emailLabel)} <input type="email" name="email" autocomplete="email" required></label>
<button type="submit">${esc(label)}</button>
<a href="${esc(config.baseUrl)}/privacy${opts.readers ? `?lang=${opts.readers}` : ''}">${esc(rm.join.formPrivacy)}</a>
</form>`,
  };
}

export function publishersPage(p: Page, feedUrls: string[], error?: string, button: ButtonOptions = { readers: null, color: DEFAULT_BUTTON_COLOR }): string {
  const { m, config } = p;
  const code = feedUrls.length ? buttonCode(config, feedUrls, { ...button, readers: button.readers ?? null }) : null;
  const readersOption = (value: string, label: string) => `<option value="${value}"${(button.readers ?? '') === value ? ' selected' : ''}>${esc(label)}</option>`;
  return layout(p, m.publishersTitle, `
<h1>${esc(m.publishersHeading)}</h1>
<p>${esc(m.publishersIntro(config.serviceName))}</p>
<form action="/publishers" method="get">
${langInput(p)}
<label for="feed">${esc(m.publishersFeedLabel)}</label>
<input id="feed" name="feed" type="url" required value="${esc(feedUrls[0])}">
<label for="more">${esc(m.join.othersLabel)}</label>
<textarea id="more" name="more" rows="2">${esc(feedUrls.slice(1).join('\n'))}</textarea>
<label for="readers">${esc(m.publishersReadersLabel)}</label>
<select id="readers" name="readers">${readersOption('', m.publishersReadersAuto)}${LOCALES.map((l) => readersOption(l, messages(l).langName)).join('')}</select>
<label for="color">${esc(m.publishersColorLabel)}</label>
<input id="color" name="color" type="color" value="${esc(button.color)}">
<button type="submit">${esc(m.publishersButton)}</button>
</form>
${code ? `<h2 id="button">${esc(m.publishersButtonHeading)}</h2>
<p>${esc(m.publishersPreview)} ${code.buttonHtml}</p>
<label for="code-button">${esc(m.publishersButtonCode)}</label>
<textarea id="code-button" readonly rows="4">${esc(code.buttonHtml)}</textarea>
<h2>${esc(m.publishersLinkHeading)}</h2>
<textarea id="code-link" readonly rows="2" aria-label="${esc(m.publishersLinkHeading)}">${esc(code.linkHtml)}</textarea>
<h2>${esc(m.join.formHeading)}</h2>
<p>${esc(m.join.formText)}</p>
<textarea id="code-form" readonly rows="6" aria-label="${esc(m.join.formHeading)}">${esc(code.formHtml)}</textarea>
<p class="muted">${esc(m.publishersCopy)}</p>
<p>${esc(m.publishersTry)} <a href="${esc(code.link)}">${esc(m.publishersLinkText)}</a></p>` : ''}
<h2>${esc(m.publishersTipsHeading)}</h2>
<ul>
${m.publishersTips(config.serviceName, config.pollIntervalMinutes).map((t) => `<li>${esc(t)}</li>`).join('\n')}
</ul>
<h2 id="space">${esc(m.publisherSignInHeading)}</h2>
<p>${esc(m.publisherSignInText)}</p>
<form action="/publishers" method="post">
${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}
${langInput(p)}
<label for="pub-email">${esc(m.emailLabel)}</label>
<input id="pub-email" name="email" type="email" autocomplete="email" required>
<div class="check"><input id="pub-terms" name="terms" type="checkbox" value="1" required> <label for="pub-terms">${esc(m.publisherTermsLabel)}</label> (<a href="${esc(withLang('/terms', p.locale))}">${esc(m.nav.terms)}</a>)</div>
<button type="submit">${esc(m.publisherSignInButton)}</button>
</form>`);
}

export function publisherSentPage(p: Page): string {
  return layout(p, p.m.publisherTitle, `<h1>${esc(p.m.checkMailboxHeading)}</h1>\n<p>${esc(p.m.publisherSentText)}</p>`);
}

export interface PublisherExtras {
  /** The plan in force (a paid plan past its end counts as free). */
  plan: Plan;
  logo: string | null;
  /** Weekly confirmations and departures per feed; null without a paid plan. */
  growth: Map<number, WeekRow[]> | null;
  /** Latest webhook events; null without the business plan. */
  events?: WebhookRow[] | null;
}

export function publisherPage(
  p: Page, action: string, publisher: PublisherRow, domains: DomainRow[], stats: FeedStats[], result: string | null,
  extras: PublisherExtras = { plan: 'free', logo: null, growth: null },
): string {
  const { m, config, locale } = p;
  const hidden = (name: string, value: string | number) => `<input type="hidden" name="${name}" value="${esc(String(value))}">`;
  const count = (n: number) => (n < COUNT_FLOOR ? m.publisherFewer(COUNT_FLOOR) : String(n));
  // Per cadence only when no column holds a small number: otherwise it could be worked out
  // from the total and the other columns.
  const breakdown = (s: FeedStats): string[] => {
    const cells = [s.daily, s.weekly, s.monthly];
    return cells.every((n) => n === 0 || n >= COUNT_FLOOR) ? cells.map(String) : cells.map(() => '—');
  };
  // The operator's pricing page, if they wrote one (docs/pages.md).
  const pricing = p.brand.pages?.byPath.get('/pricing');
  const notice = result && Object.hasOwn(m.publisherResult, result) ? `<p class="notice" role="status">${esc(m.publisherResult[result])}</p>` : '';
  return layout(p, m.publisherTitle, `
<h1>${esc(m.publisherTitle)}</h1>
<p class="muted">${esc(m.publisherSignedIn(publisher.email, m.planNames[extras.plan]))}${extras.plan !== 'free' && publisher.plan_until ? ` ${esc(m.publisherPlanUntil(formatDate(locale, config.timeZone, publisher.plan_until)))}` : ''}</p>
${notice}
${extras.plan === 'free' ? `<p class="note">${esc(m.publisherProHint(m.planNames.pro))}${pricing ? ` <a href="${esc(withLang('/pricing', locale))}">${esc(pageIn(pricing, locale, config.defaultLocale).title)}</a>` : ''}</p>` : ''}

<h2>${esc(m.publisherProfileHeading)}</h2>
<form action="${esc(action)}" method="post">
${hidden('action', 'profile')}${langInput(p)}
<label for="name">${esc(m.publisherNameLabel)}</label>
<input id="name" name="name" type="text" maxlength="${NAME_MAX}" value="${esc(publisher.name)}">
<label for="welcome">${esc(m.publisherWelcomeLabel)}</label>
<textarea id="welcome" name="welcome" maxlength="${WELCOME_MAX}">${esc(publisher.welcome_text)}</textarea>
<p class="muted">${esc(m.publisherProfileHint)}</p>
<button type="submit">${esc(m.publisherSave)}</button>
</form>
${extras.plan === 'free' ? '' : `
<h2>${esc(m.publisherLogoHeading)}</h2>
<form action="${esc(action)}" method="post">
${hidden('action', 'logo')}${langInput(p)}
${extras.logo ? `<img class="publisher-logo" src="${esc(extras.logo)}" alt="${esc(m.logoAlt(publisher.name || publisher.email))}">` : ''}
<label for="logo">${esc(m.publisherLogoLabel)}</label>
<input id="logo" name="logo" type="url" maxlength="500" value="${esc(publisher.logo_url)}" placeholder="https://">
<p class="muted">${esc(m.publisherLogoHint(Math.round(LOGO_MAX_BYTES / 1024)))}</p>
<button type="submit">${esc(m.publisherLogoSave)}</button>
</form>
<h2>${esc(m.publisherMailHeading)}</h2>
<p>${esc(m.publisherMailIntro)}</p>
<form action="${esc(action)}" method="post">
${hidden('action', 'mail')}${langInput(p)}
<label for="mail-color">${esc(m.publisherMailColor)}</label>
<input id="mail-color" name="color" type="color" value="${esc(publisher.mail_color || config.mailColor)}">
<label for="mail-font">${esc(m.publisherMailFont)}</label>
<select id="mail-font" name="font">${(Object.keys(MAIL_FONTS) as MailFont[]).map((f) => `<option value="${f}"${f === publisher.mail_font ? ' selected' : ''}>${esc(m.mailFonts[f])}</option>`).join('')}</select>
<label for="mail-tagline">${esc(m.publisherMailTagline)}</label>
<input id="mail-tagline" name="tagline" type="text" maxlength="${TAGLINE_MAX}" value="${esc(publisher.mail_tagline)}">
<p class="muted">${esc(m.publisherMailLogo(Math.round(MAIL_LOGO_MAX_BYTES / 1024)))}</p>
<button type="submit">${esc(m.publisherSave)}</button>
</form>
<p><a href="${esc(withLang(`${action}/digest`, locale))}">${esc(m.publisherMailSeeDigest)}</a> · <a href="${esc(withLang(`${action}/confirmation`, locale))}">${esc(m.publisherMailSeeConfirmation)}</a></p>`}

${config.ai.enabled ? `<h2>${esc(m.ai.optoutHeading)}</h2>
<p>${esc(m.ai.optoutText)}</p>
<form action="${esc(action)}" method="post">
${hidden('action', 'ai')}${langInput(p)}
<div class="check"><input id="ai-optout" name="optout" type="checkbox" value="1"${publisher.ai_optout ? ' checked' : ''}> <label for="ai-optout">${esc(m.ai.optoutLabel)}</label></div>
<button type="submit">${esc(m.publisherSave)}</button>
</form>` : ''}

<h2>${esc(m.publisherDomainsHeading)}</h2>
${domains.length === 0 ? `<p>${esc(m.publisherNoDomain)}</p>` : domains.map((d) => `<div class="publisher">
<p><strong>${esc(d.domain)}</strong> — ${d.verified_at ? esc(m.publisherVerified(d.method ?? 'file', formatDate(locale, config.timeZone, d.verified_at))) : esc(m.publisherNotVerified)}</p>
${d.verified_at ? '' : `<p>${esc(m.publisherProofIntro(d.domain))}</p>
<ul>
<li>${esc(m.publisherProofFile)} <code class="proof">${esc(verificationFileUrl(d))}</code><br><code class="proof">${esc(verificationRecord(d))}</code></li>
<li>${esc(m.publisherProofDns)} <code class="proof">${esc(verificationDnsName(d))}</code> ${esc(m.publisherProofDnsValue)} <code class="proof">${esc(verificationRecord(d))}</code></li>
</ul>`}
<form action="${esc(action)}" method="post">${hidden('action', 'verify')}${hidden('domain', d.id)}${langInput(p)}<button class="quiet" type="submit">${esc(m.publisherCheck)}</button></form>
<form action="${esc(action)}" method="post">${hidden('action', 'remove')}${hidden('domain', d.id)}${langInput(p)}<button class="quiet" type="submit">${esc(m.publisherRemove)}</button></form>
</div>`).join('\n')}
<form action="${esc(action)}" method="post">
${hidden('action', 'add')}${langInput(p)}
<label for="domain">${esc(m.publisherDomainLabel)}</label>
<input id="domain" name="domain" type="text" required>
<button type="submit">${esc(m.publisherAddDomain)}</button>
</form>

<h2>${esc(m.publisherFeedsHeading)}</h2>
${stats.length === 0 ? `<p>${esc(m.publisherNoFeeds)}</p>` : `<table>
<thead><tr><th>${esc(m.publisherColFeed)}</th>${CADENCES.map((c) => `<th>${esc(m.cadenceShort[c])}</th>`).join('')}<th>${esc(m.publisherColTotal)}</th></tr></thead>
<tbody>
${stats.map((s) => `<tr><td><a href="${esc(s.url)}">${esc(s.title || s.url)}</a><br><a class="muted" href="${esc(withLang(`/publishers?feed=${encodeURIComponent(s.url)}`, locale))}#button">${esc(m.publishersButtonCode)}</a></td>${breakdown(s).map((c) => `<td>${esc(c)}</td>`).join('')}<td><strong>${esc(count(s.total))}</strong></td></tr>`).join('\n')}
</tbody></table>`}
<p class="muted">${esc(m.publisherCountsNote(COUNT_FLOOR))}</p>
${extras.growth ? growthSection(p, stats, extras.growth) : ''}
${extras.events ? apiSection(p, action, publisher, extras.events) : ''}

<h2>${esc(m.publisherDeleteHeading)}</h2>
<form action="${esc(action)}" method="post">
${hidden('action', 'delete')}${langInput(p)}
<p>${esc(m.publisherDeleteText)}</p>
<button type="submit">${esc(m.publisherDeleteButton)}</button>
</form>`);
}

/** Weekly confirmations and departures, only for feeds above the floor: below it, a single departure could point to someone. */
function growthSection(p: Page, stats: FeedStats[], growth: Map<number, WeekRow[]>): string {
  const { m, config, locale } = p;
  const shown = stats.filter((s) => s.total >= COUNT_FLOOR);
  return `
<h2>${esc(m.publisherGrowthHeading)}</h2>
${shown.length === 0 ? `<p>${esc(m.publisherGrowthNone(COUNT_FLOOR))}</p>` : `<p>${esc(m.publisherGrowthIntro(COUNT_FLOOR))}</p>
${shown.map((s, i) => `<details class="growth"${i === 0 ? ' open' : ''}><summary>${esc(s.title || s.url)}</summary>
<table>
<thead><tr><th>${esc(m.publisherColWeek)}</th><th>${esc(m.publisherColConfirmed)}</th><th>${esc(m.publisherColStopped)}</th></tr></thead>
<tbody>
${(growth.get(s.feedId) ?? []).map((w) => `<tr><td>${esc(formatDate(locale, config.timeZone, Date.parse(`${w.week}T12:00:00Z`)))}</td><td>${w.confirmed}</td><td>${w.stopped}</td></tr>`).join('\n')}
</tbody></table></details>`).join('\n')}`}`;
}

export function robotPage(p: Page): string {
  const { m, config } = p;
  return layout(p, m.robotTitle, `
<h1>${esc(m.robotHeading)}</h1>
<p>${esc(m.robotIntro(config.serviceName))}</p>
<pre>User-Agent: ${esc(config.userAgent)}</pre>
<ul>
${m.robotPoints(config.minPollIntervalMinutes, config.maxPollIntervalMinutes).map((t) => `<li>${esc(t)}</li>`).join('\n')}
</ul>
<p>${esc(m.robotContact)} <a href="mailto:${esc(config.contactEmail)}">${esc(config.contactEmail)}</a>.</p>`);
}

export function termsPage(p: Page): string {
  const { m, config, locale } = p;
  const sections = m.termsSections({ service: config.serviceName, operator: config.operatorName, contact: config.contactEmail });
  return layout(p, m.termsTitle, `<h1>${esc(m.termsTitle)}</h1>
<p class="muted">${esc(m.termsUpdated(formatDate(locale, config.timeZone, TERMS_DATE)))}</p>
${renderSections(sections)}`);
}

export function privacyPage(p: Page): string {
  const { m, config } = p;
  const sections = m.privacySections({
    operator: config.operatorName, contact: config.contactEmail, processors: config.processors,
    pendingDays: config.pendingTtlDays, suspendedDays: config.suspendedTtlDays,
  });
  if (config.ai.enabled) sections.splice(4, 0, m.ai.privacy({ contact: config.contactEmail }));
  return layout(p, m.privacyTitle, `<h1>${esc(m.privacyTitle)}</h1>\n${renderSections(sections)}`);
}

export function legalPage(p: Page): string {
  const { m, config, locale } = p;
  const l = config.legal;
  const capital = l.capitalEur
    ? new Intl.NumberFormat(INTL_TAGS[locale], { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(l.capitalEur)
    : '';
  const sections = m.legalSections({
    service: config.serviceName, company: l.company, capital, address: l.address, registration: l.registration,
    siret: l.siret, vat: l.vat, director: l.director, contact: config.contactEmail,
    hostName: l.hostName, hostAddress: l.hostAddress, hostPhone: l.hostPhone, sourceUrl: config.sourceUrl,
  }).filter((s) => (s.items ?? []).length > 0 || (s.paragraphs ?? []).length > 0);
  return layout(p, m.legalTitle, `<h1>${esc(m.legalTitle)}</h1>\n${renderSections(sections)}`);
}

function renderSections(sections: Section[]): string {
  return sections.map((s) => `<h2>${esc(s.heading)}</h2>
${(s.paragraphs ?? []).map((t) => `<p>${esc(t)}</p>`).join('\n')}
${s.items ? `<ul>${s.items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}`).join('\n');
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function hostOf(url: string): string {
  try { return new URL(url).hostname; } catch { return url; }
}
