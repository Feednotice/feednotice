// Languages: negotiation, dates, and every catalog actually translated and rendering.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CADENCES, type FeedRow } from '../src/model.ts';
import { ALL_LOCALES, DEFAULT_LOCALES, formatDate, LOCALES, messages, negotiate, offerLocales } from '../src/i18n/index.ts';
import { loadConfig } from '../src/config.ts';
import { renderCeilingMail, renderConfirmationMail, renderDigestMail, renderMergedDigestMail } from '../src/mail/render.ts';
import { NO_BRAND } from '../src/web/brand.ts';
import { homePage, page } from '../src/web/views.ts';
import { makeCtx } from './helpers.ts';

/** Every plain string of a catalog, by its path. */
function leaves(o: unknown, path = ''): Map<string, string> {
  const out = new Map<string, string>();
  if (typeof o === 'string') out.set(path, o);
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) for (const [p, s] of leaves(v, `${path}.${k}`)) out.set(p, s);
  return out;
}

describe('languages', () => {
  it('follows the browser, region subtags included', () => {
    offerLocales(ALL_LOCALES);
    try {
      assert.equal(negotiate(null, 'de-DE,de;q=0.9,en;q=0.8', 'en'), 'de');
      assert.equal(negotiate(null, 'es-MX,es;q=0.9', 'en'), 'es');
      assert.equal(negotiate(null, 'it-IT,it;q=0.9', 'fr'), 'fr');
      assert.equal(negotiate('es', 'de-DE', 'en'), 'es');
    } finally {
      offerLocales(DEFAULT_LOCALES);
    }
  });

  it('offers English and French unless LOCALES says otherwise', () => {
    try {
      assert.deepEqual(loadConfig({}).locales, ['en', 'fr']);
      assert.deepEqual(LOCALES, ['en', 'fr']);
      assert.equal(negotiate(null, 'de-DE,de;q=0.9,en;q=0.8', 'en'), 'en', 'German is not offered');
      assert.equal(negotiate('es', 'fr-FR', 'en'), 'fr', 'an explicit ?lang=es is ignored');
      assert.deepEqual(loadConfig({ LOCALES: 'fr, de' }).locales, ['en', 'fr', 'de'], 'English is always offered');
      assert.equal(negotiate(null, 'de-DE', 'en'), 'de');
      assert.throws(() => loadConfig({ LOCALES: 'en,it' }), /no catalog for it/);
    } finally {
      offerLocales(DEFAULT_LOCALES);
    }
  });

  it('writes dates the local way', () => {
    const d = Date.UTC(2026, 10, 15, 12);
    assert.equal(formatDate('de', 'Europe/Berlin', d), '15. November 2026');
    assert.equal(formatDate('es', 'Europe/Madrid', d), '15 de noviembre de 2026');
    assert.equal(formatDate('fr', 'Europe/Paris', d), '15 novembre 2026');
  });

  for (const locale of ALL_LOCALES.filter((l) => l !== 'en')) {
    it(`${locale}: translated, not copied from English`, () => {
      const en = leaves(messages('en'));
      const same = [...leaves(messages(locale))].filter(([p, s]) => s.length > 12 && en.get(p) === s).map(([p]) => p);
      assert.ok(same.length <= 3, `${locale} strings identical to English: ${same.join(', ')}`);
    });
  }

  for (const locale of ALL_LOCALES) {
    it(`${locale}: home page and confirmation email render`, () => {
      const { config } = makeCtx();
      const html = homePage(page(config, NO_BRAND, locale, '/'));
      assert.match(html, new RegExp(`<html lang="${locale}"`));
      assert.doesNotMatch(html, /undefined|\[object |NaN/);
      const feed = { id: 1, url: 'https://blog.example/feed.xml', title: 'Blog', site_url: 'https://blog.example/' } as unknown as FeedRow;
      const m = messages(locale);
      for (const cadence of CADENCES) {
        const mail = renderConfirmationMail(config, locale, feed, 'a@example.org', 'https://service.test/c/x', m.cadence[cadence]);
        assert.doesNotMatch(mail.subject + mail.text + (mail.html ?? ''), /undefined|\[object |NaN/);
        assert.match(mail.text, /https:\/\/service\.test\/c\/x/);
        // A digest with every optional part: a plan notice, "N more on", several feeds.
        const entries = Array.from({ length: 12 }, (_, i) => ({ id: i, feed_id: 1, guid: null, link: `https://blog.example/${i}`, title: `T${i}`, summary: 'S', published_at: null, first_seen_at: 0 }));
        const digest = renderMergedDigestMail(config, locale, [{ subscriptionId: 1, feed, entries }, { subscriptionId: 2, feed, entries: entries.slice(0, 1) }], 'a@example.org', 1, cadence,
          { kind: 'trial-ends', at: Date.UTC(2026, 9, 1), then: 'weekly', url: 'https://service.test/pricing' });
        assert.doesNotMatch(digest.subject + digest.text + (digest.html ?? ''), /undefined|\[object |NaN/);
        assert.match(digest.text, /https:\/\/service\.test\/pricing/);
        const single = renderDigestMail(config, locale, feed, entries, 'a@example.org', 1, cadence, { kind: 'daily-needs-plan', then: 'monthly', url: '' });
        assert.doesNotMatch(single.subject + single.text + (single.html ?? ''), /undefined|\[object |NaN/);
      }
      const ceiling = renderCeilingMail(config, locale, 'p@example.org', { plan: m.planNames.pro, subscribers: 12_000, ceiling: 10_000 });
      assert.doesNotMatch(ceiling.subject + ceiling.text, /undefined|\[object |NaN/);
    });
  }
});
