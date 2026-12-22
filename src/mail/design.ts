// The look of the emails. Mail apps are not browsers: layout is made of tables, everything
// essential is an inline style, and the <style> block only adds what an app may ignore (dark
// mode, narrow screens). Nothing is ever loaded from a server: the only images are publishers'
// logos, carried inside the email itself. No pixel, no script, no web font.

import type { Locale } from '../i18n/index.ts';
import type { MailAttachment } from './mailer.ts';

/** How a reader wants their emails (account page). */
export type MailStyle = 'classic' | 'compact' | 'large' | 'text';
export const MAIL_STYLES: readonly MailStyle[] = ['classic', 'compact', 'large', 'text'];

export function isMailStyle(v: unknown): v is MailStyle {
  return typeof v === 'string' && (MAIL_STYLES as readonly string[]).includes(v);
}

/** Fonts a publisher may choose: only ones already on readers' devices. */
export const MAIL_FONTS = {
  serif: "Georgia,'Times New Roman',serif",
  sans: 'Helvetica,Arial,sans-serif',
  humanist: "'Trebuchet MS',Verdana,sans-serif",
  mono: "'Courier New',Courier,monospace",
} as const;
export type MailFont = keyof typeof MAIL_FONTS;

export function isMailFont(v: unknown): v is MailFont {
  return typeof v === 'string' && Object.hasOwn(MAIL_FONTS, v);
}

/** A publisher's look on their own section and confirmation emails (paid plans). */
export interface MailBranding {
  name: string;
  /** #rrggbb, or '' for the service's colour. */
  color: string;
  font: MailFont;
  tagline: string;
  logo: { type: string; body: Buffer; hash: string; width: number; height: number } | null;
}

/** Logos heavier than this stay out of emails (they are sent with every one of them). */
export const MAIL_LOGO_MAX_BYTES = 40 * 1024;
/** …and all the logos of one email together. */
const MAIL_LOGOS_MAX_BYTES = 120 * 1024;
const LOGO_BOX = { width: 150, height: 40 };

const INK = '#1d1d1b';
const SOFT = '#5b5b57';
const CARD = '#ffffff';
const DARK_CARD = '#202324';
const SERIF = MAIL_FONTS.serif;
const SANS = MAIL_FONTS.sans;

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}

// --- Colours: whatever is chosen, text stays readable (WCAG contrast 4.5) ---

export function isColor(v: unknown): v is string {
  return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
}

function channels(hex: string): number[] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((c) => {
    const x = c / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** White or black text, whichever reads better on this background. */
export function textOn(background: string): string {
  return contrast('#ffffff', background) >= contrast('#000000', background) ? '#ffffff' : '#000000';
}

/** The colour itself if it reads well on the background, else the same darkened or lightened until it does. */
export function readable(color: string, background: string): string {
  const target = luminance(background) > 0.5 ? 0 : 255;
  for (let step = 0; step <= 20; step++) {
    const c = `#${channels(color).map((v) => Math.round(v + (target - v) * step / 20).toString(16).padStart(2, '0')).join('')}`;
    if (contrast(c, background) >= 4.5) return c;
  }
  return target ? '#ffffff' : '#000000';
}

// --- Images ---

/** Width and height of a PNG or JPEG; null for anything else (WebP: Outlook cannot show it). */
export function imageSize(b: Buffer): { width: number; height: number } | null {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) {
    return positive(b.readUInt32BE(16), b.readUInt32BE(20));
  }
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1];
    if (marker === 0xff) { i++; continue; }
    // SOF0–SOF15 hold the size, except DHT (c4), JPG (c8) and DAC (cc).
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return positive(b.readUInt16BE(i + 7), b.readUInt16BE(i + 5));
    const length = b.readUInt16BE(i + 2);
    if (length < 2) return null;
    i += 2 + length;
  }
  return null;
}

function positive(width: number, height: number): { width: number; height: number } | null {
  return width > 0 && height > 0 ? { width, height } : null;
}

/** The images one email carries: each logo once, within the total allowed. */
export class Images {
  readonly attachments: MailAttachment[] = [];
  private total = 0;

  /** An <img> for the logo, or '' when it does not fit. Its size is explicit: Outlook ignores max-width. */
  logo(b: MailBranding): string {
    if (!b.logo) return '';
    const cid = `logo-${b.logo.hash}@feednotice`;
    if (!this.attachments.some((a) => a.cid === cid)) {
      if (this.total + b.logo.body.length > MAIL_LOGOS_MAX_BYTES) return '';
      this.total += b.logo.body.length;
      this.attachments.push({ cid, type: b.logo.type, body: b.logo.body, filename: `logo.${b.logo.type === 'image/png' ? 'png' : 'jpg'}` });
    }
    const scale = Math.min(LOGO_BOX.width / b.logo.width, LOGO_BOX.height / b.logo.height, 1);
    const [w, h] = [b.logo.width, b.logo.height].map((v) => Math.max(1, Math.round(v * scale)));
    return `<img src="cid:${cid}" alt="" width="${w}" height="${h}" style="display:block;border:0">`;
  }
}

// --- Building blocks ---

/** What changes from one style to the next. Plain text has no HTML at all. */
export interface Sizes { body: number; title: number; small: number; gap: number }
export function sizes(style: MailStyle): Sizes {
  if (style === 'large') return { body: 20, title: 23, small: 17, gap: 34 };
  if (style === 'compact') return { body: 15, title: 16, small: 13, gap: 12 };
  return { body: 16, title: 18, small: 14, gap: 26 };
}

export interface PageOptions {
  locale: Locale;
  service: string;
  /** The operator's colour (MAIL_COLOR). */
  color: string;
  style: MailStyle;
  /** Shown by mail apps next to the subject, in the list of messages. */
  preheader?: string;
}

/** The whole email: the service's name, a card, and a footer under it. */
export function mailPage(o: PageOptions, body: string, footer: string): string {
  const s = sizes(o.style);
  const accent = readable(o.color, CARD);
  return `<!doctype html>
<html lang="${o.locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<style>
:root{color-scheme:light dark}
@media (max-width:480px){.card{padding:20px 18px!important}.bg{padding:12px 6px!important}}
@media (prefers-color-scheme:dark){
.bg{background:#17191a!important}.card{background:${DARK_CARD}!important}
.ink{color:#ecebe6!important}.soft{color:#a9a8a2!important}.rule{border-color:#43474a!important}.note{background:#2d3133!important}
.link{color:${readable(o.color, DARK_CARD)}!important}}
</style></head>
<body class="bg" style="margin:0;padding:0;background:#f4f2ec">
${o.preheader ? `<div style="display:none;max-height:0;overflow:hidden">${esc(o.preheader)}</div>\n` : ''}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="bg" align="center" style="padding:24px 12px;background:#f4f2ec">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;text-align:left">
<tr><td class="link" style="padding:0 4px 10px;font:bold 14px ${SANS};color:${accent}">${esc(o.service)}</td></tr>
<tr><td class="card ink" style="padding:28px 32px;background:${CARD};border-top:4px solid ${o.color};font:${s.body}px/1.55 ${SERIF};color:${INK}">
${body}
</td></tr>
<tr><td class="soft" style="padding:16px 4px;font:${Math.max(13, s.small - 1)}px/1.6 ${SANS};color:${SOFT}">
${footer}
</td></tr></table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body></html>`;
}

export function heading(text: string, style: MailStyle): string {
  return `<h1 class="ink" style="margin:0 0 4px;font:bold ${style === 'large' ? 30 : style === 'compact' ? 21 : 25}px/1.25 ${SERIF};color:${INK}">${esc(text)}</h1>`;
}

export function subheading(text: string, level: 2 | 3, style: MailStyle): string {
  const s = sizes(style);
  return `<h${level} class="ink" style="margin:${level === 2 ? 0 : 12}px 0 2px;font:bold ${level === 2 ? s.title + 1 : s.body}px/1.35 ${SERIF};color:${INK}">${esc(text)}</h${level}>`;
}

export function soft(html: string, style: MailStyle, margin = '0 0 8px'): string {
  return `<p class="soft" style="margin:${margin};font:${sizes(style).small}px/1.5 ${SANS};color:${SOFT}">${html}</p>`;
}

export function link(href: string, label: string, color: string): string {
  return `<a class="link" href="${esc(href)}" style="color:${readable(color, CARD)}">${esc(label)}</a>`;
}

export function note(html: string): string {
  return `<p class="note" style="margin:16px 0;padding:10px 14px;background:#f3f1ea;font:15px/1.5 ${SANS}">${html}</p>`;
}

export function button(href: string, label: string, color: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0 10px"><tr><td bgcolor="${color}" style="background:${color};border-radius:5px">
<a href="${esc(href)}" style="display:inline-block;padding:12px 26px;font:bold 16px ${SANS};color:${textOn(color)};text-decoration:none">${esc(label)}</a></td></tr></table>`;
}

/** Text with blank lines between paragraphs. */
export function paragraphs(text: string, size = ''): string {
  return text.split(/\n{2,}/).map((p) => `<p style="margin:6px 0 0${size}">${esc(p).replace(/\n/g, '<br>')}</p>`).join('\n');
}

/**
 * The name of a feed above its entries: a plain rule, or the publisher's band. The logo always
 * sits on white: most are drawn for a light background, and dark mode must not hide them.
 */
export function sectionHeader(title: string, style: MailStyle, color: string, branding: MailBranding | null, images: Images): string {
  const top = style === 'compact' ? 22 : 34;
  const size = style === 'large' ? 24 : style === 'compact' ? 17 : 20;
  if (!branding) {
    return `<h2 class="ink rule" style="margin:${top}px 0 0;padding:0 0 6px;border-bottom:2px solid #d9d6cc;font:bold ${size}px/1.3 ${SERIF};color:${INK}">${esc(title)}</h2>`;
  }
  const band = branding.color || color;
  const ink = textOn(band);
  const img = style === 'compact' ? '' : images.logo(branding);
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:${top}px 0 0"><tr>
${img ? `<td width="1" bgcolor="#ffffff" style="padding:8px 12px;background:#ffffff;border:1px solid ${band}">${img}</td>\n` : ''}<td bgcolor="${band}" style="padding:${style === 'compact' ? 7 : 11}px 14px;background:${band};color:${ink}">
<h2 style="margin:0;font:bold ${size}px/1.3 ${MAIL_FONTS[branding.font]};color:${ink}">${esc(title)}</h2>${branding.tagline && style !== 'compact' ? `\n<p style="margin:2px 0 0;font:14px/1.4 ${MAIL_FONTS[branding.font]};color:${ink}">${esc(branding.tagline)}</p>` : ''}
</td></tr></table>`;
}

export interface MailItem { title: string; link: string; date: string; summary: string }

/** One entry. `level` is its heading level: 2 in a single-feed digest, 3 under a feed's name. */
export function item(i: MailItem, style: MailStyle, color: string, font: MailFont, level: 2 | 3): string {
  const s = sizes(style);
  const family = MAIL_FONTS[font];
  return `<h${level} style="margin:${s.gap}px 0 0;font:bold ${s.title}px/1.35 ${family}"><a class="link" href="${esc(i.link)}" style="color:${readable(color, CARD)};text-decoration:none">${esc(i.title)}</a></h${level}>
${i.date ? soft(esc(i.date), style, '2px 0 0') : ''}${i.summary ? `\n${paragraphs(i.summary, font === 'serif' ? '' : `;font-family:${family}`)}` : ''}`;
}

/**
 * The service's short letters (confirm, sign-in links…): their text is the reference, this
 * gives it the same look. Lines indented by two spaces are set apart; the main link becomes a
 * button, followed by its address in full. Only links to this service are made clickable: text
 * from a feed or a publisher stays text.
 */
export function letter(o: PageOptions, title: string, text: string, action: { url: string; label: string } | null, baseUrl: string, header = ''): string {
  const [main, ...rest] = text.split(/^-- ?$/m);
  const own = new RegExp(`${baseUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:/[^\\s<>"]*)?(?=[.,)]?(?:\\s|$))`, 'g');
  const linked = (s: string) => {
    let out = '';
    let pos = 0;
    for (const m of s.matchAll(own)) {
      out += esc(s.slice(pos, m.index)) + link(m[0], m[0].replace(/^https?:\/\//, ''), o.color);
      pos = m.index + m[0].length;
    }
    return out + esc(s.slice(pos));
  };
  const body = main.trim().split(/\n{2,}/).map((p) => {
    if (action && p.trim() === action.url) {
      return `${button(action.url, action.label, o.color)}\n${soft(`<span style="word-break:break-all">${esc(action.url)}</span>`, o.style, '0 0 14px')}`;
    }
    const lines = p.split('\n');
    if (lines.every((l) => l.startsWith('  '))) {
      return `<p class="rule" style="margin:14px 0;padding:2px 0 2px 14px;border-left:3px solid #d9d6cc;word-break:break-word">${lines.map((l) => esc(l.trim())).join('<br>')}</p>`;
    }
    return `<p style="margin:14px 0">${linked(lines.join(' '))}</p>`;
  }).join('\n');
  const footer = rest.join('').trim().split('\n').map(linked).join('<br>\n');
  return mailPage(o, `${header}${header ? '<div style="height:20px;line-height:20px">&nbsp;</div>\n' : ''}${heading(title, o.style)}\n${body}`, footer);
}
