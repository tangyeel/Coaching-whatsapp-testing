import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { recordProviderAlert } from "@/lib/alerts.mjs";
import { guardRoute } from "@/lib/monitor.mjs";

export const dynamic = "force-dynamic";

async function handlePOST(request) {
  try {
    const auth = await getAuthContext(request);
    if (auth.error) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    if (!auth.isInstituteAdmin && !auth.isGlobalAdmin) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const requestedMessages = Math.max(0, parseInt(body.requested_messages || "0", 10) || 0);
    const notes = String(body.notes || "").trim().slice(0, 400);

    const admin = createAdminClient();
    const inst = auth.institute;
    const msg = `${inst?.name || "Institute"} requested ${
      requestedMessages > 0 ? `+${requestedMessages.toLocaleString("en-IN")} additional` : "higher"
    } WhatsApp credits.${notes ? ` Note: "${notes}"` : ""}`;

    await recordProviderAlert(admin, {
      instituteId: auth.instituteId,
      provider: inst?.whatsapp_provider || "gupshup",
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

    const operatorEmail = process.env.GLOBAL_ADMIN_EMAIL;
    if (operatorEmail) {
      await sendEmail({
        to: operatorEmail,
        subject: `[Limit Request] ${inst?.name || "Institute"} needs more WhatsApp credits`,
        html: `<p>${msg}</p><p>Requested by: ${auth.user.email}</p><p>Current usage: ${inst?.effectiveUsed ?? 0} / ${inst?.effectiveLimit ?? 12000}</p>`,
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
