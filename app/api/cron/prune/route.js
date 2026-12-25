import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { reportFailure } from "@/lib/monitor.mjs";
import { isCronAuthorized, runPruneJob } from "@/lib/cronJobs.mjs";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Daily housekeeping. Message payload snapshots and audit rows are what make the
// database grow, so they are trimmed on a fixed window. Everything here is
// additive: a failed step reports and the next run retries.
export async function GET(request) {
  try {
    if (!isCronAuthorized(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const admin = createAdminClient();
    const result = await runPruneJob(admin);
    return NextResponse.json(result);
  } catch (err) {
    await reportFailure("Retention prune failed", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
