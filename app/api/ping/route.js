import { createAdminClient } from "@/lib/supabase/admin";
import { guardRoute, reportFailure } from "@/lib/monitor.mjs";

export const dynamic = "force-dynamic";

async function handleGET(request) {
  try {
    const cronSecret = process.env.CRON_SECRET;
    const authHeader = request.headers.get("authorization");
    const { searchParams } = new URL(request.url);
    const keyParam = searchParams.get("key");

    if (!cronSecret) {
      return Response.json({ error: "CRON_SECRET is not configured" }, { status: 503 });
    }
    const isAuthorized = authHeader === `Bearer ${cronSecret}` || keyParam === cronSecret;
    if (!isAuthorized) {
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

    return Response.json({
      ok: true,
      status: "healthy",
      timestamp: new Date().toISOString(),
      message: "Supabase database pinged and active",
    });
  } catch (err) {
    await reportFailure("Health ping failed", err, { severity: "critical" });
    return Response.json({ ok: false, error: err.message }, { status: 500 });
  }
}

export const GET = guardRoute("Ping (GET) failed", handleGET);
