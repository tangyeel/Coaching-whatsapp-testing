import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { OVERDUE_NUDGE_DAYS, splitFeeQueue } from "@/lib/whatsappAlerts.mjs";
import { dispatchOverdueNudges, dispatchPendingFeeNotices } from "@/lib/whatsappSend";
import { reportFailure } from "@/lib/monitor.mjs";
import { markCronRun } from "@/lib/cronHeartbeat.mjs";

export const dynamic = "force-dynamic";

// A run is capped so a 500 invoice bulk import cannot exhaust the function
// timeout. The next daily run picks up whatever is left.
const MAX_PER_RUN = 200;
const CRON_TIME_BUDGET_MS = 7000;
const DAY_MS = 24 * 60 * 60 * 1000;

// Only the columns the selection rules read.
const INVOICE_FIELDS =
  "id, student_id, invoice_no, amount_due, amount_paid, due_date, status, notice_sent_at, overdue_nudge_sent_at, student:students(full_name, guardian_name, guardian_phone)";

export async function GET(request) {
  const startedAt = Date.now();
  try {
    const cronSecret = process.env.CRON_SECRET;
    const authHeader = request.headers.get("authorization");
    const { searchParams } = new URL(request.url);
    const keyParam = searchParams.get("key");

    if (cronSecret) {
      const isAuthorized = authHeader === `Bearer ${cronSecret}` || keyParam === cronSecret;
      if (!isAuthorized) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
    }

    const admin = createAdminClient();
    const today = new Date().toISOString().split("T")[0];
    const nudgeCutoff = new Date(Date.now() - OVERDUE_NUDGE_DAYS * DAY_MS)
      .toISOString()
      .split("T")[0];

    const { data: institutes, error: instErr } = await admin
      .from("institutes")
      .select("*, plan_defaults(*)")
      .eq("fee_reminder_autopilot", true)
      .eq("is_active", true);

    if (instErr) throw instErr;

    let totalNotices = 0;
    let totalNudges = 0;
    let totalSkipped = 0;
    const instituteLogs = [];

    for (const institute of institutes || []) {
      if (Date.now() - startedAt > CRON_TIME_BUDGET_MS) {
        instituteLogs.push({ institute: institute.name, skipped: "time budget" });
        break;
      }

      // Query only invoices that still owe something. Ordering the whole table
      // by due_date used to fill the window with already-noticed invoices, so
      // newer ones were never reached.
      const { data: noticeRows, error: noticeErr } = await admin
        .from("fee_invoices")
        .select(INVOICE_FIELDS)
        .eq("institute_id", institute.id)
        .in("status", ["unpaid", "partial"])
        .is("notice_sent_at", null)
        .order("due_date", { ascending: true })
        .limit(MAX_PER_RUN);

      if (noticeErr) {
        instituteLogs.push({ institute: institute.name, error: noticeErr.message });
        continue;
      }

      const nudgeSlots = Math.max(0, MAX_PER_RUN - (noticeRows?.length || 0));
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

      // One due notice per invoice: either this run or the invoice save sends
      // it, and whichever goes first stamps notice_sent_at so it never repeats.
      if (notices.length > 0) {
        const result = await dispatchPendingFeeNotices({ admin, institute, invoices: notices });
        if (result.ok) sentNotices = result.successCount;
        else skipped += notices.length;
      }

      // One nudge, seven days past due, never again.
      if (nudges.length > 0) {
        const result = await dispatchOverdueNudges({ admin, institute, invoices: nudges });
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

    await markCronRun(admin, "fee-reminders");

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
