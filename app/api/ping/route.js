import { createAdminClient } from "@/lib/supabase/admin";
import { guardRoute, reportFailure } from "@/lib/monitor.mjs";
import { CRON_HEARTBEAT_KEYS, isCronAuthorized } from "@/lib/cronJobs.mjs";
import { checkStaleCrons } from "@/lib/cronHeartbeat.mjs";

export const dynamic = "force-dynamic";

async function handleGET(request) {
  try {
    if (!process.env.CRON_SECRET) {
      return Response.json({ error: "CRON_SECRET is not configured" }, { status: 503 });
    }
    if (!isCronAuthorized(request)) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const admin = createAdminClient();
    const { error } = await admin.from("institutes").select("id").limit(1);

    if (error) {
      await reportFailure("Health ping: database unreachable", new Error(error.message), {
        severity: "critical",
      });
      return Response.json({ ok: false, error: error.message }, { status: 500 });
    }

    // External dead-man's-switch: checks all scheduled crons including prune itself.
    const { searchParams } = new URL(request.url);
    const checkCrons = searchParams.get("check_crons") !== "false";
    let staleCrons = [];
    if (checkCrons) {
      const heartbeat = await checkStaleCrons(admin, CRON_HEARTBEAT_KEYS);
      if (!heartbeat.checked) {
        return Response.json({ ok: false, status: "heartbeat_unavailable" }, { status: 503 });
      }
      staleCrons = heartbeat.stale;
    }

    const ok = staleCrons.length === 0;
    return Response.json(
      {
        ok,
        status: ok ? "healthy" : "degraded",
        staleCrons,
        timestamp: new Date().toISOString(),
        message: ok
          ? "Supabase database pinged and all crons are fresh"
          : `Stale crons detected: ${staleCrons.join(", ")}`,
      },
      { status: ok ? 200 : 503 }
    );
  } catch (err) {
    await reportFailure("Health ping failed", err, { severity: "critical" });
    return Response.json({ ok: false, error: err.message }, { status: 500 });
  }
}

export const GET = guardRoute("Ping (GET) failed", handleGET);
