import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { guardRoute } from "@/lib/monitor.mjs";
import { isCronAuthorized, runDailyMaintenanceJob } from "@/lib/cronJobs.mjs";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function handleGET(request) {
  if (!isCronAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const summary = await runDailyMaintenanceJob(admin);
  return NextResponse.json(summary,{status:summary.success?200:503});
}

export const GET = guardRoute("Daily maintenance cron failed", handleGET);
