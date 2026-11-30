import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendTrialEndingEmail } from "@/lib/trialEmail.mjs";
import { reportFailure } from "@/lib/monitor.mjs";
import { isCronAuthorized, runTrialRemindersJob } from "@/lib/cronJobs.mjs";

export const dynamic = "force-dynamic";

/**
 * Sends one reminder per trial, two days before it ends. Stamp
 * trial_reminder_sent_at so a daily run never repeats the email.
 */
export async function GET(request) {
  try {
    if (!isCronAuthorized(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const admin = createAdminClient();
    const supportEmail = process.env.SUPPORT_EMAIL || "support@coachingpulse.in";
    const result = await runTrialRemindersJob(admin, {
      sendTrialEndingEmail,
      supportEmail,
    });

    return NextResponse.json(result);
  } catch (err) {
    await reportFailure("Trial reminder cron failed", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
