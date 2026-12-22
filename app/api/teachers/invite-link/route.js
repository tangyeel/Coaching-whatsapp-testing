import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { normalizePhone } from "@/lib/utils";
import { guardRoute } from "@/lib/monitor.mjs";

export const dynamic = "force-dynamic";

async function handlePOST(request) {
  try {
    const auth = await getAuthContext(request);
    if (auth.error) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    if (auth.isTeacher) {
      return NextResponse.json({ success: false, error: "Only institute admins can generate invite links" }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const { teacher_id, send_email = false } = body;
    if (!teacher_id) {
      return NextResponse.json({ success: false, error: "teacher_id is required" }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: teacher, error: tErr } = await admin
      .from("profiles")
      .select("id, full_name, email, phone, institute_id")
      .eq("id", teacher_id)
      .eq("institute_id", auth.instituteId)
      .eq("role", "teacher")
      .single();

    if (tErr || !teacher) {
      return NextResponse.json({ success: false, error: "Teacher account not found" }, { status: 404 });
    }

    const siteUrl =
      process.env.NEXT_PUBLIC_APP_URL ||
      process.env.NEXT_PUBLIC_SITE_URL ||
      new URL(request.url).origin;

    const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
      type: "recovery",
      email: teacher.email,
      options: {
        redirectTo: `${siteUrl}/setup-password`,
      },
    });

    if (linkErr) {
      return NextResponse.json({ success: false, error: linkErr.message }, { status: 500 });
    }

    const inviteUrl = linkData?.properties?.action_link;
    const instituteName = auth.institute?.name || "Institute Portal";

    if (send_email && inviteUrl) {
      await sendEmail({
        to: teacher.email,
        subject: `Faculty Portal Invite - ${instituteName}`,
        html: `<p>Hello ${teacher.full_name},</p><p>You have been invited to the <strong>${instituteName}</strong> Faculty Portal. Click below to set your password and sign in:</p><p><a href="${inviteUrl}">${inviteUrl}</a></p>`,
      });
    }

    const phoneDigits = normalizePhone(teacher.phone || "");
    const messageText = `Hello ${teacher.full_name}, here is your ${instituteName} Faculty Portal invite link (set your password to start marking attendance & marks):\n${inviteUrl}`;
    const whatsappShareUrl = phoneDigits
      ? `https://wa.me/${phoneDigits}?text=${encodeURIComponent(messageText)}`
      : `https://wa.me/?text=${encodeURIComponent(messageText)}`;

    return NextResponse.json({
      success: true,
      email: teacher.email,
      link: inviteUrl,
      whatsappShareUrl,
      emailSent: Boolean(send_email),
    });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export const POST = guardRoute("Teachers invite link (POST) failed", handlePOST);
