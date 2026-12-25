import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getAuthContext, requireGlobalAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { advanceBillingYear } from "@/lib/quota.mjs";
import { currentAcademicYear } from "@/lib/academicYear.mjs";
import { normalizePhone } from "@/lib/utils";
import { logAudit } from "@/lib/audit";
import { guardRoute, reportFailure } from "@/lib/monitor.mjs";

export const dynamic = "force-dynamic";

const VALID_PLANS = new Set(["starter", "growth", "pro"]);

function extractPlanFromNotes(notes) {
  const match = String(notes || "").match(/Plan interest:\s*(starter|growth|pro)\b/i);
  return match ? match[1].toLowerCase() : "starter";
}

function makeSlugBase(name) {
  return (
    String(name || "")
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "institute"
  );
}

/**
 * 1-click onboarding from an inbound institute enquiry (`demo_requests` row).
 * Global Admin only. Provisions the institute, admin account, default batch,
 * bot-proof `/activate` setup link, and marks the enquiry `converted`.
 */
async function handlePOST(request) {
  try {
    const auth = await getAuthContext(request);
    if (auth.error) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    const forbidden = requireGlobalAdmin(auth);
    if (forbidden) return forbidden;

    const body = await request.json().catch(() => ({}));
    const enquiryId = body.enquiry_id || body.id;
    if (!enquiryId) {
      return NextResponse.json({ success: false, error: "enquiry_id is required" }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: lead, error: leadErr } = await admin
      .from("demo_requests")
      .select("*")
      .eq("id", enquiryId)
      .single();

    if (leadErr || !lead) {
      return NextResponse.json({ success: false, error: "Enquiry not found" }, { status: 404 });
    }

    if (lead.status === "converted") {
      return NextResponse.json(
        { success: false, code: "ALREADY_ONBOARDED", error: "This enquiry has already been onboarded." },
        { status: 409 }
      );
    }

    const email = String(body.email || lead.contact_email || "").trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        {
          success: false,
          code: "EMAIL_REQUIRED",
          error: "This enquiry has no valid email address. Use Customize to enter their admin email.",
        },
        { status: 400 }
      );
    }

    const name = String(lead.institute_name || "").trim();
    const adminName = String(lead.contact_name || `${name} Admin`).trim();
    const phone = String(lead.contact_phone || "").trim();
    const requestedPlan = String(body.plan_tier || "").trim().toLowerCase();
    const planTier = VALID_PLANS.has(requestedPlan)
      ? requestedPlan
      : extractPlanFromNotes(lead.notes);

    // 1. Unique slug
    const baseSlug = makeSlugBase(name);
    let slug = baseSlug;
    let counter = 1;
    while (counter < 100) {
      const { data: existing } = await admin
        .from("institutes")
        .select("id")
        .eq("slug", slug)
        .maybeSingle();
      if (!existing) break;
      slug = `${baseSlug}-${counter}`;
      counter += 1;
    }

    const todayStr = new Date().toISOString().split("T")[0];
    const anchorDay = Number(todayStr.split("-")[2]) || 1;
    const cycleEnd = advanceBillingYear(todayStr, anchorDay);

    // 2. Create institute on shared sender mode with active yearly cycle
    const { data: institute, error: instErr } = await admin
      .from("institutes")
      .insert([
        {
          name,
          slug,
          contact_phone: phone || null,
          contact_person: adminName,
          contact_email: email,
          contact_whatsapp: phone || null,
          operator_notes: lead.notes ? `Enquiry notes: ${lead.notes}` : null,
          whatsapp_sender_mode: "shared",
          whatsapp_provider: "meta",
          invoice_prefix: "INV",
          receipt_prefix: "REC",
          plan_tier: planTier,
          billing_status: "active",
          billing_anchor_day: anchorDay,
          current_period_start: todayStr,
          current_period_end: cycleEnd,
          auto_renew: true,
          is_active: true,
        },
      ])
      .select()
      .single();

    if (instErr) {
      return NextResponse.json({ success: false, error: instErr.message }, { status: 500 });
    }

    // 3. Create Supabase Auth user with a high-entropy temporary password
    const tempPassword = crypto.randomBytes(18).toString("base64url");
    const { data: authUser, error: authErr } = await admin.auth.admin.createUser({
      email,
      password: tempPassword,
      email_confirm: true,
      user_metadata: { full_name: adminName },
    });

    if (authErr) {
      await admin.from("institutes").delete().eq("id", institute.id);
      return NextResponse.json({ success: false, error: authErr.message }, { status: 400 });
    }

    // 4. Create admin profile & starter batch
    const { error: profErr } = await admin.from("profiles").upsert({
      id: authUser.user.id,
      institute_id: institute.id,
      role: "institute_admin",
      full_name: adminName,
      email,
      phone: phone || null,
      is_active: true,
      password_changed: false,
    });

    if (profErr) {
      await admin.from("institutes").delete().eq("id", institute.id);
      await admin.auth.admin.deleteUser(authUser.user.id).catch(() => {});
      return NextResponse.json({ success: false, error: profErr.message }, { status: 500 });
    }

    await admin.from("batches").insert([
      {
        institute_id: institute.id,
        name: "Batch 01 - Morning",
        academic_year: currentAcademicYear(),
        is_active: true,
      },
    ]);

    // 5. Generate bot-proof /activate setup link
    let inviteLink = null;
    try {
      const siteUrl = (
        process.env.NEXT_PUBLIC_APP_URL ||
        process.env.NEXT_PUBLIC_SITE_URL ||
        new URL(request.url).origin
      ).replace(/\/+$/, "");

      const { data: linkData } = await admin.auth.admin.generateLink({
        type: "recovery",
        email,
        options: { redirectTo: `${siteUrl}/setup-password` },
      });
      const hashedToken = linkData?.properties?.hashed_token;
      inviteLink = hashedToken
        ? `${siteUrl}/activate?token_hash=${encodeURIComponent(hashedToken)}&type=recovery`
        : linkData?.properties?.action_link || null;
    } catch {
      // Non-blocking
    }

    // 6. Mark enquiry converted
    await admin
      .from("demo_requests")
      .update({ status: "converted" })
      .eq("id", lead.id);

    await logAudit({
      institute_id: institute.id,
      actor_id: auth.user.id,
      actor_email: auth.user.email,
      action: "enquiry.onboarded",
      entity_type: "institute",
      entity_id: institute.id,
      entity_name: institute.name,
      metadata: { enquiry_id: lead.id, plan_tier: planTier, email },
    });

    const whatsappDigits = normalizePhone(phone);
    const shareText = `Hello ${adminName}, your portal for ${name} is ready! Open this link to set your password and start using your dashboard:\n${inviteLink || ""}`;
    const whatsappShareUrl = whatsappDigits
      ? `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(shareText)}`
      : `https://wa.me/?text=${encodeURIComponent(shareText)}`;

    return NextResponse.json({
      success: true,
      institute,
      email,
      link: inviteLink,
      whatsappShareUrl,
      message: `${name} onboarded on the ${planTier} plan!`,
    });
  } catch (err) {
    await reportFailure("1-click enquiry onboard failed", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export const POST = guardRoute("Enquiry 1-click onboard (POST) failed", handlePOST);
