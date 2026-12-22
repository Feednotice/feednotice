// Schema migrations: a database created by an older version is brought up to date, data kept.

import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, it } from 'node:test';
import { openDb, SCHEMA_VERSION } from '../src/db.ts';

describe('migrations', () => {
  it('upgrades a version 1 database without losing its rows', () => {
    const dir = mkdtempSync(join(tmpdir(), 'fn-db-'));
    try {
      const file = join(dir, 'db.sqlite');
      // A version 1 database, as the first release created it.
      const v1 = openDb(file);
      v1.exec('PRAGMA user_version = 1');
      v1.exec('DROP TABLE publisher_logos; DROP TABLE feed_weeks; DROP TABLE publisher_domains; DROP TABLE publishers; DROP TABLE stats_daily; DROP TABLE state; DROP TABLE blocked_feeds;');
      v1.exec('ALTER TABLE feeds DROP COLUMN dead_at; ALTER TABLE subscriptions DROP COLUMN dead_notice_at;');
      v1.exec('ALTER TABLE subscribers DROP COLUMN plan; ALTER TABLE subscribers DROP COLUMN plan_until;');
      v1.exec('ALTER TABLE subscriptions DROP COLUMN include_words; ALTER TABLE subscriptions DROP COLUMN exclude_words; ALTER TABLE subscriptions DROP COLUMN paused_from; ALTER TABLE subscriptions DROP COLUMN paused_until;');
      v1.exec('DROP INDEX entry_keys_entry; DROP INDEX deliveries_entry; DROP INDEX deliveries_updated; DROP INDEX deliveries_failed; DROP INDEX entries_seen;');
      v1.exec('ALTER TABLE feeds DROP COLUMN self_url; ALTER TABLE feeds DROP COLUMN websub_expires_at; ALTER TABLE feeds DROP COLUMN websub_requested_at;');
      v1.exec('DROP INDEX subscribers_next; ALTER TABLE feeds DROP COLUMN sponsored; ALTER TABLE feeds DROP COLUMN served_host; ALTER TABLE subscribers DROP COLUMN mail_style; DROP INDEX subscriptions_request; ALTER TABLE subscriptions DROP COLUMN request_id; ALTER TABLE subscribers DROP COLUMN alert_words; DROP TABLE subscription_requests;');
      v1.exec('DROP TRIGGER entries_fts_insert; DROP TRIGGER entries_fts_delete; DROP TRIGGER entries_fts_update; DROP TABLE entries_fts; DROP TABLE webhook_events;');
      v1.exec('ALTER TABLE feeds DROP COLUMN ai_excluded; ALTER TABLE feeds DROP COLUMN tdm_reserved; ALTER TABLE subscribers DROP COLUMN ai_consent_at; DROP TABLE focuses; DROP TABLE briefings; DROP TABLE entry_summaries; DROP TABLE ai_batches; DROP TABLE ai_usage;');
      v1.exec('ALTER TABLE subscribers DROP COLUMN cadence; ALTER TABLE subscribers DROP COLUMN digest_hour; ALTER TABLE subscribers DROP COLUMN digest_weekday; ALTER TABLE subscribers DROP COLUMN next_digest_at;');
      v1.prepare("INSERT INTO feeds (url, title, created_at) VALUES ('https://x.example/feed', 'X', 0)").run();
      v1.prepare("INSERT INTO feeds (url, title, created_at) VALUES ('https://y.example/feed', 'Y', 0)").run();
      // Readers as they were before schema 8: the schedule on each subscription.
      v1.prepare("INSERT INTO subscribers (email, created_at) VALUES ('weekly@x.example', 0), ('mixed@x.example', 0)").run();
      v1.prepare(`INSERT INTO subscriptions (subscriber_id, feed_id, cadence, status, created_at, confirmed_at, digest_hour, digest_weekday)
        VALUES (1, 1, 'weekly', 'active', 0, 0, 9, 5), (2, 1, 'weekly', 'active', 0, 0, NULL, NULL), (2, 2, 'immediate', 'active', 0, 0, NULL, NULL)`).run();
      v1.close();

      const db = openDb(file);
      assert.equal((db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version, SCHEMA_VERSION);
      assert.equal((db.prepare('SELECT title, websub_expires_at FROM feeds').get() as { title: string }).title, 'X');
      db.prepare("INSERT INTO publishers (email, created_at, terms_version) VALUES ('p@x.example', 0, 1)").run();
      // Schema 8 rebuilt the subscribers table: no subscription lost, the schedule moved to the reader.
      assert.equal((db.prepare('SELECT COUNT(*) AS n FROM subscriptions').get() as { n: number }).n, 3);
      assert.deepEqual(db.prepare('SELECT email, cadence, digest_hour, digest_weekday, plan FROM subscribers ORDER BY id').all().map((r) => ({ ...r })), [
        { email: 'weekly@x.example', cadence: 'weekly', digest_hour: 9, digest_weekday: 5, plan: 'free' },
        { email: 'mixed@x.example', cadence: 'daily', digest_hour: null, digest_weekday: null, plan: 'free' },
      ]);
      assert.equal(db.prepare('PRAGMA foreign_key_check').all().length, 0);
      assert.equal((db.prepare('PRAGMA foreign_keys').get() as { foreign_keys: number }).foreign_keys, 1, 'foreign keys back on');
      db.prepare("INSERT INTO stats_daily (day, key, n) VALUES ('2026-01-01', 'mail.sent', 1)").run();
      db.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('refuses a database written by a newer version', () => {
    const dir = mkdtempSync(join(tmpdir(), 'fn-db-'));
    try {
      const file = join(dir, 'db.sqlite');
      const raw = new DatabaseSync(file);
      raw.exec(`PRAGMA user_version = ${SCHEMA_VERSION + 1}`);
      raw.close();
      assert.throws(() => openDb(file), /newer than this code/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
