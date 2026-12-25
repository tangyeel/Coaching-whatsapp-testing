import { getAuthContext, requireInstituteAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAudit } from "@/lib/audit";
import { guardRoute } from "@/lib/monitor.mjs";

export const dynamic = "force-dynamic";

/** Lists recent roster imports so a mistaken file can be undone. */
async function handleListImports(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });
  const forbidden = requireInstituteAdmin(auth, "Teachers cannot manage roster imports");
  if (forbidden) return forbidden;

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("audit_logs")
    .select("id, entity_name, metadata, created_at")
    .eq("institute_id", auth.instituteId)
    .eq("action", "student.bulk_imported")
    .order("created_at", { ascending: false })
    .limit(5);

  if (error) return Response.json({ error: error.message }, { status: 500 });

  const imports = (data || []).map((row) => ({
    id: row.id,
    created_at: row.created_at,
    summary: row.entity_name,
    insert: row.metadata?.insert || 0,
    update: row.metadata?.update || 0,
    inserted_ids: row.metadata?.inserted_ids || [],
    reverted_at: row.metadata?.reverted_at || null,
  }));

  return Response.json({ data: imports });
}

/** Archives only the students a specific import inserted; updates stay. */
async function handleRevertImport(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });
  const forbidden = requireInstituteAdmin(auth, "Teachers cannot revert imports");
  if (forbidden) return forbidden;

  const body = await request.json().catch(() => ({}));
  const auditId = body.audit_id;
  if (!auditId) return Response.json({ error: "audit_id is required" }, { status: 400 });

  const admin = createAdminClient();
  const { data: entry, error: readErr } = await admin
    .from("audit_logs")
    .select("id, metadata, entity_name")
    .eq("id", auditId)
    .eq("institute_id", auth.instituteId)
    .eq("action", "student.bulk_imported")
    .single();

  if (readErr || !entry) {
    return Response.json({ error: "Import record not found" }, { status: 404 });
  }
  if (entry.metadata?.reverted_at) {
    return Response.json({ error: "This import was already reverted." }, { status: 400 });
  }

  const ids = Array.isArray(entry.metadata?.inserted_ids) ? entry.metadata.inserted_ids : [];
  if (ids.length === 0) {
    return Response.json(
      { error: "This import added no new students, so there is nothing to revert." },
      { status: 400 }
    );
  }

  const archivedAt = new Date().toISOString();
  const { data: archived, error: archiveErr } = await admin
    .from("students")
    .update({ deleted_at: archivedAt, is_active: false })
    .in("id", ids)
    .eq("institute_id", auth.instituteId)
    .is("deleted_at", null)
    .select("id");

  if (archiveErr) return Response.json({ error: archiveErr.message }, { status: 500 });

  const archivedIds = (archived || []).map((row) => row.id);
  if (archivedIds.length > 0) {
    await admin
      .from("student_batches")
      .delete()
      .eq("institute_id", auth.instituteId)
      .in("student_id", archivedIds);
  }

  const revertedCount = archivedIds.length;
  await admin
    .from("audit_logs")
    .update({
      metadata: {
        ...entry.metadata,
        reverted_at: archivedAt,
        reverted_count: revertedCount,
      },
    })
    .eq("id", auditId);

  await logAudit({
    institute_id: auth.instituteId,
    actor_id: auth.user.id,
    actor_email: auth.user.email,
    action: "student.import_reverted",
    entity_type: "student_bulk",
    entity_id: auditId,
    entity_name: entry.entity_name,
    metadata: { reverted_count: revertedCount, requested: ids.length },
  });

  return Response.json({
    success: true,
    reverted: revertedCount,
    skipped: ids.length - revertedCount,
  });
}

export const GET = guardRoute("Roster import history failed", handleListImports);
export const POST = guardRoute("Roster import revert failed", handleRevertImport);
