import { getAuthContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAudit } from "@/lib/audit";
import { removeStudentFromBatches } from "@/lib/studentBatches.mjs";
import { trialWriteBlock, trialBlockResponse as trialResponse } from "@/lib/trial.mjs";
import { guardRoute } from "@/lib/monitor.mjs";

const ID_CHUNK = 100;
const MAX_PAGE = 500;

async function canTouchBatch(auth, admin, batchId) {
  const { data: batch, error } = await admin
    .from("batches")
    .select("id, name, institute_id")
    .eq("id", batchId)
    .eq("institute_id", auth.instituteId)
    .maybeSingle();
  if (error || !batch) return { batch: null };
  if (!auth.isTeacher) return { batch };
  const { data: assignment } = await admin
    .from("teacher_batch_assignments")
    .select("batch_id")
    .eq("teacher_id", auth.user.id)
    .eq("batch_id", batchId)
    .maybeSingle();
  return { batch: assignment ? batch : null };
}

async function handleGET(request, { params }) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

  const { id: batchId } = await params;
  const admin = createAdminClient();
  const { batch } = await canTouchBatch(auth, admin, batchId);
  if (!batch) return Response.json({ error: "Batch not found in your institute" }, { status: 404 });

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").trim().replace(/[%,()]/g, " ").trim();

  const { data: memberships, error: memberErr } = await admin
    .from("student_batches")
    .select("student_id")
    .eq("institute_id", auth.instituteId)
    .eq("batch_id", batchId);
  if (memberErr) return Response.json({ error: memberErr.message }, { status: 500 });

  const ids = (memberships || []).map((m) => m.student_id).slice(0, MAX_PAGE);
  if (ids.length === 0) return Response.json({ data: [], batch });

  const rows = [];
  for (let i = 0; i < ids.length; i += ID_CHUNK) {
    let query = admin
      .from("students")
      .select("id, full_name, roll_no, guardian_name, guardian_phone, is_active, deleted_at, fee_package_id")
      .eq("institute_id", auth.instituteId)
      .in("id", ids.slice(i, i + ID_CHUNK))
      .is("deleted_at", null)
      .eq("is_active", true)
      .order("full_name", { ascending: true });
    if (q) query = query.or(`full_name.ilike.%${q}%,roll_no.ilike.%${q}%,guardian_phone.ilike.%${q}%`);
    const { data, error } = await query;
    if (error) return Response.json({ error: error.message }, { status: 500 });
    rows.push(...(data || []));
  }

  rows.sort((a, b) => String(a.full_name || "").localeCompare(String(b.full_name || "")));
  return Response.json({ data: rows, batch });
}

async function handlePOST(request, { params }) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });
  if (auth.isTeacher) {
    return Response.json({ error: "Only institute admins can change a batch roster" }, { status: 403 });
  }
  if (!auth.isGlobalAdmin) {
    const block = trialWriteBlock(auth.institute);
    if (block) return trialResponse(block);
  }

  const { id: batchId } = await params;
  const admin = createAdminClient();
  const { batch } = await canTouchBatch(auth, admin, batchId);
  if (!batch) return Response.json({ error: "Batch not found in your institute" }, { status: 404 });

  const body = await request.json().catch(() => ({}));
  const studentIds = [...new Set((body.student_ids || []).filter(Boolean))];
  if (studentIds.length === 0) {
    return Response.json({ error: "Choose at least one student to add" }, { status: 400 });
  }

  const { data: students, error: studentErr } = await admin
    .from("students")
    .select("id, full_name, batch_id")
    .eq("institute_id", auth.instituteId)
    .in("id", studentIds)
    .is("deleted_at", null);
  if (studentErr) return Response.json({ error: studentErr.message }, { status: 500 });

  const validStudents = students || [];
  if (validStudents.length === 0) {
    return Response.json({ error: "None of those students belong to your institute" }, { status: 400 });
  }

  const { data: existing } = await admin
    .from("student_batches")
    .select("student_id")
    .eq("institute_id", auth.instituteId)
    .eq("batch_id", batchId)
    .in("student_id", validStudents.map((s) => s.id));
  const alreadyIn = new Set((existing || []).map((row) => row.student_id));

  const toAdd = validStudents.filter((s) => !alreadyIn.has(s.id));
  if (toAdd.length > 0) {
    const { error } = await admin.from("student_batches").insert(
      toAdd.map((s) => ({
        institute_id: auth.instituteId,
        student_id: s.id,
        batch_id: batchId,
      }))
    );
    if (error) return Response.json({ error: error.message }, { status: 500 });

    // A student with no primary batch gets this one as the default pointer.
    const orphans = toAdd.filter((s) => !s.batch_id).map((s) => s.id);
    if (orphans.length > 0) {
      await admin
        .from("students")
        .update({ batch_id: batchId })
        .eq("institute_id", auth.instituteId)
        .is("batch_id", null)
        .in("id", orphans);
    }
  }

  await logAudit({
    institute_id: auth.instituteId,
    actor_id: auth.user.id,
    actor_email: auth.user.email,
    action: "batch.students_added",
    entity_type: "batch",
    entity_id: batchId,
    entity_name: batch.name,
    metadata: { added: toAdd.length, already_member: alreadyIn.size },
  });

  return Response.json({ success: true, added: toAdd.length, already_member: alreadyIn.size });
}

async function handleDELETE(request, { params }) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });
  if (auth.isTeacher) {
    return Response.json({ error: "Only institute admins can change a batch roster" }, { status: 403 });
  }
  if (!auth.isGlobalAdmin) {
    const block = trialWriteBlock(auth.institute);
    if (block) return trialResponse(block);
  }

  const { id: batchId } = await params;
  const { searchParams } = new URL(request.url);
  const studentId = searchParams.get("student_id");
  if (!studentId) return Response.json({ error: "student_id is required" }, { status: 400 });

  const admin = createAdminClient();
  const { batch } = await canTouchBatch(auth, admin, batchId);
  if (!batch) return Response.json({ error: "Batch not found in your institute" }, { status: 404 });

  const membershipError = await removeStudentFromBatches(admin, {
    instituteId: auth.instituteId,
    studentId,
    batchIds: [batchId],
  });
  if (membershipError) {
    return Response.json({ error: membershipError.message }, { status: 500 });
  }

  // Keep the primary pointer honest: point at another live batch, or at nothing
  // when this was the student's only one. A stale pointer would keep putting
  // them in this batch for messages and exports.
  const { data: student } = await admin
    .from("students")
    .select("id, batch_id")
    .eq("id", studentId)
    .eq("institute_id", auth.instituteId)
    .maybeSingle();
  if (student && student.batch_id === batchId) {
    const { data: remaining } = await admin
      .from("student_batches")
      .select("batch_id")
      .eq("institute_id", auth.instituteId)
      .eq("student_id", studentId)
      .limit(1);
    await admin
      .from("students")
      .update({ batch_id: remaining?.[0]?.batch_id || null })
      .eq("id", studentId)
      .eq("institute_id", auth.instituteId);
  }

  await logAudit({
    institute_id: auth.instituteId,
    actor_id: auth.user.id,
    actor_email: auth.user.email,
    action: "batch.student_removed",
    entity_type: "batch",
    entity_id: batchId,
    entity_name: batch.name,
    metadata: { student_id: studentId, scope: "membership_only" },
  });

  return Response.json({ success: true });
}

export const GET = guardRoute("Batch roster (GET) failed", handleGET);
export const POST = guardRoute("Batch roster add failed", handlePOST);
export const DELETE = guardRoute("Batch roster removal failed", handleDELETE);
