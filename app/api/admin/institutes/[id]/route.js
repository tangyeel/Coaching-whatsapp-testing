import { NextResponse } from "next/server";
import { getAuthContext, requireGlobalAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAudit } from "@/lib/audit";
import { guardRoute, reportFailure } from "@/lib/monitor.mjs";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Permanent tenant deletion for DPDP / offboarding data-erasure requests.
 * Global Admin only; requires exact `confirm_slug` match in the JSON body.
 * Deletes Storage logos, tenant Auth users (never global_admin), and cascades DB rows.
 */
async function handleDELETE(request, { params }) {
  try {
    const auth = await getAuthContext(request);
    if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const forbidden = requireGlobalAdmin(auth);
    if (forbidden) return forbidden;

    const instituteId = params?.id;
    const body = await request.json().catch(() => ({}));
    const confirmSlug = String(body.confirm_slug || "").trim();

    if (!instituteId || !confirmSlug) {
      return NextResponse.json(
        { error: "confirm_slug is required to permanently delete an institute" },
        { status: 400 }
      );
    }

    const admin = createAdminClient();
    const { data: inst, error: instErr } = await admin
      .from("institutes")
      .select("id, name, slug")
      .eq("id", instituteId)
      .single();

    if (instErr || !inst) {
      return NextResponse.json({ error: "Institute not found" }, { status: 404 });
    }

    if (inst.slug !== confirmSlug) {
      return NextResponse.json(
        { error: "Confirmation slug does not match this institute." },
        { status: 400 }
      );
    }

    // 1. Collect all non-global-admin auth user IDs attached to this institute
    const [{ data: profiles }, { data: linkedStudents }] = await Promise.all([
      admin
        .from("profiles")
        .select("id, role")
        .eq("institute_id", instituteId),
      admin
        .from("students")
        .select("auth_user_id")
        .eq("institute_id", instituteId)
        .not("auth_user_id", "is", null),
    ]);

    const authUserIds = new Set();
    for (const p of profiles || []) {
      if (p.role !== "global_admin") authUserIds.add(p.id);
    }
    for (const s of linkedStudents || []) {
      if (s.auth_user_id) authUserIds.add(s.auth_user_id);
    }

    // 2. Remove institute logos from Supabase Storage
    const logoPaths = ["png", "jpg", "jpeg", "webp", "svg"].map(
      (ext) => `${instituteId}/logo.${ext}`
    );
    await admin.storage.from("institute-assets").remove(logoPaths).catch(() => {});

    // 3. Cascade-delete the institute row (deletes batches, students, invoices, logs, etc.)
    const { error: delErr } = await admin
      .from("institutes")
      .delete()
      .eq("id", instituteId);

    if (delErr) {
      return NextResponse.json({ error: delErr.message }, { status: 500 });
    }

    // 4. Delete Supabase Auth users for that tenant
    let deletedAuthUsers = 0;
    for (const uid of authUserIds) {
      try {
        const { error: authDelErr } = await admin.auth.admin.deleteUser(uid);
        if (!authDelErr) deletedAuthUsers += 1;
      } catch {
        // Best-effort cleanup
      }
    }

    await logAudit({
      institute_id: null,
      actor_id: auth.user.id,
      actor_email: auth.user.email,
      action: "institute.permanently_deleted",
      entity_type: "institute",
      entity_id: instituteId,
      entity_name: `${inst.name} (${inst.slug})`,
      metadata: { deletedAuthUsers },
    });

    return NextResponse.json({
      success: true,
      deleted_institute: inst.slug,
      deleted_auth_users: deletedAuthUsers,
      message: `Institute "${inst.name}" and its associated data have been permanently purged.`,
    });
  } catch (err) {
    await reportFailure("Permanent institute deletion failed", err, { severity: "critical" });
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export const DELETE = guardRoute("Admin institutes [id] (DELETE) failed", handleDELETE);
