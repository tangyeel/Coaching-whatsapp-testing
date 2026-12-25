import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseRupeesToPaise } from "@/lib/money.mjs";
import { advanceBillingYear } from "@/lib/quota.mjs";
import { logAudit } from "@/lib/audit";
import { guardRoute } from "@/lib/monitor.mjs";

export const dynamic = "force-dynamic";

const VALID_METHODS = ["upi", "bank_transfer", "cash", "cheque", "other"];
const VALID_STATUSES = ["paid", "pending", "failed"];

async function handleGET(request) {
  try {
    const auth = await getAuthContext(request);
    if (auth.error) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    if (!auth.isGlobalAdmin) {
      return NextResponse.json({ success: false, error: "Forbidden: Global Admin only" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const instituteId = searchParams.get("institute_id");
    const limit = Math.min(200, Math.max(10, parseInt(searchParams.get("limit") || "100", 10) || 100));

    const admin = createAdminClient();
    let query = admin
      .from("subscriptions")
      .select("*, institute:institutes(id, name, slug, plan_tier, contact_phone, contact_email, contact_whatsapp)")
      .order("created_at", { ascending: false })
      .limit(limit);

    if (instituteId) {
      query = query.eq("institute_id", instituteId);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    const rows = data || [];
    const now = new Date();
    const currentMonthPrefix = now.toISOString().slice(0, 7);

    let totalCollectedPaise = 0;
    let monthCollectedPaise = 0;
    let pendingCount = 0;

    for (const row of rows) {
      if (row.status === "paid") {
        totalCollectedPaise += Number(row.amount_paise) || 0;
        if (String(row.created_at || "").slice(0, 7) === currentMonthPrefix) {
          monthCollectedPaise += Number(row.amount_paise) || 0;
        }
      } else if (row.status === "pending") {
        pendingCount++;
      }
    }

    return NextResponse.json({
      success: true,
      payments: rows,
      summary: {
        totalCollectedPaise,
        monthCollectedPaise,
        pendingCount,
        totalRecords: rows.length,
      },
    });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

async function handlePOST(request) {
  try {
    const auth = await getAuthContext(request);
    if (auth.error) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    if (!auth.isGlobalAdmin) {
      return NextResponse.json({ success: false, error: "Forbidden: Global Admin only" }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const {
      institute_id,
      plan_tier = "starter",
      amount_inr,
      payment_method = "upi",
      reference_no = "",
      status = "paid",
      billing_period_start,
      billing_period_end,
      notes = "",
      renew_cycle = true,
      reset_usage = true,
      auto_renew = true,
      msg_limit_override,
    } = body;

    if (!institute_id) {
      return NextResponse.json({ success: false, error: "Institute is required" }, { status: 400 });
    }

    const amountPaise = parseRupeesToPaise(amount_inr);
    if (amountPaise === null || amountPaise < 0) {
      return NextResponse.json({ success: false, error: "Enter a valid non-negative INR amount" }, { status: 400 });
    }

    const safeMethod = VALID_METHODS.includes(payment_method) ? payment_method : "other";
    const safeStatus = VALID_STATUSES.includes(status) ? status : "paid";

    const admin = createAdminClient();
    const { data: inst, error: instErr } = await admin
      .from("institutes")
      .select("id, name, plan_tier, billing_anchor_day, current_period_start, current_period_end")
      .eq("id", institute_id)
      .single();

    if (instErr || !inst) {
      return NextResponse.json({ success: false, error: "Institute not found" }, { status: 404 });
    }

    const todayStr = new Date().toISOString().split("T")[0];
    const startDate = billing_period_start || inst.current_period_start || todayStr;
    const anchorDay = inst.billing_anchor_day || Number(startDate.split("-")[2]) || 1;
    const endDate = billing_period_end || advanceBillingYear(startDate, anchorDay);

    const { data: payment, error: insertErr } = await admin
      .from("subscriptions")
      .insert({
        institute_id,
        plan_tier: plan_tier || inst.plan_tier || "starter",
        amount_paise: amountPaise,
        currency: "INR",
        payment_method: safeMethod,
        reference_no: reference_no?.trim() || null,
        status: safeStatus,
        valid_from: new Date(`${startDate}T00:00:00Z`).toISOString(),
        valid_until: new Date(`${endDate}T23:59:59Z`).toISOString(),
        billing_period_start: startDate,
        billing_period_end: endDate,
        notes: notes?.trim() || null,
        recorded_by: auth.profile?.id || null,
      })
      .select()
      .single();

    if (insertErr) {
      return NextResponse.json({ success: false, error: insertErr.message }, { status: 500 });
    }

    // When a paid record is logged with renew_cycle, activate/extend custom yearly cycle
    if (safeStatus === "paid" && renew_cycle) {
      const instUpdates = {
        plan_tier: plan_tier || inst.plan_tier,
        billing_status: "active",
        auto_renew: Boolean(auto_renew),
        current_period_start: startDate,
        current_period_end: endDate,
        billing_anchor_day: anchorDay,
        trial_ends_at: null,
        is_active: true,
      };

      if (reset_usage) {
        instUpdates.messages_sent_this_month = 0;
        instUpdates.messages_month_reset_at = todayStr;
        instUpdates.low_quota_alert_sent_at = null;
        instUpdates.exhausted_quota_alert_sent_at = null;
      }

      if (
        msg_limit_override !== undefined &&
        msg_limit_override !== null &&
        msg_limit_override !== ""
      ) {
        const parsedOverride = parseInt(msg_limit_override, 10);
        if (!isNaN(parsedOverride)) {
          instUpdates.msg_limit_override = Math.max(0, parsedOverride);
        }
      }

      await admin.from("institutes").update(instUpdates).eq("id", institute_id);
    }

    await logAudit({
      institute_id,
      actor_id: auth.profile?.id,
      actor_email: auth.user.email,
      action: "payment.recorded",
      entity_type: "subscription",
      entity_id: payment.id,
      entity_name: inst.name,
      metadata: {
        amount_paise: amountPaise,
        payment_method: safeMethod,
        reference_no: reference_no?.trim() || null,
        status: safeStatus,
        plan_tier: payment.plan_tier,
        billing_period_start: startDate,
        billing_period_end: endDate,
      },
    });

    return NextResponse.json({
      success: true,
      payment,
      message: `Recorded ₹${(amountPaise / 100).toLocaleString("en-IN")} (${safeMethod.toUpperCase()}) for ${inst.name}`,
    });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

async function handlePATCH(request) {
  try {
    const auth = await getAuthContext(request);
    if (auth.error) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    if (!auth.isGlobalAdmin) {
      return NextResponse.json({ success: false, error: "Forbidden: Global Admin only" }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const { id, status, reference_no, notes } = body;
    if (!id) {
      return NextResponse.json({ success: false, error: "Payment ID is required" }, { status: 400 });
    }

    const updates = {};
    if (status && VALID_STATUSES.includes(status)) updates.status = status;
    if (reference_no !== undefined) updates.reference_no = reference_no?.trim() || null;
    if (notes !== undefined) updates.notes = notes?.trim() || null;

    const admin = createAdminClient();
    const { data, error } = await admin
      .from("subscriptions")
      .update(updates)
      .eq("id", id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, payment: data });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export const GET = guardRoute("Admin payments (GET) failed", handleGET);

export const POST = guardRoute("Admin payments (POST) failed", handlePOST);

export const PATCH = guardRoute("Admin payments (PATCH) failed", handlePATCH);
