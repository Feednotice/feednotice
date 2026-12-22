// SQLite schema. The only personal data: subscribers.email.
// Timestamps are milliseconds since the Unix epoch (UTC).

import { DatabaseSync, type StatementSync } from 'node:sqlite';

export type Db = DatabaseSync;

// Version 1 is the initial schema; each later version is a migration below. A database is
// brought up to date at start, one migration at a time, each in its own transaction.
const SCHEMA = `
CREATE TABLE feeds (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  url             TEXT NOT NULL UNIQUE,
  title           TEXT NOT NULL DEFAULT '',
  site_url        TEXT,
  hub_url         TEXT,
  etag            TEXT,
  last_modified   TEXT,
  body_hash       TEXT,
  created_at      INTEGER NOT NULL,
  last_fetched_at INTEGER,
  last_success_at INTEGER,
  next_fetch_at   INTEGER NOT NULL DEFAULT 0,
  error_count     INTEGER NOT NULL DEFAULT 0,
  last_error      TEXT,
  status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'dead'))
);

-- An entry seen at least once in a feed. Never forgotten while the feed is followed:
-- this memory is what prevents resending a republished entry.
CREATE TABLE entries (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  feed_id         INTEGER NOT NULL REFERENCES feeds(id) ON DELETE CASCADE,
  guid            TEXT,
  link            TEXT,
  title           TEXT NOT NULL,
  summary         TEXT NOT NULL,
  published_at    INTEGER,
  link_title_hash TEXT NOT NULL,
  content_hash    TEXT NOT NULL,
  first_seen_at   INTEGER NOT NULL,
  in_feed         INTEGER NOT NULL DEFAULT 1,
  -- seen on the feed's first read: part of the backlog, never sent
  baseline        INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX entries_feed_seen ON entries(feed_id, first_seen_at);
CREATE INDEX entries_feed_in ON entries(feed_id, in_feed);

-- Deduplication keys: an entry may collect several (when the feed rewrites its identifiers).
CREATE TABLE entry_keys (
  feed_id  INTEGER NOT NULL REFERENCES feeds(id) ON DELETE CASCADE,
  key      TEXT NOT NULL,
  entry_id INTEGER NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  PRIMARY KEY (feed_id, key)
) WITHOUT ROWID;

CREATE TABLE subscribers (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  email            TEXT NOT NULL UNIQUE,
  created_at       INTEGER NOT NULL,
  -- language of the pages and emails, chosen at subscription time
  locale           TEXT NOT NULL DEFAULT 'en',
  status           TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  suspended_at     INTEGER,
  suspended_reason TEXT
);

CREATE TABLE subscriptions (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  subscriber_id  INTEGER NOT NULL REFERENCES subscribers(id) ON DELETE CASCADE,
  feed_id        INTEGER NOT NULL REFERENCES feeds(id) ON DELETE CASCADE,
  cadence        TEXT NOT NULL CHECK (cadence IN ('immediate', 'daily', 'weekly')),
  status         TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active')),
  created_at     INTEGER NOT NULL,
  confirmed_at   INTEGER,
  last_digest_at INTEGER,
  -- subscriber's own settings; NULL = service defaults
  digest_hour    INTEGER CHECK (digest_hour BETWEEN 0 AND 23),
  digest_weekday INTEGER CHECK (digest_weekday BETWEEN 1 AND 7),
  UNIQUE (subscriber_id, feed_id)
);
CREATE INDEX subscriptions_feed ON subscriptions(feed_id, status, cadence);

-- What was sent (or is being sent): the "never twice" guarantee.
CREATE TABLE deliveries (
  subscription_id INTEGER NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  entry_id        INTEGER NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  status          TEXT NOT NULL CHECK (status IN ('sending', 'sent', 'failed')),
  attempts        INTEGER NOT NULL DEFAULT 0,
  updated_at      INTEGER NOT NULL,
  PRIMARY KEY (subscription_id, entry_id)
) WITHOUT ROWID;

-- Addresses that complained: only an HMAC fingerprint is kept, so they are never written to again.
CREATE TABLE suppressions (
  email_hash TEXT PRIMARY KEY,
  reason     TEXT NOT NULL,
  created_at INTEGER NOT NULL
) WITHOUT ROWID;

-- Locks: one read-and-send cycle at a time, even with several processes.
CREATE TABLE locks (
  name        TEXT PRIMARY KEY,
  holder      TEXT NOT NULL,
  expires_at  INTEGER NOT NULL
) WITHOUT ROWID;

-- Rate-limit counters (keys are fingerprints of IP or email addresses, never cleartext).
CREATE TABLE rate_limits (
  key          TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  count        INTEGER NOT NULL,
  PRIMARY KEY (key, window_start)
) WITHOUT ROWID;
`;

/** A migration; one that rebuilds a table others refer to runs with foreign keys off. */
type Migration = string | { foreignKeysOff: true; sql: string };

const MIGRATIONS: Migration[] = [
  // 2: WebSub subscriptions, and publisher accounts with verified domains.
  `
  ALTER TABLE feeds ADD COLUMN self_url TEXT;
  ALTER TABLE feeds ADD COLUMN websub_expires_at INTEGER;
  ALTER TABLE feeds ADD COLUMN websub_requested_at INTEGER;

  CREATE TABLE publishers (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    -- personal data: the publisher's contact address (see docs/privacy.md)
    email        TEXT NOT NULL UNIQUE,
    name         TEXT NOT NULL DEFAULT '',
    welcome_text TEXT NOT NULL DEFAULT '',
    plan         TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro', 'business')),
    locale       TEXT NOT NULL DEFAULT 'en',
    created_at   INTEGER NOT NULL
  );

  CREATE TABLE publisher_domains (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    publisher_id INTEGER NOT NULL REFERENCES publishers(id) ON DELETE CASCADE,
    domain       TEXT NOT NULL,
    token        TEXT NOT NULL,
    verified_at  INTEGER,
    method       TEXT CHECK (method IN ('file', 'dns')),
    checked_at   INTEGER,
    failures     INTEGER NOT NULL DEFAULT 0,
    created_at   INTEGER NOT NULL,
    UNIQUE (publisher_id, domain)
  );
  CREATE INDEX publisher_domains_verified ON publisher_domains(domain, verified_at);
  `,
  // 3: dead feeds (subscribers told once), operator counters, publisher terms acceptance.
  `
  ALTER TABLE feeds ADD COLUMN dead_at INTEGER;
  ALTER TABLE subscriptions ADD COLUMN dead_notice_at INTEGER;
  ALTER TABLE publishers ADD COLUMN terms_version INTEGER;
  ALTER TABLE publishers ADD COLUMN terms_accepted_at INTEGER;
  UPDATE feeds SET dead_at = COALESCE(last_fetched_at, created_at) WHERE status = 'dead';

  -- Daily counters for the operator (sent, bounces, complaints…): numbers only, no address.
  CREATE TABLE stats_daily (
    day TEXT NOT NULL,
    key TEXT NOT NULL,
    n   INTEGER NOT NULL,
    PRIMARY KEY (day, key)
  ) WITHOUT ROWID;

  -- Small internal state (last report sent, last alert…).
  CREATE TABLE state (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  ) WITHOUT ROWID;
  `,
  // 4: indexes found missing by the load test (scripts/bench.ts). Deleting a feed's entries
  // looked up entry_keys and deliveries by entry without an index: minutes instead of
  // milliseconds. The last two serve the immediate pass (new entries, failed sends).
  `
  CREATE INDEX entry_keys_entry ON entry_keys(entry_id);
  CREATE INDEX deliveries_entry ON deliveries(entry_id);
  CREATE INDEX deliveries_updated ON deliveries(updated_at);
  CREATE INDEX deliveries_failed ON deliveries(updated_at) WHERE status = 'failed';
  CREATE INDEX entries_seen ON entries(first_seen_at) WHERE baseline = 0;
  `,
  // 5: feeds and domains the operator blocked (src/blocks.ts).
  `
  CREATE TABLE blocked_feeds (
    pattern    TEXT PRIMARY KEY,
    kind       TEXT NOT NULL CHECK (kind IN ('feed', 'domain')),
    reason     TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
  ) WITHOUT ROWID;
  `,
  // 6: publisher plans with an end date, logos, and weekly confirmations and departures per feed.
  `
  ALTER TABLE publishers ADD COLUMN plan_until INTEGER;
  ALTER TABLE publishers ADD COLUMN logo_url TEXT NOT NULL DEFAULT '';

  CREATE TABLE publisher_logos (
    publisher_id INTEGER PRIMARY KEY REFERENCES publishers(id) ON DELETE CASCADE,
    type         TEXT NOT NULL,
    body         BLOB NOT NULL,
    hash         TEXT NOT NULL,
    fetched_at   INTEGER NOT NULL
  );

  -- Counts only: never who. week = the Monday that starts it, as YYYY-MM-DD.
  CREATE TABLE feed_weeks (
    feed_id   INTEGER NOT NULL REFERENCES feeds(id) ON DELETE CASCADE,
    week      TEXT NOT NULL,
    confirmed INTEGER NOT NULL DEFAULT 0,
    stopped   INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (feed_id, week)
  ) WITHOUT ROWID;
  `,
  // 7: the readers' paid plan (src/watch.ts): keyword filters and pauses per subscription.
  // An entry a filter or a pause holds back is recorded in deliveries as 'sent' with
  // attempts = 0: handled, never sent (a real send always counts one attempt or more).
  `
  ALTER TABLE subscribers ADD COLUMN plan TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'watch'));
  ALTER TABLE subscribers ADD COLUMN plan_until INTEGER;
  ALTER TABLE subscriptions ADD COLUMN include_words TEXT NOT NULL DEFAULT '';
  ALTER TABLE subscriptions ADD COLUMN exclude_words TEXT NOT NULL DEFAULT '';
  ALTER TABLE subscriptions ADD COLUMN paused_from INTEGER;
  ALTER TABLE subscriptions ADD COLUMN paused_until INTEGER;
  `,
  // 8: one digest per reader (src/schedule.ts). The schedule moves from each subscription to the
  // reader, the readers' plans gain 'daily', feeds can be sponsored by the operator, and
  // publishers above their plan's ceiling are told. SQLite cannot change a CHECK constraint, so
  // the subscribers table is rebuilt; foreign keys are off meanwhile (see openDb), or dropping
  // the old table would delete every subscription. A reader with a per-item or daily
  // subscription keeps daily (their plan decides what they get); the hour and day of their
  // first subscription that had one become theirs. Per-item subscriptions start from now.
  {
    foreignKeysOff: true,
    sql: `
  CREATE TABLE subscribers_new (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    email            TEXT NOT NULL UNIQUE,
    created_at       INTEGER NOT NULL,
    locale           TEXT NOT NULL DEFAULT 'en',
    status           TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
    suspended_at     INTEGER,
    suspended_reason TEXT,
    plan             TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'daily', 'watch')),
    plan_until       INTEGER,
    cadence          TEXT NOT NULL DEFAULT 'daily' CHECK (cadence IN ('daily', 'weekly', 'monthly')),
    digest_hour      INTEGER CHECK (digest_hour BETWEEN 0 AND 23),
    digest_weekday   INTEGER CHECK (digest_weekday BETWEEN 1 AND 7),
    next_digest_at   INTEGER NOT NULL DEFAULT 0
  );
  INSERT INTO subscribers_new (id, email, created_at, locale, status, suspended_at, suspended_reason, plan, plan_until,
      cadence, digest_hour, digest_weekday)
    SELECT u.id, u.email, u.created_at, u.locale, u.status, u.suspended_at, u.suspended_reason, u.plan, u.plan_until,
      CASE WHEN EXISTS (SELECT 1 FROM subscriptions s WHERE s.subscriber_id = u.id AND s.cadence = 'weekly')
        AND NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.subscriber_id = u.id AND s.cadence <> 'weekly') THEN 'weekly' ELSE 'daily' END,
      (SELECT s.digest_hour FROM subscriptions s WHERE s.subscriber_id = u.id AND s.digest_hour IS NOT NULL ORDER BY s.id LIMIT 1),
      (SELECT s.digest_weekday FROM subscriptions s WHERE s.subscriber_id = u.id AND s.digest_weekday IS NOT NULL ORDER BY s.id LIMIT 1)
    FROM subscribers u;
  DROP TABLE subscribers;
  ALTER TABLE subscribers_new RENAME TO subscribers;
  CREATE INDEX subscribers_next ON subscribers(next_digest_at) WHERE status = 'active';
  UPDATE subscriptions SET last_digest_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
    WHERE cadence = 'immediate' AND status = 'active';
  ALTER TABLE feeds ADD COLUMN sponsored INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE publishers ADD COLUMN ceiling_notices INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE publishers ADD COLUMN ceiling_notice_at INTEGER;
  `,
  },
  // 9: how emails look (src/mail/design.ts): the reader's style; a publisher's colour, font and
  // tagline; and the host that really served a feed, since a redirect must not lend a
  // publisher's look to someone else's feed (null until the feed is next read in full).
  `
  ALTER TABLE subscribers ADD COLUMN mail_style TEXT NOT NULL DEFAULT 'classic' CHECK (mail_style IN ('classic', 'compact', 'large', 'text'));
  ALTER TABLE publishers ADD COLUMN mail_color TEXT NOT NULL DEFAULT '';
  ALTER TABLE publishers ADD COLUMN mail_font TEXT NOT NULL DEFAULT 'serif' CHECK (mail_font IN ('serif', 'sans', 'humanist', 'mono'));
  ALTER TABLE publishers ADD COLUMN mail_tagline TEXT NOT NULL DEFAULT '';
  ALTER TABLE feeds ADD COLUMN served_host TEXT;
  `,
  // 10: requests for several feeds, confirmed together (src/many.ts); keyword alerts (src/alerts.ts).
  `
  CREATE TABLE subscription_requests (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    subscriber_id INTEGER NOT NULL REFERENCES subscribers(id) ON DELETE CASCADE,
    created_at    INTEGER NOT NULL
  );
  CREATE INDEX subscription_requests_subscriber ON subscription_requests(subscriber_id);
  ALTER TABLE subscriptions ADD COLUMN request_id INTEGER;
  CREATE INDEX subscriptions_request ON subscriptions(request_id) WHERE request_id IS NOT NULL;
  ALTER TABLE subscribers ADD COLUMN alert_words TEXT NOT NULL DEFAULT '';
  `,
  // 11: full-text search over entries (src/search.ts), kept in step by triggers; the publishers'
  // API key and webhooks (src/api.ts, src/webhooks.ts).
  `
  CREATE VIRTUAL TABLE entries_fts USING fts5(title, summary, content = 'entries', content_rowid = 'id', tokenize = 'unicode61 remove_diacritics 2');
  INSERT INTO entries_fts (entries_fts) VALUES ('rebuild');
  CREATE TRIGGER entries_fts_insert AFTER INSERT ON entries BEGIN
    INSERT INTO entries_fts (rowid, title, summary) VALUES (new.id, new.title, new.summary);
  END;
  CREATE TRIGGER entries_fts_delete AFTER DELETE ON entries BEGIN
    INSERT INTO entries_fts (entries_fts, rowid, title, summary) VALUES ('delete', old.id, old.title, old.summary);
  END;
  CREATE TRIGGER entries_fts_update AFTER UPDATE OF title, summary ON entries BEGIN
    INSERT INTO entries_fts (entries_fts, rowid, title, summary) VALUES ('delete', old.id, old.title, old.summary);
    INSERT INTO entries_fts (rowid, title, summary) VALUES (new.id, new.title, new.summary);
  END;

  ALTER TABLE publishers ADD COLUMN api_key_hash TEXT;
  ALTER TABLE publishers ADD COLUMN api_key_hint TEXT NOT NULL DEFAULT '';
  ALTER TABLE publishers ADD COLUMN webhook_url TEXT NOT NULL DEFAULT '';
  ALTER TABLE publishers ADD COLUMN webhook_secret TEXT NOT NULL DEFAULT '';
  CREATE UNIQUE INDEX publishers_api_key ON publishers(api_key_hash) WHERE api_key_hash IS NOT NULL;
  -- next_at: when to try (again); NULL once delivered or given up.
  CREATE TABLE webhook_events (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    publisher_id INTEGER NOT NULL REFERENCES publishers(id) ON DELETE CASCADE,
    type         TEXT NOT NULL,
    body         TEXT NOT NULL,
    attempts     INTEGER NOT NULL DEFAULT 0,
    next_at      INTEGER,
    created_at   INTEGER NOT NULL,
    delivered_at INTEGER,
    last_error   TEXT
  );
  CREATE INDEX webhook_events_due ON webhook_events(next_at) WHERE next_at IS NOT NULL;
  CREATE INDEX webhook_events_publisher ON webhook_events(publisher_id, id);
  `,
  // 12: optional AI briefings and questions (src/ai/). The readers' plans gain 'focus' and
  // 'questions': SQLite cannot change a CHECK, so the table is rebuilt, as in 8.
  {
    foreignKeysOff: true,
    sql: `
  CREATE TABLE subscribers_new (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    email            TEXT NOT NULL UNIQUE,
    created_at       INTEGER NOT NULL,
    locale           TEXT NOT NULL DEFAULT 'en',
    status           TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
    suspended_at     INTEGER,
    suspended_reason TEXT,
    plan             TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'daily', 'watch', 'focus', 'questions')),
    plan_until       INTEGER,
    cadence          TEXT NOT NULL DEFAULT 'daily' CHECK (cadence IN ('daily', 'weekly', 'monthly')),
    digest_hour      INTEGER CHECK (digest_hour BETWEEN 0 AND 23),
    digest_weekday   INTEGER CHECK (digest_weekday BETWEEN 1 AND 7),
    next_digest_at   INTEGER NOT NULL DEFAULT 0,
    mail_style       TEXT NOT NULL DEFAULT 'classic' CHECK (mail_style IN ('classic', 'compact', 'large', 'text')),
    alert_words      TEXT NOT NULL DEFAULT '',
    ai_consent_at    INTEGER
  );
  INSERT INTO subscribers_new (id, email, created_at, locale, status, suspended_at, suspended_reason, plan, plan_until, cadence, digest_hour, digest_weekday, next_digest_at, mail_style, alert_words)
    SELECT id, email, created_at, locale, status, suspended_at, suspended_reason, plan, plan_until, cadence, digest_hour, digest_weekday, next_digest_at, mail_style, alert_words FROM subscribers;
  -- Identifiers are never used again, even those of erased readers: old links must stay dead.
  UPDATE sqlite_sequence SET seq = (SELECT seq FROM sqlite_sequence WHERE name = 'subscribers') WHERE name = 'subscribers_new' AND EXISTS (SELECT 1 FROM sqlite_sequence WHERE name = 'subscribers');
  INSERT INTO sqlite_sequence (name, seq) SELECT 'subscribers_new', seq FROM sqlite_sequence WHERE name = 'subscribers' AND NOT EXISTS (SELECT 1 FROM sqlite_sequence WHERE name = 'subscribers_new');
  DROP TABLE subscribers;
  ALTER TABLE subscribers_new RENAME TO subscribers;
  CREATE INDEX subscribers_next ON subscribers(next_digest_at) WHERE status = 'active';

  ALTER TABLE feeds ADD COLUMN ai_excluded INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE feeds ADD COLUMN tdm_reserved INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE publishers ADD COLUMN ai_optout INTEGER NOT NULL DEFAULT 0;
  -- What a reader wants to hear about, in their words: personal data.
  CREATE TABLE focuses (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    subscriber_id INTEGER NOT NULL REFERENCES subscribers(id) ON DELETE CASCADE,
    text          TEXT NOT NULL
  );
  CREATE INDEX focuses_subscriber ON focuses(subscriber_id);
  -- Ready for the reader's next digest; erased once sent.
  CREATE TABLE briefings (
    subscriber_id INTEGER PRIMARY KEY REFERENCES subscribers(id) ON DELETE CASCADE,
    created_at    INTEGER NOT NULL,
    body          TEXT NOT NULL
  );
  -- Shared by all readers.
  CREATE TABLE entry_summaries (
    entry_id INTEGER PRIMARY KEY REFERENCES entries(id) ON DELETE CASCADE,
    status   TEXT NOT NULL CHECK (status IN ('asked', 'done', 'failed')),
    attempts INTEGER NOT NULL DEFAULT 0,
    batch_id TEXT,
    summary  TEXT
  );
  CREATE INDEX entry_summaries_batch ON entry_summaries(batch_id) WHERE batch_id IS NOT NULL;
  CREATE TABLE ai_batches (
    id         TEXT PRIMARY KEY,
    created_at INTEGER NOT NULL,
    checked_at INTEGER NOT NULL
  ) WITHOUT ROWID;
  CREATE TABLE ai_usage (
    subscriber_id INTEGER NOT NULL REFERENCES subscribers(id) ON DELETE CASCADE,
    month         TEXT NOT NULL,
    questions     INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (subscriber_id, month)
  ) WITHOUT ROWID;
  `,
  },
];

export const SCHEMA_VERSION = 1 + MIGRATIONS.length;

export function openDb(path: string): Db {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON');
  // WAL with synchronous=NORMAL: a commit survives a crash of the application, and costs no disk
  // flush. Only a power cut or kernel crash can lose the last commits (see docs/design.md).
  if (path !== ':memory:') db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 5000');
  let { user_version: version } = db.prepare('PRAGMA user_version').get() as { user_version: number };
  if (version > SCHEMA_VERSION) {
    throw new Error(`Database schema ${version} is newer than this code (${SCHEMA_VERSION}): update the application.`);
  }
  if (version === 0) {
    transaction(db, () => {
      db.exec(SCHEMA);
      db.exec('PRAGMA user_version = 1');
    });
    version = 1;
  }
  for (; version < SCHEMA_VERSION; version++) {
    const next = version + 1;
    const migration = MIGRATIONS[next - 2];
    const sql = typeof migration === 'string' ? migration : migration.sql;
    const keysOff = typeof migration !== 'string' && migration.foreignKeysOff;
    // The pragma has no effect inside a transaction: set it before, check the keys after.
    if (keysOff) db.exec('PRAGMA foreign_keys = OFF');
    try {
      transaction(db, () => {
        db.exec(sql);
        if (keysOff && db.prepare('PRAGMA foreign_key_check').all().length) throw new Error(`migration ${next}: foreign key check failed`);
        db.exec(`PRAGMA user_version = ${next}`);
      });
    } finally {
      if (keysOff) db.exec('PRAGMA foreign_keys = ON');
    }
  }
  return db;
}

/** Takes lock `name` for `ttlMs`; false if another holder still has it. */
export function acquireLock(db: Db, name: string, holder: string, now: number, ttlMs: number): boolean {
  const res = db.prepare(`
    INSERT INTO locks (name, holder, expires_at) VALUES (?, ?, ?)
    ON CONFLICT (name) DO UPDATE SET holder = excluded.holder, expires_at = excluded.expires_at
    WHERE locks.expires_at < ? OR locks.holder = excluded.holder`).run(name, holder, now + ttlMs, now);
  return Number(res.changes) === 1;
}

export function releaseLock(db: Db, name: string, holder: string): void {
  db.prepare('DELETE FROM locks WHERE name = ? AND holder = ?').run(name, holder);
}

const statements = new WeakMap<Db, Map<string, StatementSync>>();

/** A prepared statement, compiled once per database: for the queries run per email or per entry. */
export function stmt(db: Db, sql: string): StatementSync {
  let cache = statements.get(db);
  if (!cache) {
    cache = new Map();
    statements.set(db, cache);
  }
  let s = cache.get(sql);
  if (!s) {
    s = db.prepare(sql);
    cache.set(sql, s);
  }
  return s;
}

export function transaction<T>(db: Db, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
