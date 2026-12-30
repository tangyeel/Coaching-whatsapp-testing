import { getAuthContext, publicInstitute, requireInstituteAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { advanceBillingYear, computeQuotaSnapshot } from "@/lib/quota.mjs";
import { estimateMessageCostPaise } from "@/lib/whatsapp";
import { guardRoute } from "@/lib/monitor.mjs";
import { normalizeGstin, isValidGstin } from "@/lib/feePackages.mjs";
import { normalizeSenderMode } from "@/lib/senderMode.mjs";

async function handleGET(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });
  if (!auth.isGlobalAdmin) return Response.json({ error: "Forbidden: Global Admin only" }, { status: 403 });

  const { searchParams } = new URL(request.url);
  const includeStats = searchParams.get("stats") === "true";
  const admin = createAdminClient();

  if (includeStats) {
    const { data: institutes, error: instErr } = await admin
      .from("institutes")
      .select(`
        *,
        plan_defaults(*),
        batches_count:batches(count),
        students_count:students(count),
        profiles(id, full_name, email, role, is_active, password_changed)
      `)
      .order("created_at", { ascending: false });

    if (instErr) return Response.json({ error: instErr.message }, { status: 500 });

    const { count: totalStudents } = await admin
      .from("students")
      .select("*", { count: "exact", head: true })
      .is("deleted_at", null)
      .eq("is_active", true);

    const { count: totalTeachers } = await admin
      .from("profiles")
      .select("*", { count: "exact", head: true })
      .eq("role", "teacher")
      .eq("is_active", true);

    const now = new Date();
    const firstDayThisMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    const firstDayPrevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString();

    const [thisMonthJobsRes, prevMonthJobsRes, thisMonthBroadcastsRes, thisMonthSubsRes, alertsRes] =
      await Promise.all([
        admin
          .from("message_jobs")
          .select("institute_id, success_count, template_key, estimated_cost_paise, created_at")
          .gte("created_at", firstDayThisMonth),
        admin
          .from("message_jobs")
          .select("success_count")
          .gte("created_at", firstDayPrevMonth)
          .lt("created_at", firstDayThisMonth),
        admin
          .from("broadcasts")
          .select("institute_id, sent_count, estimated_cost_paise, created_at")
          .gte("created_at", firstDayThisMonth),
        admin
          .from("subscriptions")
          .select("institute_id, amount_paise, status, created_at")
          .eq("status", "paid")
          .gte("created_at", firstDayThisMonth),
        admin
          .from("provider_alerts")
          .select("institute_id")
          .eq("resolved", false),
      ]);

    const thisMonthJobs = thisMonthJobsRes.data || [];
    const prevMonthJobs = prevMonthJobsRes.data || [];
    const thisMonthBroadcasts = thisMonthBroadcastsRes.data || [];
    const thisMonthSubs = thisMonthSubsRes.data || [];
    const openAlerts = alertsRes.data || [];

    const costByInst = new Map();
    for (const j of thisMonthJobs) {
      const cost =
        Number(j.estimated_cost_paise) > 0
          ? Number(j.estimated_cost_paise)
          : estimateMessageCostPaise(j.template_key, j.success_count || 0);
      costByInst.set(j.institute_id, (costByInst.get(j.institute_id) || 0) + cost);
    }
    for (const b of thisMonthBroadcasts) {
      const cost =
        Number(b.estimated_cost_paise) > 0
          ? Number(b.estimated_cost_paise)
          : estimateMessageCostPaise("broadcast", b.sent_count || 0);
      costByInst.set(b.institute_id, (costByInst.get(b.institute_id) || 0) + cost);
    }

    const revByInst = new Map();
    for (const s of thisMonthSubs) {
      revByInst.set(s.institute_id, (revByInst.get(s.institute_id) || 0) + (Number(s.amount_paise) || 0));
    }

    const alertCountByInst = new Map();
    for (const a of openAlerts) {
      if (a.institute_id) {
        alertCountByInst.set(a.institute_id, (alertCountByInst.get(a.institute_id) || 0) + 1);
      }
    }

    const messagesThisMonth =
      thisMonthJobs.reduce((acc, j) => acc + (j.success_count || 0), 0) +
      thisMonthBroadcasts.reduce((acc, b) => acc + (b.sent_count || 0), 0);
    const messagesPrevMonth = prevMonthJobs.reduce((acc, j) => acc + (j.success_count || 0), 0);

    const fourteenDaysAgo = new Date();
    fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);

    let totalEstimatedCostPaise = 0;
    let totalRevenueThisMonthPaise = 0;

    // Batch-fetch latest message_jobs activity in one query (eliminates N+1 loop)
    const instituteIds = (institutes || []).map((i) => i.id).filter(Boolean);
    const latestJobByInst = new Map();
    if (instituteIds.length > 0) {
      const { data: recentJobs } = await admin
        .from("message_jobs")
        .select("institute_id, created_at")
        .in("institute_id", instituteIds)
        .order("created_at", { ascending: false })
        .limit(Math.max(200, instituteIds.length * 10));

      for (const job of recentJobs || []) {
        if (job.institute_id && !latestJobByInst.has(job.institute_id)) {
          latestJobByInst.set(job.institute_id, job.created_at);
        }
      }
    }

    const formattedInstitutes = (institutes || []).map((inst) => {
      const lastActivity = latestJobByInst.get(inst.id) || inst.created_at;
      const isDormant =
        new Date(lastActivity) < fourteenDaysAgo && (inst.students_count?.[0]?.count || 0) > 0;

      const snapshot = computeQuotaSnapshot(inst, now);
      const estimatedCostPaise = costByInst.get(inst.id) || 0;
      const revenueThisMonthPaise = revByInst.get(inst.id) || 0;
      totalEstimatedCostPaise += estimatedCostPaise;
      totalRevenueThisMonthPaise += revenueThisMonthPaise;

      return {
        ...inst,
        effectiveLimit: snapshot.limit,
        effectiveUsed: snapshot.used,
        remaining: snapshot.remaining,
        quotaRemaining: snapshot.remaining,
        usagePct: snapshot.usagePct,
        estimatedCostPaise,
        revenueThisMonthPaise,
        netMarginPaise: revenueThisMonthPaise - estimatedCostPaise,
        unresolvedAlerts: alertCountByInst.get(inst.id) || 0,
        lastActivity,
        isDormant,
        studentCount: inst.students_count?.[0]?.count || 0,
        batchCount: inst.batches_count?.[0]?.count || 0,
      };
    });

    const activeCount = formattedInstitutes.filter((i) => i.is_active).length;
    const dormantCount = formattedInstitutes.filter((i) => i.isDormant).length;

    return Response.json({
      success: true,
      platform: {
        totalInstitutes: formattedInstitutes.length,
        activeInstitutes: activeCount,
        dormantInstitutes: dormantCount,
        totalStudents: totalStudents || 0,
        totalTeachers: totalTeachers || 0,
        messagesThisMonth,
        messagesPrevMonth,
        totalEstimatedCostPaise,
        totalRevenueThisMonthPaise,
        totalNetMarginPaise: totalRevenueThisMonthPaise - totalEstimatedCostPaise,
        unresolvedAlertCount: openAlerts.length,
      },
      institutes: formattedInstitutes,
    });
  }

  const { data, error } = await admin
    .from("institutes")
    .select(`
      *,
      plan_defaults(*),
      batches_count:batches(count),
      students_count:students(count),
      profiles(id, full_name, email, role, is_active)
    `)
    .order("created_at", { ascending: false });

  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ data });
}

async function handlePOST(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });
  if (!auth.isGlobalAdmin) return Response.json({ error: "Forbidden: Global Admin only" }, { status: 403 });

  const body = await request.json();
  const {
    name,
    admin_name,
    email,
    password,
    whatsapp_sender_mode,
    whatsapp_provider = "gupshup",
    gupshup_api_key,
    gupshup_app_name,
    gupshup_app_id,
    gupshup_source_number,
    whatsapp_token,
    phone_number_id,
    address,
    contact_phone,
    contact_person,
    contact_email,
    contact_whatsapp,
    operator_notes,
    invoice_prefix,
    receipt_prefix,
    plan_tier = "starter",
    msg_limit_override = null,
    current_period_start,
    current_period_end,
    auto_renew = true,
  } = body;

  if (!name?.trim() || !email?.trim() || !password) {
    return Response.json({ error: "Institute name, admin email, and password are required" }, { status: 400 });
  }

  const slug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") +
    "-" +
    Math.floor(100 + Math.random() * 900);

  // The sender mode decides which name parents see. It defaults to the shared
  // CoachingPulse number, and an explicit mode always wins over inference.
  const senderMode =
    normalizeSenderMode(whatsapp_sender_mode) ||
    (gupshup_app_name?.trim() ? "custom" : "shared");

  const admin = createAdminClient();
  const todayStr = new Date().toISOString().split("T")[0];
  const cycleStart = current_period_start || todayStr;
  const anchorDay = Number(cycleStart.split("-")[2]) || 1;
  const cycleEnd = current_period_end || advanceBillingYear(cycleStart, anchorDay);

  const { data: institute, error: instErr } = await admin
    .from("institutes")
    .insert([
      {
        name: name.trim(),
        slug,
        address: address?.trim() || null,
        contact_phone: contact_phone?.trim() || null,
        contact_person: contact_person?.trim() || admin_name?.trim() || null,
        contact_email: contact_email?.trim() || email.trim(),
        contact_whatsapp: contact_whatsapp?.trim() || contact_phone?.trim() || null,
        operator_notes: operator_notes?.trim() || null,
        whatsapp_sender_mode: senderMode,
        whatsapp_provider:
          senderMode === "shared" ? "meta" : whatsapp_provider === "meta" ? "meta" : "gupshup",
        gupshup_api_key: gupshup_api_key?.trim() || null,
        gupshup_app_name: gupshup_app_name?.trim() || null,
        gupshup_app_id: gupshup_app_id?.trim() || null,
        gupshup_source_number: gupshup_source_number?.trim() || null,
        whatsapp_token: whatsapp_token?.trim() || null,
        phone_number_id: phone_number_id?.trim() || null,
        invoice_prefix: (invoice_prefix || "INV").toUpperCase(),
        receipt_prefix: (receipt_prefix || "REC").toUpperCase(),
        plan_tier: plan_tier || "starter",
        msg_limit_override:
          msg_limit_override !== null && msg_limit_override !== undefined && msg_limit_override !== ""
            ? Math.max(0, parseInt(msg_limit_override, 10) || 0)
            : null,
        billing_status: "active",
        billing_anchor_day: anchorDay,
        current_period_start: cycleStart,
        current_period_end: cycleEnd,
        auto_renew: Boolean(auto_renew),
        is_active: true,
      },
    ])
    .select()
    .single();

  if (instErr) return Response.json({ error: instErr.message }, { status: 500 });

  const { data: authUser, error: authErr } = await admin.auth.admin.createUser({
    email: email.trim(),
    password: password,
    email_confirm: true,
  });

  if (authErr) {
    await admin.from("institutes").delete().eq("id", institute.id);
    return Response.json({ error: authErr.message }, { status: 400 });
  }

  const { error: profErr } = await admin.from("profiles").upsert({
    id: authUser.user.id,
    institute_id: institute.id,
    role: "institute_admin",
    full_name: admin_name?.trim() || `${name} Admin`,
    email: email.trim(),
    is_active: true,
    password_changed: false,
  });

  if (profErr) {
    return Response.json({ error: profErr.message }, { status: 500 });
  }

  await admin.from("batches").insert([
    {
      institute_id: institute.id,
      name: "Batch 01 - Morning",
      academic_year: "2026-2027",
      is_active: true,
    },
  ]);

  let inviteLink = null;
  try {
    const siteUrl = (
      process.env.NEXT_PUBLIC_APP_URL ||
      process.env.NEXT_PUBLIC_SITE_URL ||
      new URL(request.url).origin
    ).replace(/\/+$/, "");
    const { data: linkData } = await admin.auth.admin.generateLink({
      type: "recovery",
      email: email.trim(),
      options: { redirectTo: `${siteUrl}/setup-password` },
    });
    const hashedToken = linkData?.properties?.hashed_token;
    inviteLink = hashedToken
      ? `${siteUrl}/activate?token_hash=${encodeURIComponent(hashedToken)}&type=recovery`
      : linkData?.properties?.action_link || null;
  } catch {
    // Non-blocking
  }

  return Response.json({
    success: true,
    institute,
    inviteLink,
    message: `Institute ${name} provisioned successfully!`,
  });
}

async function handlePATCH(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });
  const forbidden = requireInstituteAdmin(auth, "Only institute admins can update institute settings");
  if (forbidden) return forbidden;

  const body = await request.json();
  const {
    id,
    is_active,
    whatsapp_sender_mode,
    whatsapp_provider,
    gupshup_api_key,
    gupshup_app_name,
    gupshup_app_id,
    gupshup_source_number,
    whatsapp_token,
    phone_number_id,
    name,
    address,
    contact_phone,
    contact_person,
    contact_email,
    contact_whatsapp,
    operator_notes,
    invoice_prefix,
    receipt_prefix,
    fee_reminder_autopilot,
    banner_color,
    gstin,
    gst_rate_percent,
  } = body;

  const targetId = id || auth.instituteId;
  if (!targetId) return Response.json({ error: "Institute ID required" }, { status: 400 });

  if (!auth.isGlobalAdmin && auth.instituteId !== targetId) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  const updates = {};
  if (name !== undefined) updates.name = name;
  if (address !== undefined) updates.address = address;
  if (contact_phone !== undefined) updates.contact_phone = contact_phone;
  if (contact_person !== undefined) updates.contact_person = contact_person?.trim() || null;
  if (contact_email !== undefined) updates.contact_email = contact_email?.trim() || null;
  if (contact_whatsapp !== undefined) updates.contact_whatsapp = contact_whatsapp?.trim() || null;
  if (invoice_prefix !== undefined) updates.invoice_prefix = invoice_prefix;
  if (receipt_prefix !== undefined) updates.receipt_prefix = receipt_prefix;
  if (fee_reminder_autopilot !== undefined) updates.fee_reminder_autopilot = Boolean(fee_reminder_autopilot);
  if (banner_color !== undefined) updates.banner_color = banner_color;
  if (gstin !== undefined) {
    const clean = normalizeGstin(gstin);
    if (clean && !isValidGstin(clean)) {
      return Response.json({ error: "Enter a valid 15 character GSTIN, or leave it blank" }, { status: 400 });
    }
    updates.gstin = clean || null;
  }
  if (gst_rate_percent !== undefined && gst_rate_percent !== null && gst_rate_percent !== "") {
    const rate = Number(gst_rate_percent);
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
      return Response.json({ error: "GST rate must be between 0 and 100" }, { status: 400 });
    }
    updates.gst_rate_percent = rate;
  }

  if (auth.isGlobalAdmin) {
    if (typeof body.dispatch_paused === "boolean") updates.dispatch_paused = body.dispatch_paused;
    if (is_active !== undefined) updates.is_active = is_active;
    if (whatsapp_provider !== undefined) {
      updates.whatsapp_provider = whatsapp_provider === "meta" ? "meta" : "gupshup";
    }
    if (whatsapp_sender_mode !== undefined) {
      const mode = normalizeSenderMode(whatsapp_sender_mode) || "shared";
      updates.whatsapp_sender_mode = mode;
      // Keep the legacy provider column truthful for older screens: the shared
      // number is Meta direct, a custom number keeps whatever it uses.
      updates.whatsapp_provider =
        mode === "shared" ? "meta" : updates.whatsapp_provider || "gupshup";
    }
    if (gupshup_api_key !== undefined) updates.gupshup_api_key = gupshup_api_key?.trim() || null;
    if (gupshup_app_name !== undefined) updates.gupshup_app_name = gupshup_app_name?.trim() || null;
    if (gupshup_app_id !== undefined) updates.gupshup_app_id = gupshup_app_id?.trim() || null;
    if (gupshup_source_number !== undefined) updates.gupshup_source_number = gupshup_source_number?.trim() || null;
    if (whatsapp_token !== undefined) updates.whatsapp_token = whatsapp_token;
    if (phone_number_id !== undefined) updates.phone_number_id = phone_number_id;
    if (operator_notes !== undefined) updates.operator_notes = operator_notes?.trim() || null;
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("institutes")
    .update(updates)
    .eq("id", targetId)
    .select()
    .single();

  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({
    success: true,
    data: auth.isGlobalAdmin ? data : publicInstitute(data),
  });
}

export const GET = guardRoute("Admin institutes (GET) failed", handleGET);

export const POST = guardRoute("Admin institutes (POST) failed", handlePOST);

export const PATCH = guardRoute("Admin institutes (PATCH) failed", handlePATCH);
