// Entry point.
//   node src/cli.ts serve                web server + built-in scheduler (feeds, sending, purge)
//   node src/cli.ts poll                 one full round, then exit
//   node src/cli.ts purge                erasure only
//   node src/cli.ts backup [keep]        consistent copy of the database into data/backups/
//   node src/cli.ts dkim-keygen          creates the DKIM key and prints the DNS record
//   node src/cli.ts bounce < message     reads one bounce from standard input (manual use)
//   node src/cli.ts stats [days]         operator counters per day, and the current state
//   node src/cli.ts doctor               checks DNS, mail and HTTPS against the settings
//   node src/cli.ts block feed|domain|address <value> [reason]   and unblock …, blocks (list)
//   node src/cli.ts publisher plan <email|domain> free|pro|business [until YYYY-MM-DD]
//   node src/cli.ts publishers           publishers with a verified domain or a paid plan
//   node src/cli.ts reader plan <email> free|daily|watch|focus|questions [until YYYY-MM-DD]   readers' paid plan
//   node src/cli.ts feed sponsor <feed url> on|off   daily digests for all its readers (sponsored)
//   node src/cli.ts feed ai <feed url> on|off        may its entries be sent to the AI provider (on by default)
//   node src/cli.ts feeds sponsored                  the sponsored feeds
//
// Configuration comes from environment variables (the .env file, loaded by Docker Compose).
// Outside Docker, a .env file at the project root is read too.

import { createPrivateKey, createPublicKey, generateKeyPairSync } from 'node:crypto';
import { backup } from './backup.ts';
import { block, blockAddress, listBlocks, unblock } from './blocks.ts';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { loadConfig } from './config.ts';
import type { Ctx } from './context.ts';
import { runCycle } from './cycle.ts';
import { openDb } from './db.ts';
import { formatChecks, runDoctor } from './doctor.ts';
import { parseBounce } from './mail/bounce.ts';
import { createMailer, recipientTagger } from './mail/mailer.ts';
import { flushSends } from './mail/quota.ts';
import { statsText } from './ops.ts';
import { findPublisher, listPublishers, PLANS, publisherFeedIds, setPlan, type Plan } from './publishers.ts';
import { purge } from './purge.ts';
import { rescheduleFeed } from './schedule.ts';
import { findReader, READER_PLANS, setReaderPlan, type ReaderPlan } from './watch.ts';
import { handleMailEvent } from './subscriptions.ts';
import { createServer } from './web/server.ts';

const ROOT = join(import.meta.dirname, '..');

async function main(): Promise<void> {
  const command = process.argv[2] ?? 'serve';
  const envFile = process.env.ENV_FILE ?? join(ROOT, '.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  const config = loadConfig();

  if (command === 'doctor') {
    const checks = await runDoctor(config, process.env);
    console.log(formatChecks(checks));
    process.exit(checks.some((c) => c.status === 'fail') ? 1 : 0);
  }
  if (command === 'dkim-keygen') return dkimKeygen(config.dkim.keyFile || join(dirname(config.dbPath), 'dkim', `${config.dkim.selector}.pem`), config.dkim);

  if (config.dbPath !== ':memory:') mkdirSync(dirname(config.dbPath), { recursive: true });
  const ctx: Ctx = {
    config,
    db: openDb(config.dbPath),
    mailer: createMailer(config),
    now: Date.now,
    log: (m) => console.log(`${new Date().toISOString()} ${m}`),
  };

  if (config.ai.enabled) ctx.ai = await (await import('./ai/provider.ts')).createAnthropic(config.ai);

  switch (command) {
    case 'poll':
      await runCycle(ctx);
      purge(ctx);
      process.exit(0);
    case 'purge':
      ctx.log(`purge: ${JSON.stringify(purge(ctx))}`);
      process.exit(0);
    case 'backup':
      ctx.log(`backup: ${backup(ctx, Number(process.argv[3] ?? config.backupKeep ?? 14))}`);
      process.exit(0);
    case 'bounce': {
      const chunks: Buffer[] = [];
      for await (const c of process.stdin) chunks.push(c as Buffer);
      const events = parseBounce(Buffer.concat(chunks).toString('utf8'), recipientTagger(config.secret));
      for (const ev of events) handleMailEvent(ctx, ev.email, ev.type);
      ctx.log(`bounce: ${events.length} event(s)`);
      process.exit(0);
    }
    case 'block':
    case 'unblock': {
      const [kind, value, ...reason] = process.argv.slice(3);
      if (!['feed', 'domain', 'address'].includes(kind) || !value) {
        console.error(`Usage: ${command} feed <url> | domain <domain> | address <email>${command === 'block' ? ' [reason]' : ''}`);
        process.exit(2);
      }
      if (command === 'unblock') {
        console.log(unblock(ctx, kind as 'feed' | 'domain' | 'address', value) ? 'unblocked' : 'not found');
      } else if (kind === 'address') {
        console.log(blockAddress(ctx, value) ? 'address blocked and erased' : 'not a valid address');
      } else {
        const r = await block(ctx, kind as 'feed' | 'domain', value, reason.join(' '));
        console.log(r ? `blocked ${r.pattern}: ${r.feeds} feed(s) removed, ${r.notified} subscriber(s) told` : 'not a valid address or domain');
      }
      process.exit(0);
    }
    case 'blocks': {
      const { feeds, addresses } = listBlocks(ctx);
      for (const b of feeds) console.log(`${b.kind.padEnd(6)} ${b.pattern}  ${new Date(b.created_at).toISOString().slice(0, 10)}  ${b.reason}`);
      console.log(`${feeds.length} feed(s) or domain(s); ${addresses} address(es) blocked (kept as fingerprints only)`);
      process.exit(0);
    }
    case 'publisher': {
      const [sub, who, plan, until] = process.argv.slice(3);
      const end = until ? Date.parse(`${until}T23:59:59Z`) : null;
      if (sub !== 'plan' || !who || !(PLANS as readonly string[]).includes(plan ?? '') || (until && !/^\d{4}-\d{2}-\d{2}$/.test(until)) || Number.isNaN(end)) {
        console.error('Usage: publisher plan <email|domain> free|pro|business [until YYYY-MM-DD]');
        process.exitCode = 2;
        break;
      }
      const publisher = findPublisher(ctx, who);
      if (!publisher) {
        console.error('No publisher with this address, or with this verified domain.');
        process.exitCode = 1;
        break;
      }
      setPlan(ctx, publisher.id, plan as Plan, end);
      // Their readers may now get daily digests, or no longer: looked at again on the next round.
      for (const feedId of publisherFeedIds(ctx, publisher.id)) rescheduleFeed(ctx, feedId);
      console.log(`publisher ${publisher.id}: ${plan}${plan !== 'free' ? (end ? ` until ${until}` : ', no end date') : ''}`);
      break;
    }
    case 'reader': {
      const [sub, who, plan, until] = process.argv.slice(3);
      const end = until ? Date.parse(`${until}T23:59:59Z`) : null;
      if (sub !== 'plan' || !who || !(READER_PLANS as readonly string[]).includes(plan ?? '') || (until && !/^\d{4}-\d{2}-\d{2}$/.test(until)) || Number.isNaN(end)) {
        console.error('Usage: reader plan <email> free|daily|watch|focus|questions [until YYYY-MM-DD]');
        process.exitCode = 2;
        break;
      }
      const reader = findReader(ctx, who);
      if (!reader) {
        console.error('No subscriber with this address.');
        process.exitCode = 1;
        break;
      }
      setReaderPlan(ctx, reader.id, plan as ReaderPlan, end);
      console.log(`subscriber ${reader.id}: ${plan}${plan !== 'free' ? (end ? ` until ${until}` : ', no end date') : ''}`);
      break;
    }
    case 'feed': {
      const [sub, url, state] = process.argv.slice(3);
      if (!['sponsor', 'ai'].includes(sub ?? '') || !url || !['on', 'off'].includes(state ?? '')) {
        console.error('Usage: feed sponsor|ai <feed url> on|off');
        process.exitCode = 2;
        break;
      }
      const feed = ctx.db.prepare('SELECT id FROM feeds WHERE url = ?').get(url) as { id: number } | undefined;
      if (!feed) {
        console.error('No feed with this address (it must be followed by someone; use the address shown in "stats").');
        process.exitCode = 1;
        break;
      }
      if (sub === 'ai') {
        ctx.db.prepare('UPDATE feeds SET ai_excluded = ? WHERE id = ?').run(state === 'on' ? 0 : 1, feed.id);
        console.log(`feed ${feed.id}: ${state === 'on' ? 'may be sent to the AI provider' : 'never sent to the AI provider'}`);
        break;
      }
      ctx.db.prepare('UPDATE feeds SET sponsored = ? WHERE id = ?').run(state === 'on' ? 1 : 0, feed.id);
      rescheduleFeed(ctx, feed.id);
      console.log(`feed ${feed.id}: ${state === 'on' ? 'sponsored' : 'not sponsored'}`);
      break;
    }
    case 'feeds': {
      if (process.argv[3] !== 'sponsored') {
        console.error('Usage: feeds sponsored');
        process.exitCode = 2;
        break;
      }
      for (const f of ctx.db.prepare('SELECT id, url, title FROM feeds WHERE sponsored = 1 ORDER BY id').all() as { id: number; url: string; title: string }[]) {
        console.log(`${f.id}\t${f.url}\t${f.title}`);
      }
      break;
    }
    case 'publishers': {
      const now = ctx.now();
      for (const p of listPublishers(ctx)) {
        const until = p.plan_until ? new Date(p.plan_until).toISOString().slice(0, 10) : '';
        const state = p.plan === 'free' ? 'free' : p.plan_until !== null && p.plan_until <= now ? `${p.plan} ended ${until}` : `${p.plan}${until ? ` until ${until}` : ''}`;
        console.log(`${p.id}\t${state}\t${p.email}\t${p.domains || '(no verified domain)'}`);
      }
      break;
    }
    case 'stats':
      console.log(statsText(ctx, Number(process.argv[3] ?? 14)));
      process.exit(0);
    case 'serve':
      break;
    default:
      throw new Error(`Unknown command: ${command}`);
  }

  const server = createServer(ctx).listen(config.port, () => ctx.log(`${config.serviceName} listening on port ${config.port} (${config.baseUrl})`));
  const stop = () => {
    ctx.log('stopping');
    server.close(() => void flushSends().finally(() => process.exit(0)));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
  if (!config.runScheduler) return;

  let lastPurge = 0;
  const tick = async () => {
    try {
      await runCycle(ctx);
      if (ctx.now() - lastPurge > 3600_000) {
        purge(ctx);
        lastPurge = ctx.now();
      }
    } catch (e) {
      ctx.log(`round failed: ${(e as Error).stack}`);
    }
  };
  setInterval(tick, 60_000).unref();
  void tick();
}

/** Creates an RSA 2048 key for DKIM signing (unless it exists) and prints the DNS TXT record. */
function dkimKeygen(keyFile: string, dkim: { domain: string; selector: string }): void {
  if (existsSync(keyFile)) {
    console.log(`${keyFile} already exists: not overwritten.`);
  } else {
    mkdirSync(dirname(keyFile), { recursive: true });
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    writeFileSync(keyFile, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
    console.log(`Private key written to ${keyFile}`);
  }
  const pub = createPublicKey(createPrivateKey(readFileSync(keyFile, 'utf8'))).export({ type: 'spki', format: 'der' }).toString('base64');
  console.log(`\nDNS record to publish:\n\n${dkim.selector}._domainkey.${dkim.domain}. IN TXT "v=DKIM1; k=rsa; p=${pub}"\n`);
  console.log(`Then set DKIM_KEY_FILE=${keyFile} in .env (DKIM_SELECTOR=${dkim.selector}, DKIM_DOMAIN=${dkim.domain}).`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
