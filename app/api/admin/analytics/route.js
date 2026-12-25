import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPlanDetails } from "@/lib/plans";
import { computeQuotaSnapshot } from "@/lib/quota.mjs";
import { estimateMessageCostPaise } from "@/lib/whatsapp";
import { inferSenderMode } from "@/lib/senderMode.mjs";
import { guardRoute, reportFailure } from "@/lib/monitor.mjs";

export const dynamic = "force-dynamic";

async function handleGET(request) {
  try {
    const authContext = await getAuthContext(request);
    if (!authContext.user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    if (!authContext.isGlobalAdmin) {
      return NextResponse.json({ success: false, error: "Forbidden: Global Admin privileges required" }, { status: 403 });
    }

    const admin = createAdminClient();
    const now = new Date();
    const firstDayThisMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

    const [instRes, studentsRes, auditRes, jobsRes, broadcastsRes, subsRes] = await Promise.all([
      admin.from("institutes").select("*, plan_defaults(*)"),
      admin
        .from("students")
        .select("id", { count: "exact", head: true })
        .is("deleted_at", null)
        .eq("is_active", true),
      admin
        .from("audit_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(10),
      admin
        .from("message_jobs")
        .select("institute_id, success_count, template_key, estimated_cost_paise")
        .gte("created_at", firstDayThisMonth),
      admin
        .from("broadcasts")
        .select("institute_id, sent_count, estimated_cost_paise")
        .gte("created_at", firstDayThisMonth),
      admin
        .from("subscriptions")
        .select("institute_id, amount_paise")
        .eq("status", "paid")
        .gte("created_at", firstDayThisMonth),
    ]);

    if (instRes.error) {
      return NextResponse.json({ success: false, error: instRes.error.message }, { status: 500 });
    }

    const institutes = instRes.data || [];
    const costByInst = new Map();
    for (const j of jobsRes.data || []) {
      const c =
        Number(j.estimated_cost_paise) > 0
          ? Number(j.estimated_cost_paise)
          : estimateMessageCostPaise(j.template_key, j.success_count || 0);
      costByInst.set(j.institute_id, (costByInst.get(j.institute_id) || 0) + c);
    }
    for (const b of broadcastsRes.data || []) {
      const c =
        Number(b.estimated_cost_paise) > 0
          ? Number(b.estimated_cost_paise)
          : estimateMessageCostPaise("broadcast", b.sent_count || 0);
      costByInst.set(b.institute_id, (costByInst.get(b.institute_id) || 0) + c);
    }

    const revByInst = new Map();
    for (const s of subsRes.data || []) {
      revByInst.set(s.institute_id, (revByInst.get(s.institute_id) || 0) + (Number(s.amount_paise) || 0));
    }

    let totalMRR = 0;
    let activeInstitutesCount = 0;
    let suspendedInstitutesCount = 0;
    let totalMessagesThisMonth = 0;
    let totalCostPaise = 0;
    let totalRevenueThisMonthPaise = 0;

    const planCounts = {
      starter: 0,
      growth: 0,
      pro: 0,
      enterprise: 0,
      custom: 0,
    };

    const dormantInstitutes = [];
    const perInstituteEconomics = [];

    institutes.forEach((inst) => {
      if (inst.is_active) {
        activeInstitutesCount++;
        const tier = inst.plan_tier || "starter";
        if (planCounts[tier] !== undefined) planCounts[tier]++;
        totalMRR += getPlanDetails(tier).price_inr || 0;
      } else {
        suspendedInstitutesCount++;
      }

      const snap = computeQuotaSnapshot(inst, now);
      totalMessagesThisMonth += snap.used;

      const costPaise = costByInst.get(inst.id) || 0;
      const revPaise = revByInst.get(inst.id) || 0;
      totalCostPaise += costPaise;
      totalRevenueThisMonthPaise += revPaise;

      const senderMode = inferSenderMode(inst);

      perInstituteEconomics.push({
        id: inst.id,
        name: inst.name,
        slug: inst.slug,
        plan_tier: inst.plan_tier,
        senderMode,
        provider: senderMode === "shared" ? "shared" : inst.whatsapp_provider || "gupshup",
        used: snap.used,
        limit: snap.limit,
        remaining: snap.remaining,
        usagePct: snap.usagePct,
        estimatedCostPaise: costPaise,
        revenueThisMonthPaise: revPaise,
        netMarginPaise: revPaise - costPaise,
      });

      if (inst.is_active && snap.used === 0) {
        dormantInstitutes.push({
          id: inst.id,
          name: inst.name,
          slug: inst.slug,
          tier: inst.plan_tier,
          created_at: inst.created_at,
        });
      }
    });

    perInstituteEconomics.sort((a, b) => b.estimatedCostPaise - a.estimatedCostPaise);

    return NextResponse.json({
      success: true,
      analytics: {
        mrrINR: totalMRR,
        activeInstitutes: activeInstitutesCount,
        suspendedInstitutes: suspendedInstitutesCount,
        totalInstitutes: institutes.length,
        totalStudents: studentsRes.count || 0,
        totalMessagesThisMonth,
        totalCostPaise,
        totalRevenueThisMonthPaise,
        netMarginPaise: totalRevenueThisMonthPaise - totalCostPaise,
        planCounts,
        dormantCount: dormantInstitutes.length,
        dormantInstitutes: dormantInstitutes.slice(0, 5),
        perInstituteEconomics,
        recentAuditEvents: auditRes.data || [],
      },
    });
  } catch (err) {
    await reportFailure("Admin analytics failed", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export const GET = guardRoute("Admin analytics (GET) failed", handleGET);
