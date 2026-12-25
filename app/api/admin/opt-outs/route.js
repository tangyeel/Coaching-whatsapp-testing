import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAudit } from "@/lib/audit";
import { guardRoute, reportFailure } from "@/lib/monitor.mjs";

export const dynamic = "force-dynamic";

async function handleGET(request) {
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

    const { searchParams } = new URL(request.url);
    const qRaw = String(searchParams.get("q") || "").trim();
    const digits = qRaw.replace(/\D/g, "");

    const admin = createAdminClient();
    let query = admin
      .from("whatsapp_opt_outs")
      .select("scope_key, phone_tail, institute_id, opted_out_at, reason")
      .order("opted_out_at", { ascending: false })
      .limit(200);

    if (digits) {
      query = query.ilike("phone_tail", `%${digits.slice(-10)}%`);
    }

    const [optRes, instRes] = await Promise.all([
      query,
      admin.from("institutes").select("id, name"),
    ]);

    if (optRes.error) {
      return NextResponse.json({ success: false, error: optRes.error.message }, { status: 500 });
    }

    const instNames = new Map((instRes.data || []).map((i) => [i.id, i.name]));
    const rows = (optRes.data || []).map((row) => ({
      ...row,
      scope_label:
        row.scope_key === "shared"
          ? "Shared Platform Sender"
          : instNames.get(row.institute_id || row.scope_key) || row.scope_key,
    }));

    return NextResponse.json({ success: true, optOuts: rows });
  } catch (err) {
    reportFailure("admin.opt_outs.get", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

async function handleDELETE(request) {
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

    const body = await request.json().catch(() => ({}));
    const scopeKey = String(body.scope_key || "").trim();
    const phoneTail = String(body.phone_tail || "").replace(/\D/g, "").slice(-10);

    if (!scopeKey || phoneTail.length < 7) {
      return NextResponse.json(
        { success: false, error: "Valid scope_key and phone_tail are required" },
        { status: 400 }
      );
    }

    const admin = createAdminClient();
    const { error } = await admin
      .from("whatsapp_opt_outs")
      .delete()
      .eq("scope_key", scopeKey)
      .eq("phone_tail", phoneTail);

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    await logAudit({
      institute_id: scopeKey === "shared" ? null : scopeKey,
      actor_id: auth.user.id,
      actor_email: auth.user.email,
      action: "optout.cleared",
      entity_type: "whatsapp_opt_out",
      entity_id: `${scopeKey}:${phoneTail}`,
      entity_name: `***${phoneTail.slice(-4)}`,
      metadata: { scope_key: scopeKey, phone_tail_last4: phoneTail.slice(-4) },
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    reportFailure("admin.opt_outs.delete", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export const GET = guardRoute("GET /api/admin/opt-outs", handleGET);
export const DELETE = guardRoute("DELETE /api/admin/opt-outs", handleDELETE);
