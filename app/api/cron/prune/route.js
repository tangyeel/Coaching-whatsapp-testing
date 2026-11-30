import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { reportFailure } from "@/lib/monitor.mjs";
import { checkStaleCrons, markCronRun } from "@/lib/cronHeartbeat.mjs";

export const dynamic = "force-dynamic";

const DAY_MS = 24 * 60 * 60 * 1000;
const MESSAGE_RETENTION_DAYS = 90;
const AUDIT_RETENTION_DAYS = 365;
const ALERT_RETENTION_DAYS = 90;
const MAX_JOBS_PER_RUN = 500;

function daysAgo(days) {
  return new Date(Date.now() - days * DAY_MS).toISOString();
}

// Daily housekeeping. Message payload snapshots and audit rows are what make the
// database grow, so they are trimmed on a fixed window. Everything here is
// additive: a failed step reports and the next run retries.
export async function GET(request) {
  try {
    const cronSecret = process.env.CRON_SECRET;
    const authHeader = request.headers.get("authorization");
    const { searchParams } = new URL(request.url);
    const keyParam = searchParams.get("key");

    if (cronSecret) {
      const isAuthorized = authHeader === `Bearer ${cronSecret}` || keyParam === cronSecret;
      if (!isAuthorized) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const admin = createAdminClient();
    const result = { recipients: 0, audit: 0, alerts: 0, errors: [] };

    try {
      const { data: oldJobs } = await admin
        .from("message_jobs")
        .select("id")
        .lt("created_at", daysAgo(MESSAGE_RETENTION_DAYS))
        .limit(MAX_JOBS_PER_RUN);

      if (oldJobs && oldJobs.length > 0) {
        const { count } = await admin
          .from("message_recipients")
          .delete({ count: "exact" })
          .in("job_id", oldJobs.map((job) => job.id))
          .neq("status", "queued");
        result.recipients = count || 0;
      }
    } catch (err) {
      result.errors.push(`recipients: ${err.message}`);
    }

    try {
      const { count } = await admin
        .from("audit_logs")
        .delete({ count: "exact" })
        .lt("created_at", daysAgo(AUDIT_RETENTION_DAYS));
      result.audit = count || 0;
    } catch (err) {
      result.errors.push(`audit: ${err.message}`);
    }

    try {
      const { count } = await admin
        .from("provider_alerts")
        .delete({ count: "exact" })
        .eq("resolved", true)
        .lt("created_at", daysAgo(ALERT_RETENTION_DAYS));
      result.alerts = count || 0;
    } catch (err) {
      result.errors.push(`alerts: ${err.message}`);
    }

    await markCronRun(admin, "prune");
    const heartbeat = await checkStaleCrons(admin, [
      "fee-reminders",
      "trial-reminders",
      "reset-quota",
      "prune",
    ]);

    return NextResponse.json({ success: true, ...result, stale: heartbeat.stale || [] });
  } catch (err) {
    await reportFailure("Retention prune failed", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
