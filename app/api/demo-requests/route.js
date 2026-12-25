import { NextResponse } from "next/server";
import { getAuthContext, requireGlobalAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { sendTelegramAlert } from "@/lib/telegram.mjs";
import { getSharedSenderConfig, sendWhatsAppTextReply } from "@/lib/whatsapp";
import { escapeHtml } from "@/lib/sanitize";
import { checkDurableRateLimit, getClientIp, tooManyRequests } from "@/lib/rateLimit.mjs";
import { guardRoute, reportFailure } from "@/lib/monitor.mjs";

export const dynamic = "force-dynamic";

const ALLOWED_STATUSES = new Set(["new", "contacted", "converted", "archived"]);

async function notifyOperatorWhatsApp(admin, text) {
  const shared = getSharedSenderConfig();
  if (!shared.configured) return;

  const providerConfig = {
    ...shared,
    provider: "meta",
    senderMode: "shared",
  };

  let targetPhone = String(process.env.OPERATOR_WHATSAPP_PHONE || "").replace(/\D/g, "");
  if (!targetPhone) {
    try {
      const { data: admins } = await admin
        .from("admin_whatsapp_numbers")
        .select("phone")
        .eq("is_active", true)
        .limit(1);
      targetPhone = String(admins?.[0]?.phone || "").replace(/\D/g, "");
    } catch {
      return;
    }
  }
  if (!targetPhone) return;
  if (targetPhone.length === 10) targetPhone = `91${targetPhone}`;

  try {
    await sendWhatsAppTextReply({
      providerConfig,
      recipientPhone: targetPhone,
      text,
    });
  } catch (err) {
    console.warn("[Enquiry] Operator WhatsApp notify skipped:", err.message);
  }
}

async function handleGET(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  const forbidden = requireGlobalAdmin(auth);
  if (forbidden) return forbidden;

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("demo_requests")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(150);

  if (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
  return NextResponse.json({ success: true, data: data || [] });
}

async function handlePATCH(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  const forbidden = requireGlobalAdmin(auth);
  if (forbidden) return forbidden;

  const body = await request.json().catch(() => ({}));
  const id = body.id;
  const status = String(body.status || "").trim().toLowerCase();

  if (!id || !ALLOWED_STATUSES.has(status)) {
    return NextResponse.json(
      { success: false, error: "Valid enquiry id and status (new, contacted, converted, archived) are required." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("demo_requests")
    .update({ status })
    .eq("id", id)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
  return NextResponse.json({ success: true, data });
}

async function handlePOST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const {
      institute_name,
      contact_name,
      contact_phone,
      contact_email,
      student_count_estimate,
      plan_tier,
      notes,
      website,
    } = body;

    // Silent honeypot trap for automated form bots.
    if (website && String(website).trim().length > 0) {
      return NextResponse.json({
        success: true,
        message: "Enquiry submitted! Our team will contact you shortly.",
      });
    }

    const cleanInstitute = String(institute_name || "").trim().slice(0, 120);
    const cleanContact = String(contact_name || "").trim().slice(0, 120);
    const cleanPhone = String(contact_phone || "").trim().slice(0, 20);
    const cleanEmail = String(contact_email || "").trim().toLowerCase().slice(0, 160);
    const cleanPlan = String(plan_tier || "").trim().toLowerCase().slice(0, 40);
    const cleanStudents = student_count_estimate
      ? String(student_count_estimate).trim().slice(0, 40)
      : "";
    const rawNotes = String(notes || "").trim().slice(0, 500);
    const cleanNotes = [cleanPlan ? `Plan interest: ${cleanPlan}` : "", rawNotes]
      .filter(Boolean)
      .join(" | ")
      .slice(0, 500);

    if (!cleanInstitute || !cleanContact || !cleanPhone) {
      return NextResponse.json(
        { success: false, error: "Please provide institute name, your name, and contact phone number." },
        { status: 400 }
      );
    }

    const admin = createAdminClient();

    // Durable Postgres rate limit per IP (5 enquiries/hour) to protect Resend & Telegram.
    const ipLimit = await checkDurableRateLimit(
      admin,
      `demo:ip:${getClientIp(request)}`,
      5,
      60 * 60 * 1000
    );
    if (!ipLimit.allowed) {
      return tooManyRequests(
        ipLimit.resetInMs,
        "We already have your recent enquiry. Our team will reach out shortly, or call us directly."
      );
    }

    const { data, error } = await admin
      .from("demo_requests")
      .insert({
        institute_name: cleanInstitute,
        contact_name: cleanContact,
        contact_phone: cleanPhone,
        contact_email: cleanEmail,
        student_count_estimate: cleanStudents || null,
        notes: cleanNotes,
        status: "new",
      })
      .select()
      .single();

    if (error) {
      await reportFailure("Enquiry DB insert failed", new Error(error.message), { severity: "warning" });
      return NextResponse.json(
        { success: false, error: "Could not save your enquiry right now. Please try again." },
        { status: 500 }
      );
    }

    const notifyLines = [
      `Institute: ${cleanInstitute}`,
      `Contact: ${cleanContact}`,
      `Phone: ${cleanPhone}`,
      cleanEmail ? `Email: ${cleanEmail}` : "",
      cleanPlan ? `Plan: ${cleanPlan}` : "",
      cleanStudents ? `Students: ${cleanStudents}` : "",
      rawNotes ? `Notes: ${rawNotes}` : "",
    ].filter(Boolean);

    // 1. Instant Telegram alert with full enquiry details
    await sendTelegramAlert({
      title: `New Institute Enquiry: ${cleanInstitute}`,
      severity: "info",
      lines: notifyLines,
    });

    // 2. Email notification via Resend (escaped HTML)
    const notifyEmail =
      process.env.GLOBAL_ADMIN_EMAIL ||
      process.env.SUPPORT_EMAIL ||
      process.env.NEXT_PUBLIC_SUPPORT_EMAIL;
    if (notifyEmail) {
      await sendEmail({
        to: notifyEmail,
        subject: `[New Enquiry] ${cleanInstitute} (${cleanContact})`,
        html: `
          <h2>New Institute Enquiry</h2>
          <p><strong>Institute:</strong> ${escapeHtml(cleanInstitute)}</p>
          <p><strong>Contact:</strong> ${escapeHtml(cleanContact)}</p>
          <p><strong>Phone:</strong> ${escapeHtml(cleanPhone)}</p>
          <p><strong>Email:</strong> ${escapeHtml(cleanEmail || "N/A")}</p>
          <p><strong>Plan Interest:</strong> ${escapeHtml(cleanPlan || "Not specified")}</p>
          <p><strong>Estimated Students:</strong> ${escapeHtml(cleanStudents || "N/A")}</p>
          <p><strong>Notes:</strong> ${escapeHtml(rawNotes || "None")}</p>
        `,
      });
    }

    // 3. Best-effort WhatsApp alert to operator's personal/admin number via shared sender
    await notifyOperatorWhatsApp(
      admin,
      `*New Institute Enquiry*\n${notifyLines.join("\n")}`
    );

    return NextResponse.json({
      success: true,
      message: "Request filled! Our team has received your enquiry and will contact you shortly.",
      lead_id: data?.id || null,
    });
  } catch (err) {
    await reportFailure("Enquiry submission failed", err);
    return NextResponse.json(
      { success: false, error: "Could not submit your enquiry. Please try again." },
      { status: 500 }
    );
  }
}

export const GET = guardRoute("Enquiries (GET) failed", handleGET);
export const PATCH = guardRoute("Enquiries (PATCH) failed", handlePATCH);
export const POST = guardRoute("Enquiries (POST) failed", handlePOST);
