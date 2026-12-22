// HTTP server: subscription, confirmation, unsubscribe and account pages, plus the hooks
// used by the MTA container (bounces) and, later, by email provider webhooks.

import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import http from 'node:http';
import net from 'node:net';
import type { Ctx } from '../context.ts';
import { loadFeedCached, normalizeFeedUrl } from '../feeds.ts';
import { isLocale, LOCALES, negotiate, type Locale } from '../i18n/index.ts';
import { setAlertWords } from '../alerts.ts';
import { decodeBody } from '../feed/fetch.ts';
import { cleanFeedUrls, confirmRequest, getRequest, importFeeds, loadMany, MAX_LINK_FEEDS, requestMany } from '../many.ts';
import { inBackground } from '../mail/quota.ts';
import { buildOpml, OPML_MAX_BYTES, parseOpml } from '../opml.ts';
import { getFocuses, hasAi, setFocuses } from '../ai/ai.ts';
import { ask, QUESTION_MAX, questionsLeft } from '../ai/questions.ts';
import { createApiKey, handleApi, revokeApiKey } from '../api.ts';
import { QUERY_MAX, searchEntries } from '../search.ts';
import { deliverWebhooks, enqueue, recentEvents, setWebhook } from '../webhooks.ts';
import { isMailStyle } from '../mail/design.ts';
import { parseBounce } from '../mail/bounce.ts';
import { recipientTagger } from '../mail/mailer.ts';
import { unsubscribeUrl } from '../mail/render.ts';
import { allow, DAY, HOUR } from '../ratelimit.ts';
import {
  confirmSubscription, deleteSubscriber, digestFeeds, getSubscriber, getSubscription, handleMailEvent, isCadence, MAX_SUBSCRIPTIONS_PER_ADDRESS, normalizeEmail,
  listSubscriptions, requestManageLink, requestSubscription, setLocale, setMailStyle, setSchedule,
  stopDigests, unsubscribe, type MailEventType,
} from '../subscriptions.ts';
import {
  addDomain, defaultLogoDeps, defaultVerifyDeps, deletePublisher, effectivePlan, findPublisher, listDomains, mailBranding, setMailLook, logoImage, logoPath, openPublisher,
  publisherForLoadedFeed, publisherGrowth, publisherStats, removeDomain, requestPublisherLink, setLogo, updateProfile, verifyDomain,
} from '../publishers.ts';
import type { SubscriberRow } from '../model.ts';
import { allowsDaily, describeSchedule, paidPlan } from '../schedule.ts';
import { count } from '../stats.ts';
import { readerHasWatch, setFilters, setPause } from '../watch.ts';
import { fingerprint, verifyEmailToken, verifyToken } from '../tokens.ts';
import { feedForCallback, notify, verifyIntent } from '../websub.ts';
import { loadBrand, type Brand } from './brand.ts';
import { confirmationPreview, digestPreview, PREVIEW_HEADERS } from './preview.ts';
import { loadPages, newsItems, NO_PAGES, pageIn } from './pages.ts';
import * as v from './views.ts';

type Req = http.IncomingMessage;
type Res = http.ServerResponse;

const SECURITY_HEADERS: Record<string, string> = {
  'Content-Security-Policy': "default-src 'none'; style-src 'self'; img-src 'self'; manifest-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  // URLs carry tokens: they must never leak to another site.
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Cache-Control': 'no-store',
};

function send(res: Res, status: number, body: string | Buffer, type = 'text/html; charset=utf-8', extra: Record<string, string> = {}): void {
  res.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': type, ...extra });
  res.end(body);
}

function redirect(res: Res, location: string): void {
  res.writeHead(303, { ...SECURITY_HEADERS, Location: location });
  res.end();
}

async function readBody(req: Req, limit: number): Promise<string> {
  return (await readBuffer(req, limit)).toString('utf8');
}

async function readBuffer(req: Req, limit: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > limit) throw Object.assign(new Error('Request body too large'), { status: 413 });
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

async function readForm(req: Req): Promise<URLSearchParams> {
  return new URLSearchParams(await readBody(req, 16 * 1024));
}

/** A form with a file (OPML): its fields, and the file's text. */
async function readUpload(req: Req): Promise<{ form: URLSearchParams; file: string }> {
  const body = await readBuffer(req, OPML_MAX_BYTES + 16 * 1024);
  const type = req.headers['content-type'] ?? '';
  const bad = () => Object.assign(new Error('Unreadable form.'), { status: 400 });
  if (!/^multipart\/form-data;/i.test(type)) throw bad();
  const data = await new Response(new Uint8Array(body), { headers: { 'content-type': type } }).formData().catch(() => { throw bad(); });
  const form = new URLSearchParams();
  let file = '';
  for (const [name, value] of data) {
    if (typeof value === 'string') form.append(name, value);
    else if (name === 'opml') file = decodeBody(Buffer.from(await value.arrayBuffer()), '');
  }
  return { form, file };
}

/**
 * The visitor, as rate limits see it: an IPv4 address, or the /64 network of an IPv6 one (a
 * single IPv6 subscriber usually holds a whole /64, i.e. countless addresses).
 */
function clientIp(ctx: Ctx, req: Req): string {
  let ip = req.socket.remoteAddress ?? 'unknown';
  if (ctx.config.trustProxy) {
    // The last address is the one our own reverse proxy saw; earlier ones come from the
    // client and could be made up to get around the limits.
    const xff = req.headers['x-forwarded-for'];
    const last = (Array.isArray(xff) ? xff.join(',') : xff)?.split(',').pop()?.trim();
    if (last) ip = last;
  }
  return limitKey(ip);
}

export function limitKey(ip: string): string {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped) return mapped[1];
  if (!net.isIPv6(ip)) return ip;
  const [head, tail = ''] = ip.split('::');
  const left = head ? head.split(':') : [];
  const right = ip.includes('::') && tail ? tail.split(':') : [];
  const groups = ip.includes('::') ? [...left, ...Array(8 - left.length - right.length).fill('0'), ...right] : left;
  return `${groups.slice(0, 4).map((g) => g.toLowerCase().replace(/^0+(?=.)/, '')).join(':')}::/64`;
}

function authorized(ctx: Ctx, req: Req): boolean {
  const { webhookSecret } = ctx.config;
  if (!webhookSecret) return false;
  // Compared as HMACs: same length, constant time.
  const digest = (v: string) => createHmac('sha256', 'webhook').update(v).digest();
  return timingSafeEqual(digest(req.headers.authorization ?? ''), digest(`Bearer ${webhookSecret}`));
}

/** The verified publisher shown on a subscribe page, with their logo if their plan includes it. */
function brandingFor(ctx: Ctx, loaded: { url: string; fetched: { finalUrl: string } }): v.PublisherBranding | null {
  const pub = publisherForLoadedFeed(ctx, loaded);
  return pub ? { name: pub.name, welcome_text: pub.welcome_text, domain: pub.domain, logo: logoPath(ctx, pub) } : null;
}

export function createServer(ctx: Ctx): http.Server {
  const brand = { ...loadBrand(ctx.config.brandDir), pages: loadPages(ctx.config.pagesDir, ctx.log) };
  return http.createServer((req, res) => {
    handle(ctx, brand, req, res).catch((e: Error & { status?: number }) => {
      ctx.log(`error ${req.method} ${req.url?.split('?')[0]}: ${e.stack}`);
      if (res.headersSent) return void res.end();
      const url = new URL(req.url ?? '/', 'http://localhost');
      const p = v.page(ctx.config, brand, negotiate(url.searchParams.get('lang'), req.headers['accept-language'], ctx.config.defaultLocale));
      send(res, e.status ?? 500, v.messagePage(p, p.m.errorTitle, p.m.errorText));
    });
  });
}

async function handle(ctx: Ctx, brand: Brand, req: Req, res: Res): Promise<void> {
  const { config } = ctx;
  // Parsed as a path only: "//host/…" must not be read as another site.
  const url = new URL(`http://localhost${(req.url ?? '/').startsWith('/') ? req.url : `/${req.url}`}`);
  const path = url.pathname;
  const method = req.method ?? 'GET';
  const now = ctx.now();
  const explicitLang = url.searchParams.get('lang');
  const locale = (explicit: string | null = explicitLang, fallback: Locale = config.defaultLocale): Locale =>
    negotiate(explicit, req.headers['accept-language'], fallback);
  const here = `${path}${url.search}`;

  if (method === 'GET' && path === '/') return send(res, 200, home(v.page(config, brand, locale(), here)));
  if (method === 'GET' && path === '/style.css') return send(res, 200, v.STYLE + brand.css, 'text/css; charset=utf-8', { 'Cache-Control': 'public, max-age=86400' });
  const asset = method === 'GET' ? brand.files.get(path) : undefined;
  if (asset) return send(res, 200, asset.body, asset.type, { 'Cache-Control': 'public, max-age=604800' });
  if (method === 'GET' && path === '/health') return send(res, 200, 'ok', 'text/plain; charset=utf-8');
  if (method === 'GET' && path === '/privacy') return send(res, 200, v.privacyPage(v.page(config, brand, locale(), here)));
  if (method === 'GET' && path === '/terms') return send(res, 200, v.termsPage(v.page(config, brand, locale(), here)));
  if (method === 'GET' && path === '/legal') return send(res, 200, v.legalPage(v.page(config, brand, locale(), here)));
  if (method === 'GET' && path === '/robot') return send(res, 200, v.robotPage(v.page(config, brand, locale(), here)));
  if (method === 'GET' && path === '/email-preview') {
    const style = url.searchParams.get('style');
    const mail = digestPreview(config, locale(), isMailStyle(style) ? style : 'classic', null, now);
    return send(res, 200, mail.body, mail.type, PREVIEW_HEADERS);
  }
  if (method === 'GET' && path === '/publishers') {
    const feeds = cleanFeedUrls([...url.searchParams.getAll('feed'), ...(url.searchParams.get('more') ?? '').split(/\s+/)].filter(Boolean), MAX_LINK_FEEDS);
    const readers = url.searchParams.get('readers');
    const color = /^#[0-9a-f]{6}$/i.test(url.searchParams.get('color') ?? '') ? (url.searchParams.get('color') as string).toLowerCase() : v.DEFAULT_BUTTON_COLOR;
    const html = v.publishersPage(v.page(config, brand, locale(), here), feeds, undefined, { readers: isLocale(readers) ? readers : null, color });
    // The preview shows the button exactly as the publisher will paste it: its one inline style is allowed by hash.
    const styleHash = createHash('sha256').update(v.buttonStyle(color)).digest('base64');
    return send(res, 200, html, undefined, feeds.length ? { 'Content-Security-Policy': SECURITY_HEADERS['Content-Security-Policy'].replace("style-src 'self'", `style-src 'self' 'unsafe-hashes' 'sha256-${styleHash}'`) } : {});
  }

  // --- Publisher space: sign-in link, then a dashboard reached by that link ---
  if (method === 'POST' && path === '/publishers') {
    const form = await readForm(req);
    const p = v.page(config, brand, locale(form.get('lang')));
    if (form.get('terms') !== '1') return send(res, 422, v.publishersPage(p, [], p.m.publisherTermsRequired));
    const r = await requestPublisherLink(ctx, form.get('email') ?? '', clientIp(ctx, req), p.locale);
    if (r === 'invalid') return send(res, 422, v.messagePage(p, p.m.publisherTitle, p.m.invalidEmail));
    if (r === 'rate-limited') return send(res, 429, v.messagePage(p, p.m.tooManyTitle, p.m.tooManyText));
    return send(res, 200, v.publisherSentPage(p));
  }
  // A publisher's emails as their readers get them. Read-only: opens no account.
  const pv = /^\/p\/([\w.-]+)\/(digest|confirmation)$/.exec(path);
  if (pv && method === 'GET') {
    const email = verifyEmailToken(config.secret, pv[1], now);
    const publisher = email ? findPublisher(ctx, email) : null;
    const p = v.page(config, brand, locale(explicitLang, publisher?.locale), here);
    if (!publisher) return send(res, 404, v.messagePage(p, p.m.expiredTitle, p.m.publisherExpiredText));
    const domain = listDomains(ctx, publisher.id).find((d) => d.verified_at)?.domain;
    const look = mailBranding(ctx, { ...publisher, domain });
    const mail = pv[2] === 'digest' ? digestPreview(config, p.locale, 'classic', look, now) : confirmationPreview(config, p.locale, look, look ? publisher.welcome_text : '');
    return send(res, 200, mail.body, mail.type, PREVIEW_HEADERS);
  }
  const pm = /^\/p\/([\w.-]+)$/.exec(path);
  if (pm) {
    const email = verifyEmailToken(config.secret, pm[1], now);
    const form = method === 'POST' ? await readForm(req) : null;
    const p = v.page(config, brand, locale(form?.get('lang') ?? explicitLang), here);
    if (!email) return send(res, 404, v.messagePage(p, p.m.expiredTitle, p.m.publisherExpiredText));
    const publisher = openPublisher(ctx, email, p.locale);
    if (method === 'GET') {
      if (isLocale(explicitLang) && explicitLang !== publisher.locale) ctx.db.prepare('UPDATE publishers SET locale = ? WHERE id = ?').run(explicitLang, publisher.id);
      const fresh = openPublisher(ctx, email, p.locale);
      const stats = publisherStats(ctx, fresh.id);
      const plan = effectivePlan(fresh, now);
      return send(res, 200, v.publisherPage(p, path, fresh, listDomains(ctx, fresh.id), stats, url.searchParams.get('result'), {
        plan, logo: logoPath(ctx, fresh), growth: plan === 'free' ? null : publisherGrowth(ctx, stats), events: plan === 'business' ? recentEvents(ctx, fresh.id) : null,
      }));
    }
    if (form) {
      const action = form.get('action');
      const domainId = Number(form.get('domain'));
      const owned = listDomains(ctx, publisher.id).find((d) => d.id === domainId);
      let result = '';
      if (action === 'delete') {
        deletePublisher(ctx, publisher.id);
        return send(res, 200, v.messagePage(p, p.m.publisherDeletedTitle, p.m.publisherDeletedText));
      }
      if (action === 'ai' && config.ai.enabled) {
        ctx.db.prepare('UPDATE publishers SET ai_optout = ? WHERE id = ?').run(form.get('optout') === '1' ? 1 : 0, publisher.id);
        result = 'saved';
      }
      if (action === 'profile') {
        updateProfile(ctx, publisher.id, form.get('name') ?? '', form.get('welcome') ?? '');
        result = 'saved';
      }
      if (action === 'add') {
        const r = addDomain(ctx, publisher.id, form.get('domain') ?? '');
        result = r === 'added' ? '' : r;
      }
      if (action === 'remove' && owned) removeDomain(ctx, publisher.id, owned.id);
      if (effectivePlan(publisher, now) === 'business') {
        // Shown once, on this answer only: the page never holds the key again.
        if (action === 'api-key') return send(res, 200, v.apiKeyPage(p, path, createApiKey(ctx, publisher.id)));
        if (action === 'api-revoke') {
          revokeApiKey(ctx, publisher.id);
          result = 'saved';
        }
        if (action === 'webhook') result = setWebhook(ctx, publisher.id, form.get('url') ?? '');
        if (action === 'webhook-test' && publisher.webhook_url && allow(ctx.db, `webhook-test:${publisher.id}`, 10, HOUR, now)) {
          enqueue(ctx, publisher.id, 'ping', {});
          await deliverWebhooks(ctx);
        }
      }
      if (action === 'mail' && effectivePlan(publisher, now) !== 'free') {
        setMailLook(ctx, publisher.id, { color: form.get('color') ?? '', font: form.get('font') ?? '', tagline: form.get('tagline') ?? '' });
        result = 'saved';
      }
      if (action === 'logo' && effectivePlan(publisher, now) !== 'free') {
        // Each save fetches an image from the publisher's server: limited per account.
        if (!allow(ctx.db, `pub-logo:${publisher.id}`, 20, HOUR, now)) return send(res, 429, v.messagePage(p, p.m.tooManyTitle, p.m.tooManyText));
        result = await setLogo(ctx, publisher.id, form.get('logo') ?? '', ctx.publisherLogo ?? defaultLogoDeps(ctx));
      }
      if (action === 'verify' && owned) {
        // Each check reaches out to the publisher's server or DNS: limited per account.
        if (!allow(ctx.db, `pub-verify:${publisher.id}`, 30, HOUR, now)) return send(res, 429, v.messagePage(p, p.m.tooManyTitle, p.m.tooManyText));
        const method = await verifyDomain(ctx, owned, ctx.publisherVerify ?? defaultVerifyDeps(ctx));
        result = method ? 'verified' : 'failed';
      }
      return redirect(res, `${path}?lang=${p.locale}${result ? `&result=${result}` : ''}`);
    }
  }

  // --- API for publishers (docs/api.md) ---
  if (path.startsWith('/api/')) {
    const r = await handleApi(ctx, { method, path, authorization: req.headers.authorization ?? '', body: () => readBody(req, 16 * 1024) });
    return send(res, r.status, JSON.stringify(r.body), 'application/json; charset=utf-8');
  }

  // --- OPML import, for a visitor ---
  if (path === '/import') {
    if (method === 'GET') return send(res, 200, v.importPage(v.page(config, brand, locale(), here)));
    if (method === 'POST') {
      const { form, file } = await readUpload(req);
      const p = v.page(config, brand, locale(form.get('lang')));
      const email = normalizeEmail(form.get('email') ?? '');
      if (!email) return send(res, 422, v.importPage(p, p.m.invalidEmail));
      const urls = cleanFeedUrls((parseOpml(file) ?? []).map((f) => f.url), MAX_SUBSCRIPTIONS_PER_ADDRESS);
      if (urls.length === 0) return send(res, 422, v.importPage(p, p.m.join.importInvalid));
      if (!allowImport(ctx, req)) return send(res, 429, v.messagePage(p, p.m.tooManyTitle, p.m.tooManyText));
      requestMany(ctx, { email, urls, locale: p.locale });
      return send(res, 200, v.checkMailboxPage(p));
    }
  }

  // --- Following the page one is on: bookmark, and the Share menu of an installed web app ---
  if (method === 'GET' && path === '/share') {
    const p = v.page(config, brand, locale(), here);
    const shared = ['url', 'text', 'title'].map((k) => url.searchParams.get(k) ?? '');
    if (shared.every((s) => !s.trim())) return send(res, 200, v.sharePage(p));
    // Many Android apps put the address inside "text".
    const found = shared.map((s) => /https?:\/\/[^\s<>"']+/i.exec(s)?.[0]).find(Boolean);
    if (!found) return send(res, 422, v.sharePage(p, p.m.join.shareNothing));
    return redirect(res, `/s?feed=${encodeURIComponent(found)}`);
  }
  if (method === 'GET' && path === '/manifest.webmanifest') {
    const icons = [192, 512].filter((n) => brand.files.has(`/brand/icon-${n}.png`)).map((n) => ({ src: `/brand/icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png' }));
    return send(res, 200, JSON.stringify({
      id: '/', name: config.serviceName, short_name: config.serviceName, start_url: '/', scope: '/', display: 'standalone',
      background_color: '#fdfcf8', theme_color: config.mailColor, icons,
      share_target: { action: '/share', method: 'GET', params: { title: 'title', text: 'text', url: 'url' } },
    }), 'application/manifest+json; charset=utf-8', { 'Cache-Control': 'public, max-age=86400' });
  }

  // --- Feed preview and subscription form ---
  if (method === 'GET' && path === '/s' && url.searchParams.getAll('feed').length > 1) {
    const p = v.page(config, brand, locale(), here);
    const urls = cleanFeedUrls(url.searchParams.getAll('feed'), MAX_LINK_FEEDS);
    if (urls.length === 0) return send(res, 400, v.feedErrorPage(p, '', p.m.invalidFeedUrl));
    // Counted like a few previews: the page reads every feed.
    const key = `preview-ip:${fingerprint(config.secret, clientIp(ctx, req))}`;
    for (let i = 0; i < Math.ceil(urls.length / 5); i++) {
      if (!allow(ctx.db, key, 60, HOUR, now)) return send(res, 429, v.messagePage(p, p.m.tooManyTitle, p.m.tooManyText));
    }
    count(ctx, 'sub.previewed');
    return send(res, 200, await manyFeedsPage(ctx, p, urls));
  }
  if (method === 'GET' && path === '/s') {
    const p = v.page(config, brand, locale(), here);
    // "flux" is accepted too: links published before the switch to English use it.
    const raw = url.searchParams.get('feed') ?? url.searchParams.get('flux') ?? '';
    if (!raw) return send(res, 200, home(p));
    const feedUrl = normalizeFeedUrl(raw);
    if (!feedUrl) return send(res, 400, v.feedErrorPage(p, raw, p.m.invalidFeedUrl));
    // Each preview makes a request to a third party: limit them per visitor.
    if (!allow(ctx.db, `preview-ip:${fingerprint(config.secret, clientIp(ctx, req))}`, 60, HOUR, now)) {
      return send(res, 429, v.messagePage(p, p.m.tooManyTitle, p.m.tooManyText));
    }
    const loaded = await loadFeedCached(ctx, feedUrl);
    if (!loaded.ok && loaded.candidates) return send(res, 200, v.chooseFeedPage(p, loaded.candidates));
    if (!loaded.ok) return send(res, 422, v.feedErrorPage(p, feedUrl, p.m.feedError(loaded.code)));
    count(ctx, 'sub.previewed');
    return send(res, 200, v.subscribePage(p, loaded.url, loaded.feed, { publisher: brandingFor(ctx, loaded) }));
  }
  if (method === 'POST' && path === '/s') {
    const form = await readForm(req);
    const p = v.page(config, brand, locale(form.get('lang')));
    const feedUrl = form.get('feed') ?? '';
    const email = form.get('email') ?? '';
    const several = cleanFeedUrls(form.getAll('feed'), MAX_LINK_FEEDS);
    if (several.length > 1) {
      if (!normalizeEmail(email)) return send(res, 422, await manyFeedsPage(ctx, p, several, p.m.invalidEmail));
      if (!allow(ctx.db, `sub-ip:${fingerprint(config.secret, clientIp(ctx, req))}`, 20, HOUR, now)) return send(res, 429, v.messagePage(p, p.m.tooManyTitle, p.m.tooManyText));
      requestMany(ctx, { email, urls: several, locale: p.locale });
      return send(res, 200, v.checkMailboxPage(p));
    }
    const outcome = await requestSubscription(ctx, { email, feedUrl, ip: clientIp(ctx, req), locale: p.locale });
    if (outcome.kind === 'sent') return send(res, 200, v.checkMailboxPage(p));
    if (outcome.kind === 'rate-limited') return send(res, 429, v.messagePage(p, p.m.tooManyTitle, p.m.tooManyText));
    if (outcome.kind === 'invalid-feed-url') return send(res, 422, v.feedErrorPage(p, feedUrl, p.m.invalidFeedUrl));
    if (outcome.kind === 'feed-error') return send(res, 422, v.feedErrorPage(p, feedUrl, p.m.feedError(outcome.code)));
    // Showing the form again may read the feed: counted like a preview.
    if (!allow(ctx.db, `preview-ip:${fingerprint(config.secret, clientIp(ctx, req))}`, 60, HOUR, now)) {
      return send(res, 429, v.messagePage(p, p.m.tooManyTitle, p.m.tooManyText));
    }
    const loaded = await loadFeedCached(ctx, normalizeFeedUrl(feedUrl) as string);
    if (!loaded.ok) return send(res, 422, v.feedErrorPage(p, feedUrl, p.m.feedError(loaded.code)));
    return send(res, 422, v.subscribePage(p, loaded.url, loaded.feed, { email, error: p.m.invalidEmail, publisher: brandingFor(ctx, loaded) }));
  }

  // --- Confirmation (double opt-in) ---
  let m = /^\/c\/([\w.-]+)$/.exec(path);
  if (m) {
    const id = verifyToken(config.secret, 'confirm', m[1], now);
    const sub = id ? getSubscription(ctx, id) : null;
    if (method === 'GET') {
      const p = v.page(config, brand, locale(explicitLang, sub?.locale), here);
      if (!sub) return send(res, 404, v.messagePage(p, p.m.expiredTitle, p.m.confirmExpiredText));
      if (sub.status === 'active') return send(res, 200, v.confirmedPage(p, sub.feed.title, unsubscribeUrl(config, sub.id)));
      const reader = getSubscriber(ctx, sub.subscriber_id) as SubscriberRow;
      return send(res, 200, v.confirmPage(p, path, sub.feed.title, describeSchedule(config, p.locale, reader, now)));
    }
    if (method === 'POST') {
      const form = await readForm(req);
      const p = v.page(config, brand, locale(form.get('lang'), sub?.locale));
      if (!sub) return send(res, 404, v.messagePage(p, p.m.expiredTitle, p.m.confirmExpiredText));
      confirmSubscription(ctx, sub.id);
      if (isLocale(form.get('lang'))) setLocale(ctx, sub.subscriber_id, p.locale);
      return send(res, 200, v.confirmedPage(p, sub.feed.title, unsubscribeUrl(config, sub.id)));
    }
  }

  // --- Confirmation of several feeds at once ---
  m = /^\/c\/all\/([\w.-]+)$/.exec(path);
  if (m && (method === 'GET' || method === 'POST')) {
    const id = verifyToken(config.secret, 'confirm-many', m[1], now);
    const request = id ? getRequest(ctx, id) : null;
    const form = method === 'POST' ? await readForm(req) : null;
    const p = v.page(config, brand, locale(form?.get('lang') ?? explicitLang, request?.subscriber.locale), here);
    if (!id || !request) return send(res, 404, v.messagePage(p, p.m.expiredTitle, p.m.confirmExpiredText));
    const pending = request.feeds.filter((f) => f.status === 'pending');
    if (method === 'GET' && pending.length) return send(res, 200, v.confirmManyPage(p, path, pending.map((f) => f.title), describeSchedule(config, p.locale, request.subscriber, now)));
    if (method === 'POST') {
      confirmRequest(ctx, id);
      if (isLocale(form?.get('lang'))) setLocale(ctx, request.subscriber.id, p.locale);
    }
    return send(res, 200, v.confirmedManyPage(p, request.feeds.length));
  }

  // --- Keyword alerts stopped from the email, RFC 8058 included ---
  m = /^\/u\/alerts\/([\w.-]+)$/.exec(path);
  if (m && (method === 'GET' || method === 'POST')) {
    const id = verifyToken(config.secret, 'stop-alerts', m[1], now);
    const subscriber = id ? getSubscriber(ctx, id) : null;
    const form = method === 'POST' ? await readForm(req).catch(() => new URLSearchParams()) : null;
    const p = v.page(config, brand, locale(form?.get('lang') ?? explicitLang, subscriber?.locale), here);
    if (!id) return send(res, 404, v.messagePage(p, p.m.invalidUnsubscribeTitle, p.m.invalidUnsubscribeText));
    if (method === 'POST') setAlertWords(ctx, id, '');
    return send(res, 200, v.stopAlertsPage(p, path, method === 'POST' || !subscriber?.alert_words));
  }

  // --- A mistake in a briefing: counted, nothing more ---
  m = /^\/u\/ai\/([\w.-]+)$/.exec(path);
  if (m && (method === 'GET' || method === 'POST')) {
    const id = verifyToken(config.secret, 'report-ai', m[1], now);
    const form = method === 'POST' ? await readForm(req) : null;
    const p = v.page(config, brand, locale(form?.get('lang') ?? explicitLang, id ? getSubscriber(ctx, id)?.locale : undefined), here);
    if (!id) return send(res, 404, v.messagePage(p, p.m.notFoundTitle, p.m.notFoundText));
    if (method === 'POST' && allow(ctx.db, `ai-report:${id}`, 1, DAY, now)) count(ctx, 'ai.reported');
    return send(res, 200, v.reportBriefingPage(p, path, method === 'POST'));
  }

  // --- Unsubscribe: GET shows a button, POST unsubscribes (also RFC 8058, without further confirmation) ---
  m = /^\/u\/([\w.-]+)$/.exec(path);
  if (m) {
    const id = verifyToken(config.secret, 'unsubscribe', m[1], now);
    const sub = id ? getSubscription(ctx, id) : null;
    if (method === 'POST') {
      const form = await readForm(req).catch(() => new URLSearchParams());
      const p = v.page(config, brand, locale(form.get('lang'), sub?.locale));
      if (!id) return send(res, 404, v.messagePage(p, p.m.invalidUnsubscribeTitle, p.m.invalidUnsubscribeText));
      unsubscribe(ctx, id);
      return send(res, 200, v.unsubscribedPage(p));
    }
    if (method === 'GET') {
      const p = v.page(config, brand, locale(explicitLang, sub?.locale), here);
      if (!id) return send(res, 404, v.messagePage(p, p.m.invalidUnsubscribeTitle, p.m.invalidUnsubscribeText));
      if (!sub) return send(res, 200, v.unsubscribedPage(p));
      return send(res, 200, v.unsubscribePage(p, path, sub.feed.title));
    }
  }

  // --- Stop a merged digest (every feed it gathers): same GET/POST pattern, RFC 8058 included ---
  // Links of digests sent before schema 8 named their cadence; they stop the whole digest too.
  m = /^\/u\/(digest|daily|weekly)\/([\w.-]+)$/.exec(path);
  if (m) {
    const purpose = ({ digest: 'stop-digest', daily: 'stop-daily', weekly: 'stop-weekly' } as const)[m[1] as 'digest' | 'daily' | 'weekly'];
    const id = verifyToken(config.secret, purpose, m[2], now);
    const subscriber = id ? getSubscriber(ctx, id) : null;
    if (method === 'POST') {
      const form = await readForm(req).catch(() => new URLSearchParams());
      const p = v.page(config, brand, locale(form.get('lang'), subscriber?.locale));
      if (!id) return send(res, 404, v.messagePage(p, p.m.invalidUnsubscribeTitle, p.m.invalidUnsubscribeText));
      stopDigests(ctx, id);
      return send(res, 200, v.stoppedDigestPage(p));
    }
    if (method === 'GET') {
      const p = v.page(config, brand, locale(explicitLang, subscriber?.locale), here);
      if (!id) return send(res, 404, v.messagePage(p, p.m.invalidUnsubscribeTitle, p.m.invalidUnsubscribeText));
      const feeds = subscriber ? digestFeeds(ctx, subscriber.id) : [];
      if (feeds.length === 0) return send(res, 200, v.stoppedDigestPage(p));
      return send(res, 200, v.stopDigestPage(p, path, feeds));
    }
  }

  // --- Account (magic link) ---
  if (path === '/account') {
    if (method === 'GET') return send(res, 200, v.accountRequestPage(v.page(config, brand, locale(), here)));
    if (method === 'POST') {
      const form = await readForm(req);
      const p = v.page(config, brand, locale(form.get('lang')));
      const r = await requestManageLink(ctx, form.get('email') ?? '', clientIp(ctx, req));
      if (r === 'invalid') return send(res, 422, v.accountRequestPage(p, p.m.invalidEmail));
      if (r === 'rate-limited') return send(res, 429, v.messagePage(p, p.m.tooManyTitle, p.m.tooManyText));
      return send(res, 200, v.accountLinkSentPage(p));
    }
  }
  m = /^\/m\/([\w.-]+)\/(feeds\.opml|import|search|ask)$/.exec(path);
  if (m) {
    const id = verifyToken(config.secret, 'manage', m[1], now);
    const subscriber = id ? getSubscriber(ctx, id) : null;
    if (!subscriber) {
      const p = v.page(config, brand, locale(explicitLang));
      return send(res, 404, v.messagePage(p, p.m.expiredTitle, p.m.manageExpiredText));
    }
    if (method === 'GET' && m[2] === 'search' && allowsDaily(config, subscriber, now)) {
      const p = v.page(config, brand, locale(explicitLang, subscriber.locale), here);
      const q = (url.searchParams.get('q') ?? '').trim().slice(0, QUERY_MAX);
      return send(res, 200, v.searchPage(p, `/m/${m[1]}`, q, searchEntries(ctx, subscriber.id, q)));
    }
    if (method === 'POST' && m[2] === 'ask' && hasAi(ctx, subscriber, 'questions') && subscriber.ai_consent_at !== null) {
      const form = await readForm(req);
      const p = v.page(config, brand, locale(form.get('lang'), subscriber.locale));
      if (!allow(ctx.db, `ask:${subscriber.id}`, 30, HOUR, now)) return send(res, 429, v.messagePage(p, p.m.tooManyTitle, p.m.tooManyText));
      const question = (form.get('question') ?? '').trim().slice(0, QUESTION_MAX);
      const answer = await ask(ctx, subscriber, question);
      return send(res, 200, v.answerPage(p, `/m/${m[1]}`, question, answer, questionsLeft(ctx, subscriber.id)));
    }
    if (method === 'GET' && m[2] === 'feeds.opml') {
      const feeds = listSubscriptions(ctx, subscriber.id).filter((s) => s.status === 'active').map((s) => ({ url: s.feed_url, title: s.feed_title, siteUrl: s.site_url }));
      return send(res, 200, buildOpml(config.serviceName, feeds, now), 'text/x-opml; charset=utf-8', { 'Content-Disposition': 'attachment; filename="feeds.opml"' });
    }
    if (method === 'POST' && m[2] === 'import') {
      const { form, file } = await readUpload(req);
      const p = v.page(config, brand, locale(form.get('lang'), subscriber.locale));
      const urls = cleanFeedUrls((parseOpml(file) ?? []).map((f) => f.url), MAX_SUBSCRIPTIONS_PER_ADDRESS);
      if (urls.length === 0) return send(res, 422, v.messagePage(p, p.m.join.importTitle, p.m.join.importInvalid));
      if (!allowImport(ctx, req)) return send(res, 429, v.messagePage(p, p.m.tooManyTitle, p.m.tooManyText));
      // Slow sites can take minutes: past a few seconds the reader stops waiting, not the import.
      const work = importFeeds(ctx, subscriber.id, urls);
      inBackground(ctx, async () => { await work; });
      const result = await Promise.race([work, new Promise<null>((r) => { setTimeout(() => r(null), IMPORT_WAIT_MS).unref(); })]);
      return send(res, 200, result ? v.importedPage(p, `/m/${m[1]}`, result) : v.messagePage(p, p.m.join.importTitle, p.m.join.importRunning));
    }
  }
  m = /^\/m\/([\w.-]+)$/.exec(path);
  if (m) {
    const id = verifyToken(config.secret, 'manage', m[1], now);
    const subscriber = id ? getSubscriber(ctx, id) : null;
    if (method === 'GET') {
      const p = v.page(config, brand, locale(explicitLang, subscriber?.locale), here);
      if (!subscriber) return send(res, 404, v.messagePage(p, p.m.expiredTitle, p.m.manageExpiredText));
      // Switching language here also switches the language of the emails.
      if (isLocale(explicitLang) && explicitLang !== subscriber.locale) setLocale(ctx, subscriber.id, explicitLang);
      return send(res, 200, v.accountPage(p, path, subscriber.email, listSubscriptions(ctx, subscriber.id), {
        now, watch: readerHasWatch(subscriber, now), planUntil: subscriber.plan_until, result: url.searchParams.get('result'), mailStyle: subscriber.mail_style, alertWords: subscriber.alert_words, search: allowsDaily(config, subscriber, now),
        plan: paidPlan(subscriber, now),
        // Shown past the plan too while something of theirs is kept: they must be able to erase it.
        ai: hasAi(ctx, subscriber) || subscriber.ai_consent_at !== null ? {
          focuses: getFocuses(ctx, subscriber.id), agreed: subscriber.ai_consent_at !== null,
          questionsLeft: hasAi(ctx, subscriber, 'questions') ? questionsLeft(ctx, subscriber.id) : null,
        } : null,
        digest: accountDigest(ctx, p.locale, subscriber, now),
      }));
    }
    if (method === 'POST') {
      const form = await readForm(req);
      const p = v.page(config, brand, locale(form.get('lang'), subscriber?.locale));
      if (!subscriber) return send(res, 404, v.messagePage(p, p.m.expiredTitle, p.m.manageExpiredText));
      const action = form.get('action');
      const subId = Number(form.get('subscription'));
      if (action === 'delete-all') {
        deleteSubscriber(ctx, subscriber.id);
        return send(res, 200, v.messagePage(p, p.m.accountErasedTitle, p.m.accountErasedText));
      }
      const owned = listSubscriptions(ctx, subscriber.id).some((s) => s.id === subId);
      if (owned && action === 'stop') unsubscribe(ctx, subId);
      let result = '';
      if (action === 'schedule') {
        const cadence = form.get('cadence');
        const hour = form.has('hour') ? Number(form.get('hour')) : null;
        const weekday = form.has('day') ? Number(form.get('day')) : null;
        setSchedule(ctx, subscriber.id, isCadence(cadence) ? cadence : null, hour, weekday);
        result = 'saved';
      }
      if (action === 'alerts' && readerHasWatch(subscriber, now)) {
        setAlertWords(ctx, subscriber.id, form.get('words') ?? '');
        result = 'saved';
      }
      // Withdrawing is possible whatever the plan has become.
      if (action === 'focuses' && (hasAi(ctx, subscriber) || form.get('agree') !== '1')) {
        setFocuses(ctx, subscriber.id, form.getAll('focus'), form.get('agree') === '1');
        result = 'saved';
      }
      if (action === 'style') {
        setMailStyle(ctx, subscriber.id, form.get('style'));
        result = 'saved';
      }
      if (owned && readerHasWatch(subscriber, now) && action === 'filters') {
        result = setFilters(ctx, subscriber.id, subId, form.get('include') ?? '', form.get('exclude') ?? '');
      }
      if (owned && readerHasWatch(subscriber, now) && action === 'pause') {
        const choice = form.get('pause') ?? 'keep';
        const days = choice === 'resume' ? 0 : choice === 'open' ? null : [7, 14, 30].includes(Number(choice)) ? Number(choice) : undefined;
        if (days !== undefined) setPause(ctx, subscriber.id, subId, days);
        result = 'saved';
      }
      if (!getSubscriber(ctx, subscriber.id)) return send(res, 200, v.unsubscribedPage(p));
      return redirect(res, `${path}?lang=${p.locale}${result ? `&result=${result}` : ''}`);
    }
  }

  // --- WebSub callbacks: the hub verifies our intent (GET) and announces new content (POST) ---
  m = /^\/websub\/([\w.-]+)$/.exec(path);
  if (m) {
    const feed = feedForCallback(ctx, m[1]);
    if (!feed) return send(res, 404, 'unknown subscription', 'text/plain; charset=utf-8');
    if (method === 'GET') {
      const challenge = verifyIntent(ctx, feed, url.searchParams);
      if (challenge === null) return send(res, 404, 'not confirmed', 'text/plain; charset=utf-8');
      return send(res, 200, challenge, 'text/plain; charset=utf-8');
    }
    if (method === 'POST') {
      const sig = req.headers['x-hub-signature'];
      await notify(ctx, feed, req, Array.isArray(sig) ? sig[0] : sig);
      req.resume();
      // 2xx whatever the outcome: a bad signature is silently ignored, as the specification asks.
      return send(res, 202, '', 'text/plain; charset=utf-8');
    }
  }

  // --- Bounces from the MTA container: the raw message, as received ---
  if (method === 'POST' && path === '/hooks/bounce') {
    if (!authorized(ctx, req)) return send(res, 401, 'unauthorized', 'text/plain; charset=utf-8');
    const raw = await readBody(req, 1024 * 1024).catch(() => null);
    // Too large to be a bounce: accepted and dropped, or the MTA would retry it for days.
    if (raw === null) return send(res, 200, 'ok 0 (too large)', 'text/plain; charset=utf-8', { Connection: 'close' });
    const events = parseBounce(raw, recipientTagger(config.secret));
    for (const ev of events) handleMailEvent(ctx, ev.email, ev.type);
    // Always 200 once authenticated: a message we cannot use must not be retried forever.
    return send(res, 200, `ok ${events.length}`, 'text/plain; charset=utf-8');
  }

  // --- Bounces and complaints from an email provider webhook (generic format) ---
  if (method === 'POST' && path === '/hooks/mail-events') {
    if (!authorized(ctx, req)) return send(res, 401, 'unauthorized', 'text/plain; charset=utf-8');
    const payload = JSON.parse(await readBody(req, 1024 * 1024)) as { events?: { email?: string; type?: string }[] };
    const types: MailEventType[] = ['hard_bounce', 'soft_bounce', 'complaint', 'unsubscribe'];
    for (const ev of payload.events ?? []) {
      if (typeof ev.email === 'string' && types.includes(ev.type as MailEventType)) handleMailEvent(ctx, ev.email, ev.type as MailEventType);
    }
    return send(res, 200, 'ok', 'text/plain; charset=utf-8');
  }

  // --- Publishers' logos, copied here so that readers never load anything from elsewhere ---
  const lm = /^\/logo\/(\d+)-([0-9a-f]{16})$/.exec(path);
  if (method === 'GET' && lm) {
    const logo = logoImage(ctx, Number(lm[1]), lm[2]);
    if (!logo) return send(res, 404, 'not found', 'text/plain; charset=utf-8');
    // The address changes with the image: it can be cached for good.
    return send(res, 200, logo.body, logo.type, { 'Cache-Control': 'public, max-age=31536000, immutable' });
  }

  // --- The operator's own pages, news and what search engines read ---
  if (method === 'GET') {
    const pages = brand.pages ?? NO_PAGES;
    const asset = pages.assets.get(path);
    if (asset) return send(res, 200, asset.body, asset.type, { 'Cache-Control': 'public, max-age=86400' });
    const variants = pages.byPath.get(path);
    if (variants) {
      const p = v.page(config, brand, locale(), here);
      return send(res, 200, v.sitePage(p, pageIn(variants, p.locale, config.defaultLocale)), undefined, { 'Cache-Control': 'public, max-age=300' });
    }
    if (path === '/news') {
      const p = v.page(config, brand, locale(), here);
      const items = newsItems(pages, p.locale, config.defaultLocale);
      if (items.length) return send(res, 200, v.newsPage(p, items), undefined, { 'Cache-Control': 'public, max-age=300' });
    }
    if (path === '/news.xml') {
      const lang = locale();
      const items = newsItems(pages, lang, config.defaultLocale);
      if (items.length) return send(res, 200, newsFeed(config, lang, items), 'application/atom+xml; charset=utf-8', { 'Cache-Control': 'public, max-age=600' });
    }
    if (path === '/robots.txt') {
      return send(res, 200, `User-agent: *\nDisallow: /c/\nDisallow: /u/\nDisallow: /m/\nDisallow: /p/\nDisallow: /websub/\nDisallow: /hooks/\n\nSitemap: ${config.baseUrl}/sitemap.xml\n`, 'text/plain; charset=utf-8', { 'Cache-Control': 'public, max-age=86400' });
    }
    if (path === '/sitemap.xml') return send(res, 200, sitemap(config, brand), 'application/xml; charset=utf-8', { 'Cache-Control': 'public, max-age=3600' });
    const text = (brand.pages ?? NO_PAGES).texts.get(path);
    if (text !== undefined) return send(res, 200, text, 'text/plain; charset=utf-8', { 'Cache-Control': 'public, max-age=3600' });
  }

  const p = v.page(config, brand, locale(), here);
  send(res, 404, v.messagePage(p, p.m.notFoundTitle, p.m.notFoundText));
}

/** How long the account page waits for an import before letting it finish on its own. */
const IMPORT_WAIT_MS = 10_000;

/** An import makes this server read up to a hundred feeds: a few a day per visitor. */
function allowImport(ctx: Ctx, req: Req): boolean {
  return allow(ctx.db, `import-ip:${fingerprint(ctx.config.secret, clientIp(ctx, req))}`, 5, DAY, ctx.now());
}

/** The page of a link that names several feeds. */
async function manyFeedsPage(ctx: Ctx, p: v.Page, urls: string[], error?: string): Promise<string> {
  const { loaded, failed } = await loadMany(ctx, urls);
  const items = [
    ...loaded.map((l) => ({ url: l.url, title: l.feed.title, latest: v.latestEntries(l.feed, 1)[0]?.title ?? null, readable: true })),
    ...failed.map((url) => ({ url, title: '', latest: null, readable: false })),
  ];
  // A publisher's name only when every feed is theirs.
  const pubs = loaded.map((l) => brandingFor(ctx, l));
  const publisher = pubs.length && pubs.every((b) => b && b.domain === pubs[0]?.domain) ? pubs[0] : null;
  return v.manyPage(p, items, { error, publisher });
}

const xml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c] as string);

/** The operator's news as an Atom feed: the service's own news can be followed by email, too. */
function newsFeed(config: Ctx['config'], locale: Locale, items: ReturnType<typeof newsItems>): string {
  const m = v.page(config, { files: new Map(), css: '' }, locale).m;
  const iso = (ms: number) => new Date(ms).toISOString();
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="${locale}" xml:base="${xml(config.baseUrl)}/">
<title>${xml(`${m.newsTitle} — ${config.serviceName}`)}</title>
<id>${xml(`${config.baseUrl}/news.xml?lang=${locale}`)}</id>
<link rel="self" href="${xml(`${config.baseUrl}/news.xml?lang=${locale}`)}"/>
<link rel="alternate" type="text/html" href="${xml(`${config.baseUrl}/news?lang=${locale}`)}"/>
<updated>${iso(items[0].date as number)}</updated>
${items.map((i) => `<entry>
<id>${xml(`${config.baseUrl}${i.path}`)}</id>
<title>${xml(i.title)}</title>
<link rel="alternate" type="text/html" href="${xml(`${config.baseUrl}${i.path}?lang=${locale}`)}"/>
<published>${iso(i.date as number)}</published>
<updated>${iso(i.date as number)}</updated>
${i.description ? `<summary>${xml(i.description)}</summary>\n` : ''}<content type="html">${xml(i.html)}</content>
</entry>`).join('\n')}
</feed>
`;
}

/** Every public page, with its other languages, for search engines. */
/** The operator's own home page (pages/index.<language>.html), else the built-in one. */
function home(p: v.Page): string {
  const variants = (p.brand.pages ?? NO_PAGES).byPath.get('/');
  return variants ? v.sitePage(p, pageIn(variants, p.locale, p.config.defaultLocale)) : v.homePage(p);
}

function sitemap(config: Ctx['config'], brand: Brand): string {
  const pages = brand.pages ?? NO_PAGES;
  const paths = [...new Set(['/', '/publishers', '/import', '/share', '/privacy', '/terms', '/legal', '/robot', ...pages.byPath.keys()])];
  if (newsItems(pages, config.defaultLocale, config.defaultLocale).length) paths.push('/news');
  const at = (path: string, l: string) => `${config.baseUrl}${path}?lang=${l}`;
  return `<?xml version="1.0" encoding="utf-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${paths.flatMap((path) => LOCALES.map((l) => `<url><loc>${xml(at(path, l))}</loc>${LOCALES.map((a) => `<xhtml:link rel="alternate" hreflang="${a}" href="${xml(at(path, a))}"/>`).join('')}</url>`)).join('\n')}
</urlset>
`;
}

/** The reader's digest settings, as the account page shows them. */
function accountDigest(ctx: Ctx, locale: Locale, u: SubscriberRow, now: number): v.AccountDigest {
  const { config } = ctx;
  return {
    cadence: u.cadence,
    hour: u.digest_hour ?? config.digestHour,
    weekday: u.digest_weekday ?? config.digestWeekday,
    description: describeSchedule(config, locale, u, now),
    needsPlan: u.cadence === 'daily' && !allowsDaily(config, u, now),
    upgradeUrl: config.upgradeUrl,
  };
}
