// One round: read the due feeds, then send what is owed.
// A database lock guarantees a single round at a time, even with several processes
// (the server's scheduler plus a manual `poll`, or several app containers later).

import { randomUUID } from 'node:crypto';
import { sendAlerts } from './alerts.ts';
import { prepareBriefings } from './ai/briefing.ts';
import { summarizeEntries } from './ai/summaries.ts';
import type { Ctx } from './context.ts';
import { acquireLock, releaseLock } from './db.ts';
import { sendDeadFeedNotices } from './deadfeeds.ts';
import { sendDigests } from './delivery.ts';
import { pollDueFeeds } from './feeds.ts';
import { nightlyBackup } from './backup.ts';
import { checkAlerts, sendOpsReport } from './ops.ts';
import { defaultVerifyDeps, recheckDomains } from './publishers.ts';
import { sendCeilingNotices } from './schedule.ts';
import { count } from './stats.ts';
import { collectEvents, deliverWebhooks } from './webhooks.ts';
import { renewWebSub } from './websub.ts';

const LOCK_TTL = 30 * 60_000;

/** Returns false if another round was already running. */
export async function runCycle(ctx: Ctx): Promise<boolean> {
  const holder = randomUUID();
  if (!acquireLock(ctx.db, 'cycle', holder, ctx.now(), LOCK_TTL)) {
    ctx.log('previous round still running: nothing to do');
    return false;
  }
  try {
    const polled = await pollDueFeeds(ctx);
    const fresh = polled.filter((p) => p.status === 'new');
    if (polled.length) ctx.log(`read: ${polled.length} feed(s), ${fresh.reduce((n, p) => n + p.newEntries, 0)} new entry(ies)`);
    const alerts = await sendAlerts(ctx).catch((e: Error) => {
      ctx.log(`alerts failed: ${e.message}`);
      return 0;
    });
    if (alerts) ctx.log(`sent: ${alerts} keyword alert(s)`);
    // Before the digests that carry them; the provider's troubles never hold anything back.
    if (ctx.ai) {
      await summarizeEntries(ctx).catch((e: Error) => ctx.log(`AI summaries failed: ${e.message}`));
      const briefs = await prepareBriefings(ctx).catch((e: Error) => {
        ctx.log(`briefings failed: ${e.message}`);
        return 0;
      });
      if (briefs) ctx.log(`prepared: ${briefs} briefing(s)`);
    }
    const dig = await sendDigests(ctx);
    if (dig.mails || dig.failures) ctx.log(`sent: ${dig.mails} digest(s), ${dig.failures} failure(s)`);
    const dead = dig.deferred ? { sent: 0, deferred: true } : await sendDeadFeedNotices(ctx);
    if (dead.sent) ctx.log(`sent: ${dead.sent} dead-feed notice(s)`);
    if (dig.deferred || dead.deferred) {
      ctx.log('sending cap reached: the rest goes out on the next round');
      count(ctx, 'mail.deferred');
    }
    try {
      const file = nightlyBackup(ctx);
      if (file) ctx.log(`backup: ${file}`);
    } catch (e) {
      ctx.log(`nightly backup failed: ${(e as Error).message}`);
    }
    // The operator's report and alerts: never allowed to stop the round.
    await sendOpsReport(ctx).catch((e: Error) => ctx.log(`daily report failed: ${e.message}`));
    await checkAlerts(ctx).catch((e: Error) => ctx.log(`alert check failed: ${e.message}`));
    await sendCeilingNotices(ctx).catch((e: Error) => ctx.log(`ceiling notices failed: ${e.message}`));
    try {
      collectEvents(ctx);
    } catch (e) {
      ctx.log(`webhook events failed: ${(e as Error).message}`);
    }
    await deliverWebhooks(ctx).catch((e: Error) => ctx.log(`webhooks failed: ${e.message}`));
    await renewWebSub(ctx).catch((e: Error) => ctx.log(`WebSub renewal failed: ${e.message}`));
    await recheckDomains(ctx, ctx.publisherVerify ?? defaultVerifyDeps(ctx)).catch((e: Error) => ctx.log(`domain recheck failed: ${e.message}`));
    return true;
  } finally {
    releaseLock(ctx.db, 'cycle', holder);
  }
}
