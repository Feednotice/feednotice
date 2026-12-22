// OPML 2.0: the file feed readers exchange subscriptions with. Import takes every outline that
// has a feed address, whatever the folders; export writes one flat list.

import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { normalizeFeedUrl } from './feeds.ts';

export const OPML_MAX_BYTES = 1024 * 1024;

export interface OpmlFeed {
  url: string;
  title: string;
}

const parser = new XMLParser({
  ignoreAttributes: false, attributeNamePrefix: '', parseAttributeValue: false, parseTagValue: false,
  processEntities: true, htmlEntities: false, ignoreDeclaration: true, ignorePiTags: true,
  isArray: (name) => name === 'outline',
});

/** The feeds of an OPML document, without duplicates; null if it is not one. */
export function parseOpml(xml: string): OpmlFeed[] | null {
  const text = xml.replace(/^\ufeff/, '');
  if (/<!ENTITY/i.test(text) || XMLValidator.validate(text) !== true) return null;
  let doc: { opml?: { body?: unknown } };
  try {
    doc = parser.parse(text) as typeof doc;
  } catch {
    return null;
  }
  if (!doc.opml || typeof doc.opml !== 'object') return null;
  const out = new Map<string, OpmlFeed>();
  // A stack, not recursion: folders may be nested deeper than the call stack allows.
  const todo: unknown[] = [doc.opml.body];
  while (todo.length) {
    const node = todo.pop();
    if (!node || typeof node !== 'object') continue;
    const o = node as Record<string, unknown>;
    // Attribute names are written in many ways: xmlUrl, xmlurl, XMLURL.
    const attr = (name: string) => {
      const key = Object.keys(o).find((k) => k.toLowerCase() === name);
      return key && typeof o[key] === 'string' ? (o[key] as string).trim() : '';
    };
    const raw = attr('xmlurl');
    const url = raw ? normalizeFeedUrl(raw) : null;
    if (url && !out.has(url)) out.set(url, { url, title: attr('title') || attr('text') });
    if (Array.isArray(o.outline)) for (const child of o.outline.toReversed()) todo.push(child);
  }
  return [...out.values()];
}

const esc = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
  .replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);

export function buildOpml(title: string, feeds: { url: string; title: string; siteUrl: string | null }[], now: number): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<opml version="2.0">
<head><title>${esc(title)}</title><dateCreated>${new Date(now).toUTCString()}</dateCreated></head>
<body>
${feeds.map((f) => `<outline type="rss" text="${esc(f.title || f.url)}" title="${esc(f.title || f.url)}" xmlUrl="${esc(f.url)}"${f.siteUrl ? ` htmlUrl="${esc(f.siteUrl)}"` : ''}/>`).join('\n')}
</body>
</opml>
`;
}
