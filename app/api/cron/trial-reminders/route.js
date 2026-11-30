import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendTrialEndingEmail } from "@/lib/trialEmail.mjs";
import { reportFailure } from "@/lib/monitor.mjs";
import { markCronRun } from "@/lib/cronHeartbeat.mjs";

export const dynamic = "force-dynamic";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Sends one reminder per trial, two days before it ends. Stamp
 * trial_reminder_sent_at so a daily run never repeats the email.
 */
export async function GET(request) {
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
    const supportEmail = process.env.SUPPORT_EMAIL || "support@coachingpulse.in";
    const now = Date.now();
    const windowEnd = now + 2 * DAY_MS;

    const { data: institutes, error } = await admin
      .from("institutes")
      .select("id, name, contact_email, trial_ends_at, trial_reminder_sent_at")
      .not("trial_ends_at", "is", null)
      .is("trial_reminder_sent_at", null)
      .eq("is_active", true);

    if (error) throw error;

    let sent = 0;
    let skipped = 0;
    const logs = [];

    for (const institute of institutes || []) {
      const endsAt = new Date(institute.trial_ends_at).getTime();
      if (Number.isNaN(endsAt) || endsAt <= now || endsAt > windowEnd) continue;

      const result = await sendTrialEndingEmail({
        admin,
        institute,
        trialEndsAt: institute.trial_ends_at,
        supportEmail,
      });

      if (result.success) {
        sent += 1;
        await admin
          .from("institutes")
          .update({ trial_reminder_sent_at: new Date().toISOString() })
          .eq("id", institute.id);
      } else {
        skipped += 1;
      }
      logs.push({ institute: institute.name, sent: Boolean(result.success), error: result.error || null });
    }

    await markCronRun(admin, "trial-reminders");

    return NextResponse.json({ success: true, sent, skipped, institutes: logs });
  } catch (err) {
    await reportFailure("Trial reminder cron failed", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
