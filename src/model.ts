// Row types read from the database.

import type { Locale } from './i18n/index.ts';
import type { MailStyle } from './mail/design.ts';

/** How often a reader gets their digest: one email per period, gathering all their feeds. */
export type Cadence = 'daily' | 'weekly' | 'monthly';
export const CADENCES: Cadence[] = ['daily', 'weekly', 'monthly'];

export interface FeedRow {
  id: number;
  url: string;
  title: string;
  site_url: string | null;
  hub_url: string | null;
  self_url: string | null;
  websub_expires_at: number | null;
  websub_requested_at: number | null;
  etag: string | null;
  last_modified: string | null;
  body_hash: string | null;
  created_at: number;
  last_fetched_at: number | null;
  last_success_at: number | null;
  next_fetch_at: number;
  error_count: number;
  last_error: string | null;
  status: 'active' | 'dead';
  dead_at: number | null;
  /** Set by the operator: every reader of this feed may get it daily (see src/schedule.ts). */
  sponsored: number;
  /** Host that served the feed at its last full reading, redirects followed. */
  served_host: string | null;
  /** The operator keeps this feed away from the AI provider. */
  ai_excluded: number;
  /** Its server sends "tdm-reservation: 1" (text and data mining rights reserved). */
  tdm_reserved: number;
}

export interface EntryRow {
  id: number;
  feed_id: number;
  guid: string | null;
  link: string | null;
  title: string;
  summary: string;
  published_at: number | null;
  first_seen_at: number;
}

export interface SubscriptionRow {
  id: number;
  subscriber_id: number;
  feed_id: number;
  status: 'pending' | 'active';
  created_at: number;
  confirmed_at: number | null;
  /** When this subscription's entries last went out in a digest. */
  last_digest_at: number | null;
  // The columns cadence, digest_hour and digest_weekday are unused since schema 8: the
  // schedule belongs to the reader (SubscriberRow).
  dead_notice_at: number | null;
  /** Watch plan (src/watch.ts): comma-separated words or phrases; empty = no filter. */
  include_words: string;
  exclude_words: string;
  paused_from: number | null;
  paused_until: number | null;
  /** The request for several feeds it came with (src/many.ts). */
  request_id: number | null;
}

export interface SubscriberRow {
  id: number;
  email: string;
  locale: Locale;
  created_at: number;
  status: 'active' | 'suspended';
  /** Readers' plans: daily digests (daily); alerts, filters and pauses too (watch); AI briefings too (focus); questions too (questions). */
  plan: 'free' | 'daily' | 'watch' | 'focus' | 'questions';
  /** End of the plan (ms); null: no end. */
  plan_until: number | null;
  /** The reader's choice; their plan may give them less often (src/schedule.ts). */
  cadence: Cadence;
  /** Digest hour (0–23) and weekly day (1 = Monday … 7); NULL = service defaults. */
  digest_hour: number | null;
  digest_weekday: number | null;
  /** Watch plan: an entry with one of these words is sent at once (src/alerts.ts). */
  alert_words: string;
  /** How their emails look (src/mail/design.ts). */
  mail_style: MailStyle;
  /** When they agreed to their focuses and questions being sent to the AI provider (src/ai/). */
  ai_consent_at: number | null;
  /** Not before this time is anything due for this reader: a hint, never a promise. */
  next_digest_at: number;
}
