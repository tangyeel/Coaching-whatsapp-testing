import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { guardRoute } from "@/lib/monitor.mjs";

export const dynamic = "force-dynamic";

async function handleGET(request) {
  try {
    const auth = await getAuthContext(request);
    if (auth.error) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    if (!auth.isGlobalAdmin) {
      return NextResponse.json({ success: false, error: "Forbidden: Global Admin only" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const includeResolved = searchParams.get("include_resolved") === "true";
    const instituteId = searchParams.get("institute_id");
    const limit = Math.min(200, Math.max(20, parseInt(searchParams.get("limit") || "80", 10) || 80));

    const admin = createAdminClient();
    let query = admin
      .from("provider_alerts")
      .select("*, institute:institutes(id, name, slug, contact_whatsapp, contact_phone, contact_email)")
      .order("created_at", { ascending: false })
      .limit(limit);

    if (!includeResolved) query = query.eq("resolved", false);
    if (instituteId) query = query.eq("institute_id", instituteId);

    const { data, error } = await query;

    if (error) {
      // Fallback gracefully if provider_alerts migration hasn't run yet
      const { data: auditFallback } = await admin
        .from("audit_logs")
        .select("*")
        .ilike("action", "alert.%")
        .order("created_at", { ascending: false })
        .limit(limit);

      const mapped = (auditFallback || []).map((a) => ({
        id: a.id,
        institute_id: a.institute_id,
        provider: "gupshup",
        alert_type: String(a.action || "").replace("alert.", ""),
        severity: a.metadata?.severity || "warning",
        recipient_phone: a.metadata?.recipientPhone || null,
        template_name: a.entity_name || null,
        error_code: a.metadata?.errorCode || null,
        message: a.metadata?.message || a.action,
        resolved: false,
        created_at: a.created_at,
      }));

      return NextResponse.json({
        success: true,
        alerts: mapped,
        unresolvedCount: mapped.length,
        warning: "Run 20261129_gupshup_ops_suite.sql migration to enable alert resolution.",
      });
    }

    const { count: unresolvedCount } = await admin
      .from("provider_alerts")
      .select("*", { count: "exact", head: true })
      .eq("resolved", false);

    return NextResponse.json({
      success: true,
      alerts: data || [],
      unresolvedCount: unresolvedCount || 0,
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
      return NextResponse.json({ success: false, error: "Forbidden: Global Admin only" }, { status: auth.status || 403 });
    }

    const body = await request.json().catch(() => ({}));
    const { id, institute_id, resolve_all = false } = body;
    const admin = createAdminClient();
    const nowIso = new Date().toISOString();

    if (resolve_all) {
      let query = admin
        .from("provider_alerts")
        .update({ resolved: true, resolved_at: nowIso })
        .eq("resolved", false);
      if (institute_id) query = query.eq("institute_id", institute_id);
      const { error } = await query;
      if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });
      return NextResponse.json({ success: true });
    }

    if (!id) {
      return NextResponse.json({ success: false, error: "Alert ID is required" }, { status: 400 });
    }

    const { error } = await admin
      .from("provider_alerts")
      .update({ resolved: true, resolved_at: nowIso })
      .eq("id", id);

    if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export const GET = guardRoute("Admin alerts (GET) failed", handleGET);

export const PATCH = guardRoute("Admin alerts (PATCH) failed", handlePATCH);
