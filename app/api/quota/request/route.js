import { NextResponse } from "next/server";
import { getAuthContext, requireInstituteAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { escapeHtml } from "@/lib/sanitize";
import { checkDurableRateLimit, tooManyRequests } from "@/lib/rateLimit.mjs";
import { recordProviderAlert } from "@/lib/alerts.mjs";
import { guardRoute } from "@/lib/monitor.mjs";

export const dynamic = "force-dynamic";

async function handlePOST(request) {
  try {
    const auth = await getAuthContext(request);
    if (auth.error) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    const forbidden = requireInstituteAdmin(auth);
    if (forbidden) return forbidden;

    const admin = createAdminClient();
    const limit = await checkDurableRateLimit(
      admin,
      `quota:req:${auth.instituteId}`,
      3,
      24 * 60 * 60 * 1000
    );
    if (!limit.allowed) {
      return tooManyRequests(
        limit.resetInMs,
        "You have already submitted quota upgrade requests today. Our team will follow up shortly."
      );
    }

    const body = await request.json().catch(() => ({}));
    const requestedMessages = Math.max(0, parseInt(body.requested_messages || "0", 10) || 0);
    const notes = String(body.notes || "").trim().slice(0, 400);

    const inst = auth.institute;
    const msg = `${inst?.name || "Institute"} requested ${
      requestedMessages > 0 ? `+${requestedMessages.toLocaleString("en-IN")} additional` : "higher"
    } WhatsApp credits.${notes ? ` Note: "${notes}"` : ""}`;

    await recordProviderAlert(admin, {
      instituteId: auth.instituteId,
      provider: inst?.whatsapp_provider || "meta",
      alertType: "quota_request",
      severity: "info",
      message: msg,
      metadata: {
        requested_messages: requestedMessages,
        notes,
        requester_email: auth.user.email,
        current_used: inst?.effectiveUsed,
        current_limit: inst?.effectiveLimit,
      },
    });

    const operatorEmail = process.env.GLOBAL_ADMIN_EMAIL || process.env.SUPPORT_EMAIL;
    if (operatorEmail) {
      await sendEmail({
        to: operatorEmail,
        subject: `[Limit Request] ${inst?.name || "Institute"} needs more WhatsApp credits`,
        html: `<p>${escapeHtml(msg)}</p><p>Requested by: ${escapeHtml(auth.user.email)}</p><p>Current usage: ${Number(inst?.effectiveUsed ?? 0)} / ${Number(inst?.effectiveLimit ?? 12000)}</p>`,
      });
    }

    return NextResponse.json({
      success: true,
      message: "Your request has been sent to your account manager. They will update your yearly credit allowance shortly.",
    });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export const POST = guardRoute("Quota request (POST) failed", handlePOST);
