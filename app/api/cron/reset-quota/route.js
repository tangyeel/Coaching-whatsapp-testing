import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { computeCycleRollover } from "@/lib/quota.mjs";
import { guardRoute, reportFailure } from "@/lib/monitor.mjs";
import { markCronRun } from "@/lib/cronHeartbeat.mjs";

export const dynamic = "force-dynamic";

async function handleGET(request) {
  try {
    const cronSecret = process.env.CRON_SECRET;
    const authHeader = request.headers.get("authorization");
    const { searchParams } = new URL(request.url);
    const keyParam = searchParams.get("key");

    if (cronSecret) {
      const isAuthorized =
        authHeader === `Bearer ${cronSecret}` || keyParam === cronSecret;
      if (!isAuthorized) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
    }

    const admin = createAdminClient();
    const now = new Date();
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
      };
      if (rollover.periodEnd) {
        updates.current_period_start = rollover.periodStart;
        updates.current_period_end = rollover.periodEnd;
        updates.billing_anchor_day = rollover.anchorDay;
      }

      const { error: updErr } = await admin
        .from("institutes")
        .update(updates)
        .eq("id", inst.id);

      if (!updErr) {
        renewedNames.push(inst.name);
      }
    }

    await markCronRun(admin, "reset-quota");

    return NextResponse.json({
      success: true,
      timestamp: now.toISOString(),
      resetCount: renewedNames.length,
      institutes: renewedNames,
    });
  } catch (err) {
    await reportFailure("Cron reset quota failed", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export const GET = guardRoute("Cron reset quota (GET) failed", handleGET);
