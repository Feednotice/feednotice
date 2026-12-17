// Languages of the pages and emails. Each catalog must provide every message of the English one
// (TypeScript checks it). The languages offered are a setting (LOCALES): English and French by
// default, German and Spanish once a native speaker has reviewed them (docs/translations.md).
//
// No cookie: the language comes from an explicit ?lang= parameter, else from Accept-Language.
// A subscriber's language is stored at subscription time and used for all their emails and
// for the pages reached from them.

import { en, type Messages } from './en.ts';
import { fr } from './fr.ts';
import { de } from './de.ts';
import { es } from './es.ts';

export type { Messages };

/** Every language with a catalog, offered or not. */
export const ALL_LOCALES = ['en', 'fr', 'de', 'es'] as const;
export type Locale = (typeof ALL_LOCALES)[number];

/** Offered when LOCALES is not set: the reviewed catalogs. */
export const DEFAULT_LOCALES: readonly Locale[] = ['en', 'fr'];

/**
 * The languages offered: chosen by the browser or ?lang=, in the language switcher, the
 * sitemap and the publishers' form. Set once at start-up by loadConfig (offerLocales).
 */
export let LOCALES: readonly Locale[] = DEFAULT_LOCALES;

/** Sets the languages offered, in the order given; English is always among them. */
export function offerLocales(list: readonly Locale[]): void {
  LOCALES = list.includes('en') ? [...list] : ['en', ...list];
}

/** Whether a catalog exists for this value, offered or not (a stored subscriber's language). */
export function hasCatalog(v: unknown): v is Locale {
  return typeof v === 'string' && (ALL_LOCALES as readonly string[]).includes(v);
}

const CATALOGS: Record<Locale, Messages> = { en, fr, de, es };

/** BCP 47 tag for dates and numbers. */
export const INTL_TAGS: Record<Locale, string> = { en: 'en-GB', fr: 'fr-FR', de: 'de-DE', es: 'es-ES' };

/** Whether this is one of the languages offered. */
export function isLocale(v: unknown): v is Locale {
  return typeof v === 'string' && (LOCALES as readonly string[]).includes(v);
}

export function messages(locale: Locale): Messages {
  return CATALOGS[locale];
}

/** Explicit choice first, then the browser's preferences, then the service default. */
export function negotiate(explicit: string | null | undefined, acceptLanguage: string | undefined, fallback: Locale): Locale {
  if (isLocale(explicit)) return explicit;
  if (acceptLanguage) {
    const ranked = acceptLanguage.split(',')
      .map((part) => {
        const [tag, ...params] = part.trim().split(';');
        const q = params.map((p) => /^\s*q=([\d.]+)/.exec(p)?.[1]).find(Boolean);
        return { lang: tag.toLowerCase().split('-')[0], q: q === undefined ? 1 : Number(q) };
      })
      .filter((x) => x.lang && x.q > 0)
      .sort((a, b) => b.q - a.q);
    for (const { lang } of ranked) if (isLocale(lang)) return lang;
  }
  return fallback;
}

const dateFormats = new Map<string, Intl.DateTimeFormat>();

export function formatDate(locale: Locale, timeZone: string, ms: number | Date | null): string {
  if (ms === null) return '';
  const key = `${locale}|${timeZone}`;
  let f = dateFormats.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(INTL_TAGS[locale], { dateStyle: 'long', timeZone });
    dateFormats.set(key, f);
  }
  return f.format(ms instanceof Date ? ms : new Date(ms));
}
