import { computeCycleRollover } from "./quota.mjs";
import { checkStaleCrons, markCronRun } from "./cronHeartbeat.mjs";
import { reportFailure } from "./monitor.mjs";
import { safeCompare } from "./whatsappSignature.mjs";

const DAY_MS = 24 * 60 * 60 * 1000;
const MESSAGE_RETENTION_DAYS = 90;
const AUDIT_RETENTION_DAYS = 365;
const ALERT_RETENTION_DAYS = 90;
const MAX_JOBS_PER_RUN = 500;

export const CRON_HEARTBEAT_KEYS = [
  "fee-reminders",
  "reset-quota",
  "prune",
];

function daysAgoIso(days, nowMs = Date.now()) {
  return new Date(nowMs - days * DAY_MS).toISOString();
}

/**
 * Verifies CRON_SECRET via Authorization Bearer header or `?key=` query param.
 * Fails closed when CRON_SECRET is unset, so an open endpoint never runs jobs.
 */
export function isCronAuthorized(request, cronSecret = process.env.CRON_SECRET) {
  if (!cronSecret) return false;
  const authHeader = request.headers.get("authorization") || "";
  const { searchParams } = new URL(request.url);
  const keyParam = searchParams.get("key") || "";
  return (
    safeCompare(authHeader, `Bearer ${cronSecret}`) ||
    (Boolean(keyParam) && safeCompare(keyParam, cronSecret))
  );
}

/**
 * Evaluates all institutes for monthly/custom billing cycle rollover, resets
 * `messages_sent_this_month` when a cycle rolls over, and stamps the heartbeat.
 */
export async function runQuotaResetJob(admin, { now = new Date() } = {}) {
  const today = now.toISOString().split("T")[0];

  const { data: institutes, error: fetchErr } = await admin
    .from("institutes")
    .select(
      "id, name, is_active, billing_status, billing_anchor_day, current_period_start, current_period_end, auto_renew, messages_sent_this_month, messages_month_reset_at"
    );

  if (fetchErr) throw fetchErr;

  const renewedNames = [];

  for (const inst of institutes || []) {
    const rollover = computeCycleRollover(inst, now);
    if (!rollover.rolledOver) continue;

    const updates = {
      messages_sent_this_month: 0,
      messages_month_reset_at: today,
      low_quota_alert_sent_at: null,
      exhausted_quota_alert_sent_at: null,
    };
    if (rollover.periodEnd) {
      updates.current_period_start = rollover.periodStart;
      updates.current_period_end = rollover.periodEnd;
      updates.billing_anchor_day = rollover.anchorDay;
    }

    // CAS guard on period/reset marker so a concurrent inline rollover isn't overwritten.
    let updateQuery = admin.from("institutes").update(updates).eq("id", inst.id);
    if (typeof updateQuery?.eq === "function") {
      if (inst.current_period_end) {
        updateQuery = updateQuery.eq("current_period_end", inst.current_period_end);
      } else if (inst.messages_month_reset_at) {
        updateQuery = updateQuery.eq("messages_month_reset_at", inst.messages_month_reset_at);
      }
    }

    const { error: updErr } = await updateQuery;

    if (!updErr) {
      renewedNames.push(inst.name);
    }
  }

  await markCronRun(admin, "reset-quota");

  return {
    success: true,
    timestamp: now.toISOString(),
    resetCount: renewedNames.length,
    institutes: renewedNames,
  };
}

/**
 * Prunes expired retention rows (message payloads > 90d, audit > 365d,
 * resolved alerts > 90d), records the prune heartbeat, and checks for stale crons.
 */
export async function runPruneJob(admin, { nowMs = Date.now(), checkHeartbeat = true } = {}) {
  const result = { recipients: 0, audit: 0, alerts: 0, webhookEvents: 0, rateLimits: 0, errors: [] };

  try {
    // Only select jobs that haven't been pruned yet so retention never stalls after 500 old jobs.
    let oldJobs = null;
    const prunedRes = await admin
      .from("message_jobs")
      .select("id")
      .is("pruned_at", null)
      .lt("created_at", daysAgoIso(MESSAGE_RETENTION_DAYS, nowMs))
      .order("created_at", { ascending: true })
      .limit(MAX_JOBS_PER_RUN);

    if (prunedRes.error && /pruned_at/i.test(prunedRes.error.message || "")) {
      const legacyRes = await admin
        .from("message_jobs")
        .select("id")
        .lt("created_at", daysAgoIso(MESSAGE_RETENTION_DAYS, nowMs))
        .limit(MAX_JOBS_PER_RUN);
      oldJobs = legacyRes.data;
    } else {
      oldJobs = prunedRes.data;
    }

    if (oldJobs && oldJobs.length > 0) {
      const jobIds = oldJobs.map((job) => job.id);
      const { count } = await admin
        .from("message_recipients")
        .delete({ count: "exact" })
        .in("job_id", jobIds);
      result.recipients = count || 0;

      // Mark these jobs pruned so future daily runs advance to newer expired jobs.
      await admin
        .from("message_jobs")
        .update({ pruned_at: new Date(nowMs).toISOString() })
        .in("id", jobIds);
    }

    // Mark jobs stuck in 'processing' for over 2 hours as 'failed' so dashboards stay accurate.
    await admin
      .from("message_jobs")
      .update({ status: "failed", updated_at: new Date(nowMs).toISOString() })
      .eq("status", "processing")
      .lt("created_at", new Date(nowMs - 2 * 60 * 60 * 1000).toISOString());
  } catch (err) {
    result.errors.push(`recipients: ${err.message}`);
  }

  try {
    const { count } = await admin
      .from("audit_logs")
      .delete({ count: "exact" })
      .lt("created_at", daysAgoIso(AUDIT_RETENTION_DAYS, nowMs));
    result.audit = count || 0;
  } catch (err) {
    result.errors.push(`audit: ${err.message}`);
  }

  try {
    const { count } = await admin
      .from("provider_alerts")
      .delete({ count: "exact" })
      .eq("resolved", true)
      .lt("created_at", daysAgoIso(ALERT_RETENTION_DAYS, nowMs));
    result.alerts = count || 0;
  } catch (err) {
    result.errors.push(`alerts: ${err.message}`);
  }

  try {
    const { count, error } = await admin
      .from("whatsapp_webhook_events")
      .delete({ count: "exact" })
      .lt("created_at", daysAgoIso(1, nowMs));
    if (!error || error.code !== "42P01") {
      result.webhookEvents = count || 0;
    }
  } catch {
    // Ignore until the dedupe migration has run.
  }

  try {
    const { count, error } = await admin
      .from("rate_limits")
      .delete({ count: "exact" })
      .lt("window_start", daysAgoIso(1, nowMs));
    if (!error || error.code !== "42P01") {
      result.rateLimits = count || 0;
    }
  } catch {
    // Ignore until the rate_limits migration has run.
  }

  await markCronRun(admin, "prune");
  const heartbeat = checkHeartbeat
    ? await checkStaleCrons(admin, CRON_HEARTBEAT_KEYS)
    : { stale: [] };

  return {
    success: true,
    ...result,
    stale: heartbeat.stale || [],
  };
}

/**
 * Unified daily maintenance runner used to stay within Vercel Hobby's 2-cron
 * project limit while keeping per-job error isolation and individual heartbeats.
 */
export async function runDailyMaintenanceJob(admin, { now = new Date() } = {}) {
  const summary = {
    success: true,
    timestamp: now.toISOString(),
    quotaReset: null,
    prune: null,
    errors: [],
  };

  try {
    summary.quotaReset = await runQuotaResetJob(admin, { now });
  } catch (err) {
    summary.success = false;
    summary.errors.push(`reset-quota: ${err.message}`);
    await reportFailure("Daily cron: quota reset failed", err);
  }

  try {
    summary.prune = await runPruneJob(admin, { nowMs: now.getTime(), checkHeartbeat: true });
    if (summary.prune.errors?.length) {
      summary.errors.push(...summary.prune.errors);
    }
  } catch (err) {
    summary.success = false;
    summary.errors.push(`prune: ${err.message}`);
    await reportFailure("Daily cron: prune failed", err);
  }

  return summary;
}
