import { getAuthContext, requireInstituteAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkBatchCapacity } from "@/lib/planLimits.mjs";
import { currentAcademicYear } from "@/lib/academicYear.mjs";
import { trialWriteBlock } from "@/lib/trial.mjs";
import { guardRoute } from "@/lib/monitor.mjs";

async function handleGET(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

  const admin = createAdminClient();
  const { searchParams } = new URL(request.url);
  const targetInstituteId = searchParams.get("institute_id") || auth.instituteId;
  const includeArchived = searchParams.get("include_archived") === "true";

  if (!auth.isGlobalAdmin && targetInstituteId !== auth.instituteId) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  let query = admin
    .from("batches")
    .select(`
      *,
      student_batches(count),
      teacher_batch_assignments(teacher_id, profiles(id, full_name, email))
    `)
    .eq("institute_id", targetInstituteId)
    .order("name", { ascending: true });

  if (auth.isTeacher || !includeArchived) {
    query = query.is("deleted_at", null).eq("is_active", true);
  }

  // If role is teacher, restrict strictly to assigned batches
  if (auth.isTeacher) {
    const { data: assignments } = await admin
      .from("teacher_batch_assignments")
      .select("batch_id")
      .eq("teacher_id", auth.user.id);

    const assignedBatchIds = (assignments || []).map(a => a.batch_id);
    query = query.in("id", assignedBatchIds.length > 0 ? assignedBatchIds : ["00000000-0000-0000-0000-000000000000"]);
  }

  const { data, error } = await query;
  if (error) return Response.json({ error: error.message }, { status: 500 });

  const formatted = (data || []).map(b => auth.isTeacher ? {
    id:b.id,name:b.name,academic_year:b.academic_year,subject_tags:b.subject_tags,
    student_count:b.student_batches?.[0]?.count || 0,is_active:b.is_active,
  } : ({
    ...b,
    // Counted from the roster join table so a student in Science and Maths is
    // counted once in each of their batches.
    student_count: b.student_batches?.[0]?.count || 0,
    assigned_teachers: b.teacher_batch_assignments?.map(t => t.profiles) || [],
  }));

  return Response.json({ data: formatted });
}

async function handlePOST(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

  const forbidden = requireInstituteAdmin(auth, "Teachers cannot create batches");
  if (forbidden) return forbidden;

  if (!auth.isGlobalAdmin) {
    const block = trialWriteBlock(auth.institute);
    if (block) {
      return Response.json(
        { success: false, code: block.code, error: block.error, trial: block.trial },
        { status: block.status }
      );
    }
  }

  const body = await request.json();
  const { name, academic_year, subject_tags, institute_id } = body;
  const targetInstituteId =
    auth.isGlobalAdmin && institute_id ? institute_id : auth.instituteId;

  if (!name?.trim()) {
    return Response.json({ error: "Batch name is required" }, { status: 400 });
  }

  const admin = createAdminClient();

  // A global admin can create a batch for any institute, so read the target
  // institute's tier instead of the caller's own.
  let planTier = auth.institute?.plan_tier;
  if (targetInstituteId !== auth.instituteId) {
    const { data: targetInstitute } = await admin
      .from("institutes")
      .select("plan_tier")
      .eq("id", targetInstituteId)
      .single();
    planTier = targetInstitute?.plan_tier ?? planTier;
  }

  const { count: currentBatches } = await admin
    .from("batches")
    .select("id", { count: "exact", head: true })
    .eq("institute_id", targetInstituteId)
    .is("deleted_at", null);

  const capacity = checkBatchCapacity({
    planTier,
    currentCount: currentBatches || 0,
    adding: 1,
  });
  if (!capacity.allowed) {
    return Response.json(
      { success: false, code: capacity.code, error: capacity.error, plan: capacity },
      { status: 403 }
    );
  }

  const { data, error } = await admin
    .from("batches")
    .insert([
      {
        institute_id: targetInstituteId,
        name: name.trim(),
        academic_year: academic_year || currentAcademicYear(),
        subject_tags: Array.isArray(subject_tags) ? subject_tags : [],
        is_active: true,
        deleted_at: null,
      },
    ])
    .select()
    .single();

  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ success: true, data });
}

async function handlePATCH(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

  const forbidden = requireInstituteAdmin(auth, "Teachers cannot edit batches");
  if (forbidden) return forbidden;

  if (!auth.isGlobalAdmin) {
    const block = trialWriteBlock(auth.institute);
    if (block) {
      return Response.json(
        { success: false, code: block.code, error: block.error, trial: block.trial },
        { status: block.status }
      );
    }
  }

  const body = await request.json();
  const { id, name, academic_year, subject_tags, is_active, restore } = body;
  if (!id) return Response.json({ error: "Batch ID required" }, { status: 400 });

  const admin = createAdminClient();
  const updates = {};
  if (name !== undefined) updates.name = name.trim();
  if (academic_year !== undefined) updates.academic_year = academic_year;
  if (subject_tags !== undefined) updates.subject_tags = subject_tags;
  if (is_active !== undefined) updates.is_active = is_active;
  if (restore === true) {
    updates.deleted_at = null;
    updates.is_active = true;
  }

  const { data, error } = await admin
    .from("batches")
    .update(updates)
    .eq("id", id)
    .eq("institute_id", auth.instituteId)
    .select()
    .single();

  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ success: true, data });
}

async function handleDELETE(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

  const forbidden = requireInstituteAdmin(auth, "Teachers cannot delete batches");
  if (forbidden) return forbidden;

  if (!auth.isGlobalAdmin) {
    const block = trialWriteBlock(auth.institute);
    if (block) {
      return Response.json(
        { success: false, code: block.code, error: block.error, trial: block.trial },
        { status: block.status }
      );
    }
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return Response.json({ error: "Batch ID is required" }, { status: 400 });

  const admin = createAdminClient();

  // Soft delete batch & clean up roster links pointing to this archived batch
  const { data, error } = await admin
    .from("batches")
    .update({
      deleted_at: new Date().toISOString(),
      is_active: false,
    })
    .eq("id", id)
    .eq("institute_id", auth.instituteId)
    .select()
    .single();

  if (error) return Response.json({ error: error.message }, { status: 500 });

  await admin
    .from("student_batches")
    .delete()
    .eq("institute_id", auth.instituteId)
    .eq("batch_id", id);

  await admin
    .from("students")
    .update({ batch_id: null })
    .eq("institute_id", auth.instituteId)
    .eq("batch_id", id);

  return Response.json({
    success: true,
    data,
    message: `Batch "${data.name}" archived. Historical records are preserved.`,
  });
}

export const GET = guardRoute("Batches (GET) failed", handleGET);

export const POST = guardRoute("Batches (POST) failed", handlePOST);

export const PATCH = guardRoute("Batches (PATCH) failed", handlePATCH);

export const DELETE = guardRoute("Batches (DELETE) failed", handleDELETE);
