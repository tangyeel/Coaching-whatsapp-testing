import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { computeQuotaSnapshot } from "@/lib/quota.mjs";
import { inferSenderMode } from "@/lib/senderMode.mjs";
import { logAudit } from "@/lib/audit";
import { guardRoute, reportFailure } from "@/lib/monitor.mjs";

export const dynamic = "force-dynamic";

async function handleGET(request, { params }) {
  try {
    const auth = await getAuthContext(request);
    if (auth.error) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }
    if (!auth.isGlobalAdmin) {
      return NextResponse.json(
        { success: false, error: "Forbidden: Global Admin privileges required" },
        { status: 403 }
      );
    }

    const instituteId = String(params?.id || "").trim();
    if (!instituteId) {
      return NextResponse.json({ success: false, error: "Institute ID is required" }, { status: 400 });
    }

    const admin = createAdminClient();
    const todayStr = new Date().toISOString().slice(0, 10);

    const [
      instRes,
      activeStudentsRes,
      archivedStudentsRes,
      batchesCountRes,
      teachersCountRes,
      batchesRes,
      invoicesRes,
      jobsRes,
      failedRecRes,
      optOutRes,
    ] = await Promise.all([
      admin.from("institutes").select("*, plan_defaults(*)").eq("id", instituteId).maybeSingle(),
      admin
        .from("students")
        .select("id", { count: "exact", head: true })
        .eq("institute_id", instituteId)
        .is("deleted_at", null)
        .eq("is_active", true),
      admin
        .from("students")
        .select("id", { count: "exact", head: true })
        .eq("institute_id", instituteId)
        .not("deleted_at", "is", null),
      admin
        .from("batches")
        .select("id", { count: "exact", head: true })
        .eq("institute_id", instituteId)
        .is("deleted_at", null),
      admin
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("institute_id", instituteId)
        .eq("role", "teacher"),
      admin
        .from("batches")
        .select("id, name, academic_year, created_at")
        .eq("institute_id", instituteId)
        .is("deleted_at", null)
        .order("name", { ascending: true })
        .limit(30),
      admin
        .from("fee_invoices")
        .select("id, invoice_no, title, amount_due, amount_paid, due_date, status, student:students(full_name, guardian_phone)")
        .eq("institute_id", instituteId)
        .neq("status", "cancelled")
        .order("due_date", { ascending: true })
        .limit(500),
      admin
        .from("message_jobs")
        .select("id, template_key, status, total_count, success_count, failed_count, created_at")
        .eq("institute_id", instituteId)
        .order("created_at", { ascending: false })
        .limit(10),
      admin
        .from("message_recipients")
        .select("id, phone, error_message, sent_at, job:message_jobs!inner(institute_id, template_key)")
        .eq("job.institute_id", instituteId)
        .eq("status", "failed")
        .order("sent_at", { ascending: false, nullsFirst: false })
        .limit(10),
      admin
        .from("whatsapp_opt_outs")
        .select("phone_tail", { count: "exact", head: true })
        .in("scope_key", ["shared", instituteId]),
    ]);

    if (instRes.error) {
      return NextResponse.json({ success: false, error: instRes.error.message }, { status: 500 });
    }
    const inst = instRes.data;
    if (!inst) {
      return NextResponse.json({ success: false, error: "Institute not found" }, { status: 404 });
    }

    const senderMode = inferSenderMode(inst);
    const quota = computeQuotaSnapshot(inst);

    // Strip all secrets; return only safe read-only support metadata.
    const safeInstitute = {
      id: inst.id,
      name: inst.name,
      slug: inst.slug,
      plan_tier: inst.plan_tier || "starter",
      is_active: Boolean(inst.is_active),
      senderMode,
      provider: senderMode === "shared" ? "shared" : inst.whatsapp_provider || "gupshup",
      whatsapp_verified_at: inst.whatsapp_verified_at || null,
      contact_person: inst.contact_person || null,
      contact_phone: inst.contact_phone || null,
      contact_whatsapp: inst.contact_whatsapp || null,
      contact_email: inst.contact_email || null,
      current_period_start: inst.current_period_start || null,
      current_period_end: inst.current_period_end || null,
      auto_renew: Boolean(inst.auto_renew),
      created_at: inst.created_at || null,
    };

    const invoices = invoicesRes.data || [];
    let totalDuePaise = 0;
    let totalPaidPaise = 0;
    let overdueCount = 0;
    let overdueBalancePaise = 0;
    const unpaidRows = [];

    for (const inv of invoices) {
      const due = Number(inv.amount_due) || 0;
      const paid = Number(inv.amount_paid) || 0;
      const bal = Math.max(0, due - paid);
      totalDuePaise += due;
      totalPaidPaise += paid;
      if (inv.status !== "paid" && bal > 0) {
        const isOverdue = Boolean(inv.due_date && inv.due_date < todayStr);
        if (isOverdue) {
          overdueCount += 1;
          overdueBalancePaise += bal;
        }
        unpaidRows.push({
          id: inv.id,
          invoice_no: inv.invoice_no,
          title: inv.title,
          student_name: inv.student?.full_name || "Student",
          guardian_phone_tail: String(inv.student?.guardian_phone || "").replace(/\D/g, "").slice(-4),
          amount_due: due,
          amount_paid: paid,
          balance: bal,
          due_date: inv.due_date,
          status: inv.status,
          is_overdue: isOverdue,
        });
      }
    }

    const failedRecipients = (failedRecRes.data || []).map((r) => ({
      id: r.id,
      phone_tail: String(r.phone || "").replace(/\D/g, "").slice(-4),
      template_key: r.job?.template_key || "notification",
      error_message: r.error_message || "Delivery failed",
      sent_at: r.sent_at || null,
    }));

    await logAudit({
      institute_id: instituteId,
      actor_id: auth.user.id,
      actor_email: auth.user.email,
      action: "institute.inspected",
      entity_type: "institute",
      entity_id: instituteId,
      entity_name: inst.name,
      metadata: { read_only: true },
    });

    return NextResponse.json({
      success: true,
      snapshot: {
        institute: safeInstitute,
        counts: {
          activeStudents: activeStudentsRes.count || 0,
          archivedStudents: archivedStudentsRes.count || 0,
          activeBatches: batchesCountRes.count || 0,
          teachers: teachersCountRes.count || 0,
        },
        quota: {
          used: quota.used,
          limit: quota.limit,
          remaining: quota.remaining,
          usagePct: quota.usagePct,
        },
        financials: {
          totalDuePaise,
          totalPaidPaise,
          balancePaise: Math.max(0, totalDuePaise - totalPaidPaise),
          overdueCount,
          overdueBalancePaise,
          invoiceSampledCount: invoices.length,
          invoiceCapped: invoices.length >= 500,
        },
        batches: batchesRes.data || [],
        unpaidInvoices: unpaidRows.slice(0, 15),
        recentJobs: jobsRes.data || [],
        failedRecipients,
        optOutCount: optOutRes.count || 0,
      },
    });
  } catch (err) {
    reportFailure("admin.institute.inspect", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export const GET = guardRoute("GET /api/admin/institutes/[id]/inspect", handleGET);
