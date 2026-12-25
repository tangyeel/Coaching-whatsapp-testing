import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { guardRoute } from "@/lib/monitor.mjs";
import { isCronAuthorized, runQuotaResetJob } from "@/lib/cronJobs.mjs";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function handleGET(request) {
  if (!isCronAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const result = await runQuotaResetJob(admin);
  return NextResponse.json(result);
}

export const GET = guardRoute("Cron reset quota (GET) failed", handleGET);
