import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendTrialEndingEmail } from "@/lib/trialEmail.mjs";
import { guardRoute } from "@/lib/monitor.mjs";
import { isCronAuthorized, runDailyMaintenanceJob } from "@/lib/cronJobs.mjs";

export const dynamic = "force-dynamic";

async function handleGET(request) {
  if (!isCronAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const supportEmail = process.env.SUPPORT_EMAIL || "support@coachingpulse.in";
  const summary = await runDailyMaintenanceJob(admin, {
    sendTrialEndingEmail,
    supportEmail,
  });

  return NextResponse.json(summary);
}

export const GET = guardRoute("Daily maintenance cron failed", handleGET);
