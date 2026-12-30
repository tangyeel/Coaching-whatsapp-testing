import { NextResponse } from "next/server";
import { getAuthContext, requireGlobalAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { escapeHtml } from "@/lib/sanitize";
import { normalizePhone } from "@/lib/utils";
import { guardRoute } from "@/lib/monitor.mjs";

export const dynamic = "force-dynamic";

async function handlePOST(request, { params }) {
  try {
    const auth = await getAuthContext(request);
    if (auth.error) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    const forbidden = requireGlobalAdmin(auth);
    if (forbidden) return forbidden;

    const { id } = params;
    const body = await request.json().catch(() => ({}));
    const { send_email = false } = body;

    const admin = createAdminClient();
    const { data: inst } = await admin
      .from("institutes")
      .select("id, name, contact_whatsapp, contact_phone, contact_email, profiles(id, email, full_name, role, is_active)")
      .eq("id", id)
      .single();

    if (!inst) {
      return NextResponse.json({ success: false, error: "Institute not found" }, { status: 404 });
    }

    const candidates=(inst.profiles||[]).filter(p=>p.role==="institute_admin" && p.is_active);
    const adminProfile=candidates.length===1?candidates[0]:candidates.find(p=>p.id===body.admin_id);
    const targetEmail=adminProfile?.email;
    if (!targetEmail) {
      return NextResponse.json({ success: false, error: "No admin email found for this institute" }, { status: 400 });
    }

    const siteUrl = (
      process.env.NEXT_PUBLIC_APP_URL ||
      process.env.NEXT_PUBLIC_SITE_URL ||
      (process.env.NODE_ENV !== "production" ? new URL(request.url).origin : "")
    ).replace(/\/+$/, "");

    if (!siteUrl) {
      return NextResponse.json(
        { success: false, error: "NEXT_PUBLIC_APP_URL is not configured on the server" },
        { status: 503 }
      );
    }

    const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
      type: "recovery",
      email: targetEmail,
      options: {
        redirectTo: `${siteUrl}/setup-password`,
      },
    });

    if (linkErr) {
      return NextResponse.json({ success: false, error: linkErr.message }, { status: 500 });
    }

    const hashedToken = linkData?.properties?.hashed_token;
    const inviteUrl = hashedToken
      ? `${siteUrl}/activate?token_hash=${encodeURIComponent(hashedToken)}&type=recovery`
      : linkData?.properties?.action_link;

    if (send_email && inviteUrl) {
      await sendEmail({
        to: targetEmail,
        subject: `Your Portal Setup Link - ${inst.name}`,
        html: `<p>Hello ${escapeHtml(adminProfile?.full_name || "Admin")},</p><p>Click below to set your permanent password and open the <strong>${escapeHtml(inst.name)}</strong> portal:</p><p><a href="${escapeHtml(inviteUrl)}">${escapeHtml(inviteUrl)}</a></p>`,
      });
    }

    const whatsappDigits = normalizePhone(inst.contact_whatsapp || inst.contact_phone || "");
    const messageText = `Hello ${adminProfile?.full_name || "Sir/Ma'am"}, here is your portal activation link for ${inst.name} (set your permanent password to begin):\n${inviteUrl}`;
    const whatsappShareUrl = whatsappDigits
      ? `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(messageText)}`
      : `https://wa.me/?text=${encodeURIComponent(messageText)}`;

    return NextResponse.json({
      success: true,
      email: targetEmail,
      link: inviteUrl,
      whatsappShareUrl,
      emailSent: Boolean(send_email),
    });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export const POST = guardRoute("Admin institutes invite link (POST) failed", handlePOST);
