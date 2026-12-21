// Example emails shown on the site: a reader choosing a style, a publisher checking their look.
// Made-up feeds, rendered by the code that writes the real emails; links lead nowhere, and
// images are shown inline.

import type { Config } from '../config.ts';
import { messages, type Locale } from '../i18n/index.ts';
import type { MailBranding, MailStyle } from '../mail/design.ts';
import type { OutgoingMail } from '../mail/mailer.ts';
import { renderConfirmationMail, renderMergedDigestMail } from '../mail/render.ts';
import type { EntryRow, FeedRow } from '../model.ts';

const DAY = 86_400_000;

/** `branding` applies to the first feed, which then takes the publisher's name. */
function sampleDigest(config: Config, locale: Locale, style: MailStyle, branding: MailBranding | null, now: number): OutgoingMail {
  const sections = messages(locale).mailSample.map((s, i) => {
    const site = `https://example.org/${i + 1}`;
    const title = i === 0 && branding ? branding.name : s.title;
    return {
      subscriptionId: 0,
      feed: { id: i + 1, title, url: `${site}/feed.xml`, site_url: site } as FeedRow,
      entries: s.items.map((e, j) => ({ id: j, title: e.title, summary: e.summary, link: `${site}/${j}`, published_at: now - (j + 1) * DAY }) as EntryRow),
      branding: i === 0 ? branding : null,
    };
  });
  return renderMergedDigestMail(config, locale, sections, 'reader@example.org', 0, 'weekly', null, style);
}

function sampleConfirmation(config: Config, locale: Locale, branding: MailBranding | null, welcome: string): OutgoingMail {
  const msg = messages(locale);
  const name = branding?.name ?? msg.mailSample[0].title;
  const feed = { id: 1, title: name, url: 'https://example.org/feed.xml', site_url: 'https://example.org' } as FeedRow;
  return renderConfirmationMail(config, locale, feed, 'reader@example.org', `${config.baseUrl}/c/…`, msg.cadence.weekly,
    welcome.trim() ? { name, text: welcome } : null, { branding });
}

function asPage(mail: OutgoingMail): { body: string; type: string } {
  if (!mail.html) return { body: mail.text.replace(/https?:\/\/\S*\/u\/\S+/g, (u) => `${u.slice(0, u.indexOf('/u/'))}/u/…`), type: 'text/plain; charset=utf-8' };
  // The unsubscribe links of an example must do nothing.
  let body = mail.html.replace(/ href="[^"]*"/g, ' href="#"');
  for (const a of mail.attachments ?? []) body = body.replaceAll(`cid:${a.cid}`, `data:${a.type};base64,${a.body.toString('base64')}`);
  return { body, type: 'text/html; charset=utf-8' };
}

export function digestPreview(config: Config, locale: Locale, style: MailStyle, branding: MailBranding | null, now: number): { body: string; type: string } {
  return asPage(sampleDigest(config, locale, style, branding, now));
}

export function confirmationPreview(config: Config, locale: Locale, branding: MailBranding | null, welcome: string): { body: string; type: string } {
  return asPage(sampleConfirmation(config, locale, branding, welcome));
}

/** Emails carry inline styles and images: allowed on these pages only, and nothing else. */
export const PREVIEW_HEADERS = {
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
  'X-Robots-Tag': 'noindex',
};
