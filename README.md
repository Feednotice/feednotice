# FeedNotice

Email updates for any Atom or RSS feed. A reader follows a plain link next to the feed, sees
what they are about to follow, enters an address and confirms. From then on they get one
digest gathering all the feeds they follow: daily, weekly or monthly. No account, no password,
no JavaScript, no tracking.
English and French; German and Spanish written, offered once reviewed (`LOCALES`).

FeedNotice is self-hosted: one small server runs the web app, a send-only mail server and an
HTTPS proxy, all in Docker.

- **[Deploy](docs/deploy.md)**: server, DNS, install, checks, warm-up, backups
- [Design](docs/design.md): journey, architecture, data model, deduplication, deliverability
- [Branding](docs/branding.md): your service's name, logo, favicons and colours
- [Your own pages](docs/pages.md): pricing, help, news (with its own feed), for search engines
- [Translations](docs/translations.md): adding a language, reviewing German and Spanish
- [Privacy](docs/privacy.md): what is stored, for how long; a starting point for your GDPR register
- [For publishers](docs/for-publishers.md): the link to add next to a feed, WebSub, the publisher space
- [Publisher API and webhooks](docs/api.md): for publishers on the business plan
- [AI briefings and questions](docs/ai.md): optional, off by default
- [WordPress plugin](integrations/wordpress/README.md): the link or button after posts, in a widget, as a shortcode
- [Name and logo](TRADEMARKS.md): run the code under your own name
- [Changelog](CHANGELOG.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md)

## Follow the project

- **Releases**, with their notes from the changelog:
  [the releases page](https://github.com/Feednotice/feednotice/releases), or its feed,
  `https://github.com/Feednotice/feednotice/releases.atom`.
  [By email](https://feednotice.com/s?feed=https%3A%2F%2Fgithub.com%2FFeednotice%2Ffeednotice%2Freleases.atom),
  with FeedNotice itself.
- **News of the feednotice.com service**: [feednotice.com/news](https://feednotice.com/news), with
  its feed and the same "by email" link.
- Security issues: [SECURITY.md](SECURITY.md), not a public issue.

## What it does

- **Subscribe by link**: `https://your.site/s?feed=<feed URL>` shows the feed's title and three
  latest entries, then asks for an address. A website's address works too: the
  feeds it announces are found.
- **Several feeds at once**: a link can name up to 20 feeds (`/s?feed=…&feed=…`), and an OPML
  file from any feed reader can be imported (`/import`, or the account page): one confirmation
  for all. Readers can take their feeds away as OPML too.
- **From any page**: a bookmark on a computer, the Share menu on Android (`/share`).
- **Double opt-in** for everyone; a button (POST) behind every emailed link, so mail scanners
  cannot confirm or unsubscribe by following links.
- **One digest per reader**: one email gathers all the feeds a reader follows, a section per
  feed, daily, weekly or monthly, at the hour and day they pick. Past 10 entries a feed links to
  its website; a very long digest drops its summaries.
- **Reader plans**: daily digests come with a paid plan (`daily`, or `watch` which adds filters),
  set by the operator; new readers get them free for 30 days, then the free cadence (weekly by
  default, or daily for everyone: `FREE_CADENCE`). A feed can be sponsored: its readers get it
  daily, by the operator's choice or a paying publisher's, within their plan's ceiling.
- **Never twice**: deduplication survives identifier changes, http/https moves and feeds that
  drop and re-add entries; sending is "at most once".
- **One-click unsubscribe** in every email (body link and RFC 8058 headers); the address is
  erased with its last subscription.
- **Polite reading**: one read per feed whatever the number of subscribers, conditional
  requests, backoff, WebSub when the feed has a hub, and a `/robot` page for publishers.
- **Deliverability**: DKIM signing, bounce handling through the bundled MTA, warm-up caps.
- **AI briefings and questions**, if the operator turns them on and the reader agrees: what is new
  on the topics a reader chose, every point linked to its source ([docs/ai.md](docs/ai.md)).
- **Search** in the titles and summaries of the feeds one follows, with daily digests.
- **Keyword alerts, filters and pauses** (a paid plan for readers, set by the operator): only the entries with
  given words, never those with others; a feed paused for a week or until resumed.
- **Dead feeds**: when a feed stops answering, its subscribers are told; it is retried daily and
  resumes by itself, or the subscriptions end after 30 days.
- **Publisher space**: a publisher proves a domain and gets their name and welcome text on
  their feeds' subscribe pages, and subscriber counts (never below 5). `/publishers` prepares a
  link or a button to paste, with no script. A paid plan, set by the operator, adds a logo, the
  welcome text in the confirmation email, and confirmations and departures week by week.
- **For the operator**: a setup checker (`doctor`), daily counters (`stats`), a daily report
  and alerts by email.

## How it runs

```
             HTTPS                        SMTP :2525 (internal)            SMTP :25
Reader ─────────────▶ caddy ──▶ app ─────────────────────────▶ mta ─────────────────▶ mailboxes
                                 ▲  Node.js 26 + SQLite            send-only Postfix        │
                                 └──────── POST /hooks/bounce ◀──── bounce address ◀────────┘
```

- `app`: pages, feed reading, deduplication, sending, scheduler (every minute), DKIM signing.
- `mta`: queues, retries and delivers; accepts from the Internet only the bounce, postmaster and
  abuse addresses of the sending domain.
- `caddy`: HTTPS with automatic certificates.

```sh
cp .env.example .env    # then fill in the name, secrets and domains
docker compose pull     # released images (or: docker compose build)
docker compose run --rm app node src/cli.ts dkim-keygen    # prints the DKIM DNS record
docker compose up -d
```

## Develop

Node.js 22.18 or later: TypeScript runs directly (type stripping), with Node's built-in SQLite.

```sh
npm install
npm test              # feed parsing, deduplication, sending, i18n, bounces, full HTTP journey
npm run typecheck
npm start             # http://localhost:8080 — emails are written to data/outbox/*.eml
npm run bench         # load test: 100,000 subscribers, 5,000 feeds (docs/design.md §13)
```

To subscribe locally, open `http://localhost:8080/s?feed=<feed address>`, then follow the link
in the email dropped into `data/outbox/`. Add `&lang=fr` for French.

## Commands

| Command | Effect |
|---|---|
| `node src/cli.ts serve` | web server + built-in scheduler (feeds, sending, hourly purge) |
| `node src/cli.ts poll` | one full round, then exit |
| `node src/cli.ts purge` | GDPR erasure only |
| `node src/cli.ts backup [keep]` | consistent copy of the database into `data/backups/`, keeping the last `keep` (14); also runs nightly |
| `node src/cli.ts dkim-keygen` | creates the DKIM key (unless it exists) and prints the DNS record |
| `node src/cli.ts bounce < message` | reads one bounce from standard input (manual use) |
| `node src/cli.ts doctor` | checks settings, DNS (A, PTR, MX, SPF, DKIM, DMARC), port 25, HTTPS, Spamhaus |
| `node src/cli.ts block feed\|domain\|address <value> [reason]` | stops carrying a feed or a whole domain (subscribers told, subscriptions ended), or never writes to an address again; `unblock …` undoes, `blocks` lists |
| `node src/cli.ts publisher plan <email\|domain> free\|pro\|business [until YYYY-MM-DD]` | gives a publisher a paid plan (logo, look in emails, welcome in the confirmation email, week by week), with an optional end date; `publishers` lists who has what |
| `node src/cli.ts reader plan <email> free\|daily\|watch\|focus\|questions [until YYYY-MM-DD]` | gives a reader a paid plan: daily digests (`daily`), plus alerts, keyword filters and pauses per feed (`watch`), plus AI briefings (`focus`) and questions (`questions`), with an optional end date |
| `node src/cli.ts feed sponsor <feed url> on\|off` | every reader of the feed gets it daily (the operator's own sites, say); `feeds sponsored` lists them |
| `node src/cli.ts stats [days]` | counters per day (default 14): sent, bounces, complaints, subscriptions; current state |

In Docker: `docker compose exec app node src/cli.ts <command>`.

## Configuration

All settings are environment variables, read from `.env` by Docker Compose. `.env.example`
lists them with example values.

| Variable | Default | Role |
|---|---|---|
| `SITE_DOMAIN`, `BASE_URL` | —, `http://localhost:8080` | public address (Caddy certificate, links in emails) |
| `SERVICE_NAME` | `Example Feeds` | **required in production**: your service's name on pages and in emails ([TRADEMARKS.md](TRADEMARKS.md)) |
| `SECRET` | development key | **required in production** (32+ characters): signs links. Never change it afterwards |
| `WEBHOOK_SECRET` | — | shared by `mta` and `app` for `/hooks/bounce` (and `/hooks/mail-events`) |
| `LOCALES` | `en,fr` | languages offered, comma-separated, among `en`, `fr`, `de`, `es` (English always) |
| `DEFAULT_LOCALE` | `en` | language when neither `?lang=` nor the browser decides |
| `MAIL_COLOR` | `#3d5570` | colour of the emails: links, buttons ([docs/branding.md](docs/branding.md#emails)) |
| `MAIL_FROM`, `BOUNCE_ADDRESS`, `REPLY_TO` | —, —, `CONTACT_EMAIL` | sender, envelope sender (bounces), human reply address |
| `MTA_HOSTNAME`, `POSTMASTER_FORWARD` | — | this sending server's name (PTR/HELO); where postmaster@/abuse@ go |
| `DKIM_SELECTOR`, `DKIM_KEY_FILE`, `DKIM_DOMAIN` | `fn1`, —, domain of `MAIL_FROM` | DKIM signing by the app |
| `MAIL_MAX_PER_DAY`, `MAIL_MAX_PER_HOUR` | `0` (no cap) | warm-up caps; 10% kept for confirmation emails |
| `CONFIRM_MAX_PER_HOUR` | `300` | confirmation emails per hour, all visitors together (0 = no ceiling) |
| `OPS_EMAIL`, `OPS_REPORT_HOUR` | —, `8` | operator's address for the daily report and alerts |
| `BACKUP_HOUR`, `BACKUP_KEEP` | `3`, `14` | nightly local copy of the database, and how many are kept |
| `COMPOSE_PROFILES=backup`, `RESTIC_*`, `AWS_*` | off | encrypted off-site backups with a weekly restore test ([deploy](docs/deploy.md#backups)) |
| `MTA_LOG_DAYS` | `14` | days of mail log kept (it holds recipient addresses) |
| `OPERATOR_NAME`, `CONTACT_EMAIL`, `PROCESSORS` | — | shown on the privacy page and in emails |
| `LEGAL_*`, `HOST_*` | — | legal notice at `/legal`: publisher, registration, publication director, host |
| `SOURCE_URL` | this repository | "Source code" link in every page footer (AGPL): point it to your copy if you change the code |
| `BRAND_PATH` | none (neutral) | folder with your logo, favicons and colours ([docs/branding.md](docs/branding.md)) |
| `PAGES_PATH` | none | folder with your own pages and news ([docs/pages.md](docs/pages.md)) |
| `POLL_INTERVAL_MINUTES` | `30` | bounded to 15–60 |
| `PENDING_TTL_DAYS`, `SUSPENDED_TTL_DAYS` | `7`, `90` | erasure of unconfirmed requests and suspended addresses |
| `AI_ENABLED`, `ANTHROPIC_API_KEY`, `AI_*` | `0`, — | optional AI briefings and questions ([docs/ai.md](docs/ai.md)) |
| `DIGEST_HOUR`, `DIGEST_WEEKDAY`, `TIME_ZONE` | `7`, `1` (Monday), `Europe/Paris` | default digest schedule; subscribers can choose their own |
| `FREE_CADENCE` | `weekly` | what a reader without a paid plan gets when they ask for daily digests, after the trial: `weekly`, `monthly`, or `daily` (daily for everyone) |
| `TRIAL_DAYS` | `30` | new readers get daily digests for this long (`0`: no trial) |
| `DIGEST_MAX_PER_FEED`, `DIGEST_MAX_BYTES` | `10`, `80000` | entries per feed in a digest (then a link to the website); past the size, summaries are left out |
| `SPONSOR_CEILING_PRO`, `SPONSOR_CEILING_BUSINESS` | `10000`, `0` | subscribers whose daily digests a paying publisher's plan covers (`0`: no ceiling) |
| `UPGRADE_URL` | none | where readers get a paid plan: linked from digests and the account page |
| `MAIL_TRANSPORT`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | `outbox`, —, `25` | `compose.yaml` points them at the `mta` container; set `SMTP_*` in `.env` to use a provider's relay instead ([deploy](docs/deploy.md#if-the-sending-ip-gets-blocklisted)) |
| `TRUST_PROXY` | `0` | `1` behind Caddy (set by `compose.yaml`) |
| `RUN_SCHEDULER` | `1` | `0` to run rounds from outside (`poll`) |
| `ALLOW_PRIVATE_FEEDS` | `0` | `1` only for local tests |

## Code

```
src/
  feed/fetch.ts      polite and safe fetching (conditional requests, SSRF, size, timeout)
  feed/parse.ts      Atom, RSS 2.0, RSS 1.0 → plain-text entries
  feed/dates.ts      lenient dates (ISO 8601, RFC 822, variants)
  feed/text.ts       HTML → text
  feed/discover.ts   finds the feeds a web page announces
  ingest.ts          deduplication
  feeds.ts           preview, registration, periodic polling
  subscriptions.ts   request, confirmation, unsubscribe, account, bounces
  delivery.ts        one digest per reader, "at most once"
  schedule.ts        who gets their digest how often: plans, trial, sponsored feeds, slots
  watch.ts           readers' watch plan: keyword filters and pauses
  alerts.ts          watch plan: entries with the reader's words, sent at once
  ai/                optional briefings and questions (docs/ai.md)
  search.ts          full-text search in a reader's feeds (SQLite FTS5)
  api.ts, webhooks.ts  what publishers on the business plan can automate (docs/api.md)
  many.ts, opml.ts   several feeds in one request; OPML import and export
  cycle.ts           one round (read, then send), under a database lock
  purge.ts           GDPR erasure
  deadfeeds.ts       telling subscribers when a feed stops answering
  publishers.ts      publisher space: sign-in, domain proofs, counts, terms
  websub.ts          WebSub: hub subscription, verification, signed notifications
  stats.ts, ops.ts   operator counters, daily report, alerts
  doctor.ts          setup checker
  blocks.ts          the operator's blocks: feeds, domains, addresses
  backup.ts          nightly local copies, off-site backup status
  i18n/              en (reference), fr, de and es message catalogs
  mail/              templates, SMTP sending with DKIM, sending caps, bounce parsing
  web/               HTTP server, pages without JavaScript, branding, the operator's pages
  db.ts              SQLite schema and migrations
docker/mta/          send-only Postfix image (mail log kept 14 days)
docker/backup/       restic image: encrypted off-site backups, weekly restore test
docker/caddy/        Caddyfile
test/                tests, including a real civic feed (anonymised) with its quirks as a reference case
```

## Licence

Code: [AGPL-3.0-or-later](LICENSE). If you run a modified copy as a service, offer its source to
your users (`SOURCE_URL`). The name and logo are not covered: see [TRADEMARKS.md](TRADEMARKS.md).
