import {deliveryEnabled} from "@/lib/features.mjs";
import {scanFees} from "@/lib/dispatchWorker";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { OVERDUE_NUDGE_DAYS, splitFeeQueue } from "@/lib/whatsappAlerts.mjs";
import { dispatchOverdueNudges, dispatchPendingFeeNotices } from "@/lib/whatsappSend";
import { reportFailure } from "@/lib/monitor.mjs";
import { markCronRun } from "@/lib/cronHeartbeat.mjs";
import { isCronAuthorized } from "@/lib/cronJobs.mjs";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Fair per-institute cap so one institute's 500-invoice bulk run never starves
// every other institute during the daily cron window.
const MAX_PER_INSTITUTE = 50;
const CRON_TIME_BUDGET_MS = 45000;
const DAY_MS = 24 * 60 * 60 * 1000;

// Only the columns the selection rules read.
const INVOICE_FIELDS =
  "id, student_id, invoice_no, amount_due, amount_paid, due_date, status, notice_sent_at, overdue_nudge_sent_at, student:students(full_name, guardian_name, guardian_phone)";

export async function GET(request) {
  const startedAt = Date.now();
  try {
    if (!isCronAuthorized(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const admin = createAdminClient();
    if(!deliveryEnabled()){
      await markCronRun(admin,"fee-reminders");
      return NextResponse.json({success:true,disabled:true});
    }
    if (process.env.DISPATCH_QUEUE === "true") {
      const result = await scanFees(admin);
      await markCronRun(admin,"fee-reminders");
      return NextResponse.json({success:true,...result});
    }
    const today = new Date().toISOString().split("T")[0];
    const nudgeCutoff = new Date(Date.now() - OVERDUE_NUDGE_DAYS * DAY_MS)
      .toISOString()
      .split("T")[0];

    const deadlineMs = startedAt + CRON_TIME_BUDGET_MS;
    let hitTimeBudget = false;
    let errorCount = 0;

    const { data: institutes, error: instErr } = await admin
      .from("institutes")
      .select("*, plan_defaults(*)")
      .eq("fee_reminder_autopilot", true)
      .eq("is_active", true)
      .order("id", { ascending: true });

    if (instErr) throw instErr;

    let totalNotices = 0;
    let totalNudges = 0;
    let totalSkipped = 0;
    const instituteLogs = [];

    for (const institute of institutes || []) {
      if (Date.now() >= deadlineMs) {
        hitTimeBudget = true;
        instituteLogs.push({ institute: institute.name, skipped: "time budget" });
        break;
      }

      const { data: noticeRows, error: noticeErr } = await admin
        .from("fee_invoices")
        .select(INVOICE_FIELDS)
        .eq("institute_id", institute.id)
        .in("status", ["unpaid", "partial"])
        .is("notice_sent_at", null)
        .order("due_date", { ascending: true })
        .limit(MAX_PER_INSTITUTE);

      if (noticeErr) {
        errorCount += 1;
        instituteLogs.push({ institute: institute.name, error: noticeErr.message });
        continue;
      }

      const nudgeSlots = Math.max(0, MAX_PER_INSTITUTE - (noticeRows?.length || 0));
      let nudgeRows = [];
      if (nudgeSlots > 0) {
        const { data, error: nudgeErr } = await admin
          .from("fee_invoices")
          .select(INVOICE_FIELDS)
          .eq("institute_id", institute.id)
          .in("status", ["unpaid", "partial"])
          .not("notice_sent_at", "is", null)
          .is("overdue_nudge_sent_at", null)
          .lte("due_date", nudgeCutoff)
          .order("due_date", { ascending: true })
          .limit(nudgeSlots);

        if (nudgeErr) {
          errorCount += 1;
          instituteLogs.push({ institute: institute.name, error: nudgeErr.message });
          continue;
        }
        nudgeRows = data || [];
      }

      const { notices, nudges } = splitFeeQueue(
        [...(noticeRows || []), ...nudgeRows],
        today
      );

      let sentNotices = 0;
      let sentNudges = 0;
      let skipped = 0;

      if (notices.length > 0 && Date.now() < deadlineMs) {
        const result = await dispatchPendingFeeNotices({
          admin,
          institute,
          invoices: notices,
          deadlineMs,
        });
        if (result.ok) sentNotices = result.successCount;
        else skipped += notices.length;
      }

      if (nudges.length > 0 && Date.now() < deadlineMs) {
        const result = await dispatchOverdueNudges({
          admin,
          institute,
          invoices: nudges,
          deadlineMs,
        });
        if (result.ok) sentNudges = result.successCount;
        else skipped += nudges.length;
      }

      totalNotices += sentNotices;
      totalNudges += sentNudges;
      totalSkipped += skipped;

      instituteLogs.push({
        institute: institute.name,
        notices: sentNotices,
        nudges: sentNudges,
        skipped,
      });
    }

    if (hitTimeBudget) {
      await reportFailure(
        "Fee reminders cron hit time budget with remaining backlog",
        new Error(`Processed ${instituteLogs.length} institutes in ${Date.now() - startedAt}ms`),
        { severity: "warning" }
      );
    }

    if (errorCount === 0) {
      await markCronRun(admin, "fee-reminders");
    }

    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      totalDispatched: totalNotices + totalNudges,
      totalNotices,
      totalNudges,
      totalSkipped,
      institutes: instituteLogs,
    });
  } catch (err) {
    await reportFailure("Fee reminder cron failed", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
