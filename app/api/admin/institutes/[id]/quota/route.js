import { getAuthContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { advanceBillingMonth, computeQuotaSnapshot } from "@/lib/quota.mjs";
import { trialEndTimestamp } from "@/lib/trial.mjs";
import { sendTrialAssignedEmail } from "@/lib/trialEmail.mjs";
import { syncAlertsAfterQuotaChange } from "@/lib/alerts.mjs";
import { logAudit } from "@/lib/audit";
import { guardRoute } from "@/lib/monitor.mjs";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

async function handlePATCH(request, { params }) {
  try {
    const auth = await getAuthContext(request);
    if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });
    if (!auth.isGlobalAdmin) {
      return Response.json({ error: "Forbidden: Global Admin only" }, { status: 403 });
    }

    const { id } = params;
    if (!id) return Response.json({ error: "Institute ID required" }, { status: 400 });

    const admin = createAdminClient();
    const { data: currentInst, error: curErr } = await admin
      .from("institutes")
      .select("*, plan_defaults(*)")
      .eq("id", id)
      .single();

    if (curErr || !currentInst) {
      return Response.json({ error: "Institute not found" }, { status: 404 });
    }

    const body = await request.json();
    const {
      plan_tier,
      msg_limit_override,
      messages_sent_this_month,
      current_period_start,
      current_period_end,
      billing_anchor_day,
      auto_renew,
      billing_status,
      trial_ends_at,
      action,
    } = body;

    const updates = {};
    const todayStr = new Date().toISOString().split("T")[0];

    if (plan_tier !== undefined) {
      const validTiers = ["starter", "growth", "pro", "enterprise", "custom"];
      if (!validTiers.includes(plan_tier)) {
        return Response.json(
          { error: `Invalid plan tier. Must be one of: ${validTiers.join(", ")}` },
          { status: 400 }
        );
      }
      updates.plan_tier = plan_tier;
    }

    if (msg_limit_override !== undefined) {
      if (msg_limit_override === null || msg_limit_override === "" || isNaN(Number(msg_limit_override))) {
        updates.msg_limit_override = null;
      } else {
        updates.msg_limit_override = Math.max(0, parseInt(msg_limit_override, 10));
      }
    }

    if (messages_sent_this_month !== undefined && messages_sent_this_month !== "") {
      const parsedUsed = parseInt(messages_sent_this_month, 10);
      if (!isNaN(parsedUsed)) {
        updates.messages_sent_this_month = Math.max(0, parsedUsed);
      }
    }

    if (current_period_start !== undefined) {
      if (current_period_start === null || current_period_start === "") {
        updates.current_period_start = null;
      } else if (!ISO_DATE_RE.test(String(current_period_start))) {
        return Response.json({ error: "Invalid cycle start date (expected YYYY-MM-DD)" }, { status: 400 });
      } else {
        updates.current_period_start = String(current_period_start);
      }
    }

    if (current_period_end !== undefined) {
      if (current_period_end === null || current_period_end === "") {
        updates.current_period_end = null;
      } else if (!ISO_DATE_RE.test(String(current_period_end))) {
        return Response.json({ error: "Invalid next renewal date (expected YYYY-MM-DD)" }, { status: 400 });
      } else {
        updates.current_period_end = String(current_period_end);
      }
    }

    if (billing_anchor_day !== undefined && billing_anchor_day !== null && billing_anchor_day !== "") {
      const parsedAnchor = parseInt(billing_anchor_day, 10);
      if (!isNaN(parsedAnchor)) {
        updates.billing_anchor_day = Math.max(1, Math.min(31, parsedAnchor));
      }
    } else if (updates.current_period_start && !currentInst.billing_anchor_day) {
      updates.billing_anchor_day = Number(updates.current_period_start.split("-")[2]);
    }

    if (auto_renew !== undefined) {
      updates.auto_renew = Boolean(auto_renew);
    }

    if (billing_status !== undefined) {
      const validStatuses = ["active", "paused", "stopped", "trial"];
      if (!validStatuses.includes(billing_status)) {
        return Response.json(
          { error: `Invalid billing status. Must be one of: ${validStatuses.join(", ")}` },
          { status: 400 }
        );
      }
      updates.billing_status = billing_status;
    }

    // Trials are granted manually: set a date here, clear it to remove the gate.
    if (trial_ends_at !== undefined) {
      if (trial_ends_at === null || trial_ends_at === "") {
        updates.trial_ends_at = null;
      } else if (!ISO_DATE_RE.test(String(trial_ends_at))) {
        return Response.json({ error: "Invalid trial end date (expected YYYY-MM-DD)" }, { status: 400 });
      } else {
        updates.trial_ends_at = trialEndTimestamp(String(trial_ends_at));
        const newDay = String(trial_ends_at).slice(0, 10);
        const oldDay = String(currentInst.trial_ends_at || "").slice(0, 10);
        // A fresh date deserves a fresh reminder, even if a prior one was sent.
        if (newDay !== oldDay) updates.trial_reminder_sent_at = null;
      }
    }

    if (action === "renew_now") {
      const baseStart =
        updates.current_period_end ||
        (currentInst.current_period_end && currentInst.current_period_end >= todayStr
          ? currentInst.current_period_end
          : todayStr);
      const anchor =
        updates.billing_anchor_day ||
        currentInst.billing_anchor_day ||
        Number(baseStart.split("-")[2]);
      const nextEnd = advanceBillingMonth(baseStart, anchor);

      updates.current_period_start = baseStart;
      updates.current_period_end = nextEnd;
      updates.billing_anchor_day = anchor;
      updates.messages_sent_this_month = 0;
      updates.messages_month_reset_at = todayStr;
      updates.billing_status = "active";
      updates.auto_renew = auto_renew !== undefined ? Boolean(auto_renew) : true;
      updates.trial_ends_at = null;
      updates.low_quota_alert_sent_at = null;
      updates.exhausted_quota_alert_sent_at = null;
    } else if (action === "stop_subscription") {
      updates.billing_status = "stopped";
      updates.auto_renew = false;
    } else if (action === "resume_subscription") {
      const start = currentInst.current_period_start || todayStr;
      const anchor = currentInst.billing_anchor_day || Number(start.split("-")[2]);
      const end =
        currentInst.current_period_end && currentInst.current_period_end > todayStr
          ? currentInst.current_period_end
          : advanceBillingMonth(todayStr, anchor);

      updates.current_period_start = start;
      updates.current_period_end = end;
      updates.billing_anchor_day = anchor;
      updates.billing_status = "active";
      updates.auto_renew = true;
    } else if (action === "reset_usage") {
      updates.messages_sent_this_month = 0;
      updates.messages_month_reset_at = todayStr;
      updates.low_quota_alert_sent_at = null;
      updates.exhausted_quota_alert_sent_at = null;
    }

    const { data, error } = await admin
      .from("institutes")
      .update(updates)
      .eq("id", id)
      .select("*, plan_defaults(*)")
      .single();

    if (error) return Response.json({ error: error.message }, { status: 500 });

    // Automatically recalculate leftover allowance & sync/clear quota alert flags
    const snapshot = computeQuotaSnapshot(data);
    await syncAlertsAfterQuotaChange(admin, id, {
      used: snapshot.used,
      limit: snapshot.limit,
    });

    const enrichedData = {
      ...data,
      effectiveLimit: snapshot.limit,
      effectiveUsed: snapshot.used,
      remaining: snapshot.remaining,
      quotaRemaining: snapshot.remaining,
      usagePct: snapshot.usagePct,
    };

    // Tell the director their trial is live instead of waiting for them to log in.
    let trialEmail = null;
    const trialAssigned =
      trial_ends_at !== undefined &&
      Boolean(updates.trial_ends_at) &&
      String(updates.trial_ends_at).slice(0, 10) !==
        String(currentInst.trial_ends_at || "").slice(0, 10);
    if (trialAssigned) {
      try {
        trialEmail = await sendTrialAssignedEmail({
          admin,
          institute: data,
          trialEndsAt: data.trial_ends_at,
          supportEmail: process.env.SUPPORT_EMAIL || "support@coachingpulse.in",
        });
      } catch (emailErr) {
        trialEmail = { success: false, error: emailErr.message };
      }
    }

    await logAudit({
      institute_id: id,
      actor_id: auth.profile?.id,
      actor_email: auth.user.email,
      action: action ? `subscription.${action}` : "quota.updated",
      entity_type: "institute",
      entity_id: id,
      entity_name: data.name,
      metadata: {
        plan_tier: data.plan_tier,
        effective_limit: snapshot.limit,
        used: snapshot.used,
        leftover: snapshot.remaining,
        billing_status: data.billing_status,
        auto_renew: data.auto_renew,
        current_period_start: data.current_period_start,
        current_period_end: data.current_period_end,
      },
    });

    const msgMap = {
      renew_now: `Renewed ${data.name} until ${data.current_period_end} and reset usage to 0 (${snapshot.remaining.toLocaleString("en-IN")} leftover).`,
      stop_subscription: `Subscription manually stopped for ${data.name}. Outbound sends paused.`,
      resume_subscription: `Subscription resumed with monthly auto-renewal for ${data.name}.`,
      reset_usage: `Monthly usage counter reset to 0 for ${data.name} (${snapshot.remaining.toLocaleString("en-IN")} leftover).`,
    };

    return Response.json({
      success: true,
      data: enrichedData,
      metrics: snapshot,
      trialEmail,
      message:
        msgMap[action] ||
        `Updated ${data.name}: ${snapshot.limit.toLocaleString("en-IN")} limit · ${snapshot.used.toLocaleString("en-IN")} used · ${snapshot.remaining.toLocaleString("en-IN")} leftover`,
    });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}

export const PATCH = guardRoute("Admin institutes quota (PATCH) failed", handlePATCH);
