import { getAuthContext, requireInstituteAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkBatchCapacity } from "@/lib/planLimits.mjs";
import { currentAcademicYear, isValidAcademicYear } from "@/lib/academicYear.mjs";
import { trialWriteBlock, trialBlockResponse as trialResponse } from "@/lib/trial.mjs";
import { logAudit } from "@/lib/audit";
import { guardRoute } from "@/lib/monitor.mjs";

export const maxDuration = 60;

const ID_CHUNK = 100;
const INSERT_CHUNK = 200;

async function rosterOf(admin, instituteId, batchId) {
  const { data: rows } = await admin
    .from("student_batches")
    .select("student_id")
    .eq("institute_id", instituteId)
    .eq("batch_id", batchId);

  let ids = (rows || []).map((row) => row.student_id);
  if (ids.length === 0) {
    const { data: primary } = await admin
      .from("students")
      .select("id")
      .eq("institute_id", instituteId)
      .eq("batch_id", batchId)
      .is("deleted_at", null)
      .eq("is_active", true);
    ids = (primary || []).map((row) => row.id);
  }
  if (ids.length === 0) return [];

  const students = [];
  for (let i = 0; i < ids.length; i += ID_CHUNK) {
    const { data } = await admin
      .from("students")
      .select("id, full_name, roll_no")
      .eq("institute_id", instituteId)
      .in("id", ids.slice(i, i + ID_CHUNK))
      .is("deleted_at", null)
      .eq("is_active", true);
    students.push(...(data || []));
  }
  return students.sort((a, b) => String(a.full_name).localeCompare(String(b.full_name)));
}

/**
 * Dry-run view for the rollover dialog: every batch that will be cloned, its
 * suggested new name, and the students that ride along by default. The director
 * can rename a batch and untick anyone who left.
 */
async function handlePreview(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });
  const forbidden = requireInstituteAdmin(auth, "Teachers cannot roll over batches");
  if (forbidden) return forbidden;

  const { searchParams } = new URL(request.url);
  const nextYear = String(searchParams.get("next_academic_year") || "").trim();
  const archivePrevious = searchParams.get("archive_previous") !== "false";

  if (!nextYear) {
    return Response.json({
      success: true,
      batches_to_create: 0,
      students_to_move: 0,
      batches_to_archive: 0,
      already_current: 0,
      batches: [],
    });
  }
  if (!isValidAcademicYear(nextYear)) {
    return Response.json(
      { error: "Enter the new academic year as two consecutive years (for example 2027-2028)." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: batches, error } = await admin
    .from("batches")
    .select("id, name, academic_year")
    .eq("institute_id", auth.instituteId)
    .is("deleted_at", null)
    .eq("is_active", true)
    .order("name", { ascending: true });
  if (error) return Response.json({ error: error.message }, { status: 500 });

  const toRoll = (batches || []).filter((b) => b.academic_year !== nextYear);
  const plan = [];
  for (const batch of toRoll) {
    const students = await rosterOf(admin, auth.instituteId, batch.id);
    plan.push({ ...batch, suggested_name: batch.name, students });
  }

  const capacity = checkBatchCapacity({
    planTier: auth.institute?.plan_tier,
    currentCount: (batches || []).length,
    adding: archivePrevious ? 0 : toRoll.length,
  });

  return Response.json({
    success: true,
    next_academic_year: nextYear,
    batches_to_create: toRoll.length,
    students_to_move: plan.reduce((sum, batch) => sum + batch.students.length, 0),
    batches_to_archive: archivePrevious ? toRoll.length : 0,
    already_current: (batches || []).length - toRoll.length,
    allowed: capacity.allowed,
    error: capacity.allowed ? null : capacity.error,
    batches: plan,
  });
}

/**
 * Academic-year rollover. Each batch is cloned with the name the director
 * chose, the students who are continuing are carried into the new batch, and
 * anyone unticked is deactivated instead of billed again next year. Attendance,
 * marks and invoices stay attached to the old batch ids.
 */
async function handleRollover(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

  const forbidden = requireInstituteAdmin(auth, "Teachers cannot roll over batches");
  if (forbidden) return forbidden;

  if (!auth.isGlobalAdmin) {
    const block = trialWriteBlock(auth.institute);
    if (block) return trialResponse(block);
  }

  const body = await request.json().catch(() => ({}));
  const nextAcademicYear = String(body.next_academic_year || "").trim();
  const moveStudents = body.move_students !== false;
  // Defaults match the preview route, so the capacity the director was shown is
  // the capacity that actually runs.
  const archivePrevious = body.archive_previous !== false;
  // Removing a child from a batch is not the same as them leaving the school.
  // Only an explicit opt-in deactivates them.
  const deactivateLeft = body.deactivate_left === true;
  const planEntries = Array.isArray(body.batches) ? body.batches : null;

  if (!isValidAcademicYear(nextAcademicYear)) {
    return Response.json(
      { error: "Enter the new academic year as two consecutive years (for example 2027-2028)." },
      { status: 400 }
    );
  }

  const currentYear = currentAcademicYear();
  if (Number(nextAcademicYear.slice(0, 4)) < Number(currentYear.slice(0, 4))) {
    return Response.json(
      { error: `Choose ${currentYear} or a later academic year to roll forward.` },
      { status: 400 }
    );
  }

  const admin = createAdminClient();

  const { data: batches, error: batchErr } = await admin
    .from("batches")
    .select("id, name, academic_year, subject_tags, teacher_batch_assignments(teacher_id)")
    .eq("institute_id", auth.instituteId)
    .is("deleted_at", null)
    .eq("is_active", true);
  if (batchErr) return Response.json({ error: batchErr.message }, { status: 500 });

  const toRoll = (batches || []).filter((b) => b.academic_year !== nextAcademicYear);
  if (toRoll.length === 0) {
    return Response.json(
      { error: `Every active batch is already in ${nextAcademicYear}.` },
      { status: 400 }
    );
  }

  const plannedById = new Map(
    (planEntries || [])
      .filter((entry) => entry && entry.batch_id)
      .map((entry) => [String(entry.batch_id), entry])
  );

  // Archiving the previous batches frees their seats in the same request.
  const capacity = checkBatchCapacity({
    planTier: auth.institute?.plan_tier,
    currentCount: (batches || []).length,
    adding: archivePrevious ? 0 : toRoll.length,
  });
  if (!capacity.allowed) {
    return Response.json(
      { success: false, code: capacity.code, error: capacity.error, plan: capacity },
      { status: 403 }
    );
  }

  let created = [];
  let movedStudents = 0;
  let removedFromBatch = 0;
  let leftStudents = 0;

  // Prepare complete per-batch plan upfront so the rollover runs atomically
  // in a single Postgres transaction via rollover_academic_year RPC.
  const rpcPlan = [];
  const prepared = [];
  for (const batch of toRoll) {
    const entry = plannedById.get(String(batch.id));
    const newName = String(entry?.name || "").trim() || batch.name;
    const roster = moveStudents ? await rosterOf(admin, auth.instituteId, batch.id) : [];
    const rosterIds = roster.map((student) => student.id);
    const requestedIds = Array.isArray(entry?.student_ids)
      ? entry.student_ids.map(String)
      : rosterIds;
    const carriedIds = moveStudents ? requestedIds.filter((id) => rosterIds.includes(id)) : [];
    const leftIds = moveStudents ? rosterIds.filter((id) => !carriedIds.includes(id)) : [];
    prepared.push({ batch, newName, carriedIds, leftIds });
    rpcPlan.push({
      batch_id: batch.id,
      name: newName,
      carried_ids: carriedIds,
      left_ids: leftIds,
    });
  }

  const { data: rpcResult, error: rpcErr } = await admin.rpc("rollover_academic_year", {
    p_institute_id: auth.instituteId,
    p_next_academic_year: nextAcademicYear,
    p_archive_previous: archivePrevious,
    p_deactivate_left: deactivateLeft,
    p_plan: rpcPlan,
  });

  if (!rpcErr && rpcResult && Array.isArray(rpcResult.created)) {
    created = rpcResult.created;
    movedStudents = Number(rpcResult.movedStudents || 0);
    removedFromBatch = Number(rpcResult.removedFromBatch || 0);
    leftStudents = Number(rpcResult.leftStudents || 0);
  } else if (rpcErr && !/rollover_academic_year/i.test(rpcErr.message || "")) {
    return Response.json({ error: `Rollover failed: ${rpcErr.message}` }, { status: 500 });
  } else {
    // Fallback if rollover_academic_year migration has not yet run.
    for (const { batch, newName, carriedIds, leftIds } of prepared) {
      const { data: newBatch, error: insertErr } = await admin
        .from("batches")
        .insert({
          institute_id: auth.instituteId,
          name: newName,
          academic_year: nextAcademicYear,
          subject_tags: batch.subject_tags || [],
          is_active: true,
          deleted_at: null,
        })
        .select("id, name")
        .single();

      if (insertErr) {
        return Response.json(
          { error: `Could not create ${batch.name}: ${insertErr.message}`, created },
          { status: 500 }
        );
      }
      created.push({ from: batch, to: newBatch, carried: carriedIds.length });

      const teachers = (batch.teacher_batch_assignments || [])
        .map((t) => t.teacher_id)
        .filter(Boolean);
      if (teachers.length > 0) {
        const { error: assignErr } = await admin.from("teacher_batch_assignments").insert(
          teachers.map((teacherId) => ({
            institute_id: auth.instituteId,
            teacher_id: teacherId,
            batch_id: newBatch.id,
          }))
        );
        if (assignErr) {
          return Response.json(
            {
              error: `${newName} was created, but its teachers could not be copied: ${assignErr.message}`,
              created: created.map(({ from, to }) => ({ from: from.name, to: to.id })),
            },
            { status: 500 }
          );
        }
      }

      if (carriedIds.length > 0) {
        for (let i = 0; i < carriedIds.length; i += INSERT_CHUNK) {
          const { error: memberErr } = await admin.from("student_batches").upsert(
            carriedIds.slice(i, i + INSERT_CHUNK).map((studentId) => ({
              institute_id: auth.instituteId,
              student_id: studentId,
              batch_id: newBatch.id,
            })),
            { onConflict: "student_id,batch_id", ignoreDuplicates: true }
          );
          if (memberErr) {
            return Response.json(
              {
                error: `${newName} was created, but its roster could not be copied: ${memberErr.message}`,
                created: created.map(({ from, to }) => ({ from: from.name, to: to.id })),
              },
              { status: 500 }
            );
          }
        }

        for (let i = 0; i < carriedIds.length; i += INSERT_CHUNK) {
          await admin
            .from("students")
            .update({ batch_id: newBatch.id })
            .eq("institute_id", auth.instituteId)
            .eq("batch_id", batch.id)
            .in("id", carriedIds.slice(i, i + INSERT_CHUNK));
        }
        movedStudents += carriedIds.length;
      }

      if (leftIds.length > 0) {
        for (let i = 0; i < leftIds.length; i += INSERT_CHUNK) {
          const chunk = leftIds.slice(i, i + INSERT_CHUNK);
          await admin
            .from("student_batches")
            .delete()
            .eq("institute_id", auth.instituteId)
            .eq("batch_id", batch.id)
            .in("student_id", chunk);

          await admin
            .from("students")
            .update({ batch_id: null })
            .eq("institute_id", auth.instituteId)
            .eq("batch_id", batch.id)
            .in("id", chunk);

          if (deactivateLeft) {
            await admin
              .from("students")
              .update({ is_active: false })
              .eq("institute_id", auth.instituteId)
              .in("id", chunk);
          }
        }
        removedFromBatch += leftIds.length;
        if (deactivateLeft) leftStudents += leftIds.length;
      }
    }

    if (archivePrevious) {
      const oldIds = created.map(({ from }) => from.id);
      await admin
        .from("student_batches")
        .delete()
        .eq("institute_id", auth.instituteId)
        .in("batch_id", oldIds);
      await admin
        .from("batches")
        .update({ is_active: false, deleted_at: new Date().toISOString() })
        .in("id", oldIds)
        .eq("institute_id", auth.instituteId);
    }
  }

  await logAudit({
    institute_id: auth.instituteId,
    actor_id: auth.user.id,
    actor_email: auth.user.email,
    action: "batches.rolled_over",
    entity_type: "institute",
    entity_id: auth.instituteId,
    entity_name: nextAcademicYear,
    metadata: {
      academic_year: nextAcademicYear,
      batches_created: created.length,
      students_moved: movedStudents,
      students_removed_from_batch: removedFromBatch,
      students_marked_left: leftStudents,
      deactivated_left: deactivateLeft,
      archived_previous: archivePrevious,
      renamed: created
        .filter(({ from, to }) => from.name !== to.name)
        .map(({ from, to }) => ({ from: from.name, to: to.name })),
    },
  });

  return Response.json({
    success: true,
    academic_year: nextAcademicYear,
    batches_created: created.length,
    students_moved: movedStudents,
    students_removed_from_batch: removedFromBatch,
    students_marked_left: leftStudents,
    deactivated_left: deactivateLeft,
    archived_previous: archivePrevious,
    batches: created.map(({ from, to }) => ({ from: from.name, to: to.id, name: to.name })),
  });
}

export const GET = guardRoute("Academic year rollover preview failed", handlePreview);
export const POST = guardRoute("Academic year rollover failed", handleRollover);
