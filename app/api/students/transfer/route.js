import { getAuthContext, requireInstituteAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { trialWriteBlock } from "@/lib/trial.mjs";
import { guardRoute } from "@/lib/monitor.mjs";
import { addStudentToBatches } from "@/lib/studentBatches.mjs";

async function handlePOST(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });
  const forbidden = requireInstituteAdmin(auth, "Only institute admins can transfer students");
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
  const { student_id, to_batch_id, reason } = body;

  if (!student_id || !to_batch_id) {
    return Response.json({ error: "student_id and to_batch_id are required" }, { status: 400 });
  }

  const admin = createAdminClient();

  // 1. Fetch current student and verify ownership
  const { data: student, error: studentErr } = await admin
    .from("students")
    .select("id, batch_id, full_name, institute_id")
    .eq("id", student_id)
    .eq("institute_id", auth.instituteId)
    .single();

  if (studentErr || !student) {
    return Response.json({ error: "Student not found in your institute" }, { status: 404 });
  }

  const fromBatchId = student.batch_id;
  if (fromBatchId === to_batch_id) {
    return Response.json({ error: "Student is already in this batch" }, { status: 400 });
  }

  // 2. Verify destination batch exists in same institute
  const { data: destBatch, error: batchErr } = await admin
    .from("batches")
    .select("id, name")
    .eq("id", to_batch_id)
    .eq("institute_id", auth.instituteId)
    .single();

  if (batchErr || !destBatch) {
    return Response.json({ error: "Target batch not found in your institute" }, { status: 404 });
  }

  // 3. Update student's batch
  const { error: updateErr } = await admin
    .from("students")
    .update({ batch_id: to_batch_id, updated_at: new Date().toISOString() })
    .eq("id", student_id);

  if (updateErr) return Response.json({ error: updateErr.message }, { status: 500 });

  // A transfer replaces the old subject batch, it does not add a second one.
  await addStudentToBatches(admin, {
    instituteId: auth.instituteId,
    studentId: student.id,
    batchIds: [to_batch_id],
  });
  if (fromBatchId) {
    await admin
      .from("student_batches")
      .delete()
      .eq("institute_id", auth.instituteId)
      .eq("student_id", student.id)
      .eq("batch_id", fromBatchId);
  }

  // 4. Log the transfer in student_batch_transfers
  await admin.from("student_batch_transfers").insert([
    {
      institute_id: auth.instituteId,
      student_id: student.id,
      from_batch_id: fromBatchId,
      to_batch_id: to_batch_id,
      transferred_by: auth.user.id,
      transfer_reason: reason || "Batch transfer by administrator",
    },
  ]);

  return Response.json({
    success: true,
    message: `${student.full_name} transferred successfully to ${destBatch.name}`,
  });
}

export const POST = guardRoute("Students transfer (POST) failed", handlePOST);
