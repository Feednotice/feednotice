# Changelog

Versions follow [semantic versioning](https://semver.org): a database schema change or a
setting that must be changed is called out under **Upgrading**. Images:
`ghcr.io/feednotice/feednotice`, `-mta`, `-backup`, tagged with the version.

## 0.7.0 (2026-12-22)

**Upgrading**: the database schema goes from 8 to 12 at start-up (a few seconds more
the first time, to index past entries for the search): back up first, since an older version
cannot open the upgraded database. Set `MAIL_COLOR` to your colour.

- **Emails redesigned**: digests, confirmation and sign-in links share one layout that adapts to
  phones and dark mode, with a button for the main link. Still nothing loaded from a server, no
  pixel, no rewritten link; the text version is unchanged.
- **Readers choose a style** on their account page: classic, compact (titles only), large type or
  plain text (no HTML at all), with an example of each (`/email-preview`).
- **Several feeds at once**: a link naming up to 20 feeds, with one confirmation for all.
- **OPML**: import at `/import` or from the account page (nothing to confirm there), export from
  the account page.
- **A form for publishers**, next to the link and the button, and in the WordPress plugin (1.1.0).
- **Following the page one is on** (`/share`): a bookmark, and the Share menu of Android once the
  site is installed; add `icon-192.png` and `icon-512.png` to your brand folder.
- **Keyword alerts** (watch plan): an entry with one of the reader's words is sent at once, not
  repeated in the digest; 10 a day at most, stopped in one click.
- **Search** in the entries of one's feeds, from the account page; it comes with daily digests.
- **API and webhooks** for publishers on the business plan (docs/api.md): numbers, subscription
  requests, new entries, feeds that stop answering. Never an address, nor a count below 5.
- **AI briefings and questions**, optional and off by default (docs/ai.md): with your own key, for
  readers on the new `focus` and `questions` plans who agree to it. Publishers can refuse.
- **Publishers with a paid plan have their look in emails**: logo (inside the email), colour,
  font and a line of text, above their own entries and on the confirmation email, with previews.

## 0.6.0 (2026-12-16)

Includes 0.5.1, which was not released on its own.

**Upgrading**: German and Spanish are no longer offered unless listed in the new `LOCALES`
setting (default `en,fr`): set `LOCALES=en,fr,de,es` to keep all four. They are still drafts
awaiting a native speaker's review.

- **Languages offered**: `LOCALES` chooses them; a language left out is never picked from the
  browser or `?lang=`, and leaves the language switcher, the sitemap and the publishers' form.
- **Your own home page**: `index.<language>.html` in `PAGES_DIR` replaces the built-in home page
  (docs/pages.md).
- **`/llms.txt`** (and `/llms-full.txt`) served from `PAGES_DIR`, as plain text, for AI assistants.
- The sitemap lists each path once.

## 0.5.1 (2026-12-15)

- The home page and the terms describe one digest per reader (they still offered an email per
  item), in all four languages.

## 0.5.0 (2026-12-14)

**Upgrading**: the database schema goes from 7 to 8 at start-up. **Breaking**: there are no
more emails per item; every reader gets one digest gathering all their feeds. Each reader keeps
daily digests if any of their subscriptions was per item or daily, otherwise weekly; the hour
and day of their first subscription that had one become theirs. Readers older than
`TRIAL_DAYS` (30) without a paid plan then get `FREE_CADENCE` (weekly) instead of daily: set
`FREE_CADENCE=daily` to keep daily digests for everyone. `BURST_LIMIT` is gone. The first round
after the upgrade looks at every reader once (about 16 s for 100,000).

- **One digest per reader**: daily, weekly or monthly (on the 1st), at the hour and day the
  reader picks on their account page; the subscribe page no longer asks.
- **Reader plans**: `reader plan <email> daily` gives daily digests; `watch` gives them too, with
  filters and pauses. New readers get daily digests for `TRIAL_DAYS`, announced in the digests
  of the last week; `UPGRADE_URL` is linked from digests and the account page.
- **Sponsored feeds**: `feed sponsor <url> on` sends a feed daily to all its readers; a publisher
  with a paid plan sponsors their feeds up to `SPONSOR_CEILING_PRO` / `_BUSINESS` subscribers,
  and is told by email past it.
- **Short digests**: at most `DIGEST_MAX_PER_FEED` (10) entries per feed, then "N more on
  <site>"; past `DIGEST_MAX_BYTES`, summaries are left out.
- The digest's one-click link stops the whole digest (`/u/digest/…`); older links still work.
- Publisher counts and the operator report count readers by the cadence they chose.

## 0.4.0 (2026-11-22)

**Upgrading**: the database schema goes from 5 to 7 at start-up (publisher plans, logos and
weekly counts; reader plans, filters and pauses).

- **Paid publisher plans**, set by the operator (`publisher plan`, `publishers`), with an end
  date: a logo on the subscribe page, the welcome text in the confirmation email, and
  confirmations and departures week by week. No price in the code; readers never affected
  ([docs/for-publishers.md](docs/for-publishers.md#paid-plans)).
- **Watch, a paid plan for readers**, set by the operator (`reader plan`), with an end date:
  keyword filters per feed (words to include, words to exclude; whole words, any case or
  accent) and pauses (7, 14 or 30 days, or until resumed). What they hold back is never sent.
  Without the plan, everything is sent as before.

## 0.3.0 (2026-11-15)

*Never published: its release failed before any image was built. Install 0.4.0, which contains
everything below.*

**Upgrading**: the database schema goes from 4 to 5 at start-up (a table of blocks). New
optional settings: `PAGES_PATH`, and `SMTP_*` in `.env` to send through a provider's relay.

- **German and Spanish** pages and emails, to be reviewed by native speakers
  ([docs/translations.md](docs/translations.md)).
- **Your own pages**: pricing, help, use cases, news with an Atom feed, from a folder of HTML
  fragments; a sitemap and robots.txt ([docs/pages.md](docs/pages.md)).
- **Blocks**: `block feed|domain|address` stops carrying a feed or a domain (subscribers are
  told) or never writes to an address again.
- **Operator**: the daily report counts subscribe pages shown and warns when few requests are
  confirmed.
- **Relay fallback**: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` in `.env` switch sending
  to a provider's relay, with TLS ([deploy](docs/deploy.md#if-the-sending-ip-gets-blocklisted)).
- **WordPress plugin**: the email link or button after posts, in a widget, as a shortcode
  ([integrations/wordpress](integrations/wordpress/README.md)).
- **Dependencies**: the `app` image runs Node.js 26, `mta` and `backup` Alpine 3.24;
  fast-xml-parser and nodemailer updated.

## 0.2.0 (2026-11-05)

**Upgrading**: the database schema goes from 2 to 4 at start-up (indexes and three columns; a
few seconds on a large database). The `mta` container now keeps its mail log in a volume
(`mta-logs`) instead of the container log: read it with `docker compose exec mta maillog`. New
optional settings: `OPS_EMAIL`, `CONFIRM_MAX_PER_HOUR`, `BACKUP_*`, `RESTIC_*`, `MTA_LOG_DAYS`.

- **Security**: fixes from a review of the web layer, the handling of remote feeds, and the
  mail and Docker setup. Notably a crash on an invalid redirect, a regular expression with
  exponential time, fetches that could hang forever, and confirmation emails whose subject a
  feed's owner could choose.
- **Dead feeds**: subscribers are told when a feed stops answering; it is retried daily and
  resumes by itself; subscriptions end after 30 days. A feed answering "410 Gone" is dead at once.
- **Feeds that move**: after permanent redirects (301, 308) to a valid feed, the new address is
  kept; a feed already followed there absorbs the subscriptions.
- **One digest per reader**: digests due at the same time arrive as one email.
- **Operator**: `doctor` (setup checker), `stats`, a daily report and alerts by email.
- **Backups**: a nightly local copy, and an optional container for encrypted off-site backups
  (restic) with a weekly restore test. Mail log kept 14 days.
- **Pages**: a home page that explains the service, terms of use, a button generator for
  publishers.
- **Performance**: measured at 100,000 subscribers (`npm run bench`); purge, sending and the
  per-minute round made much faster (docs/design.md §13).
- **Releases**: images built for amd64 and arm64 on each version tag; Dependabot.

## 0.1.0 (2026-09-27)

First public version.
