import { getAuthContext, requireInstituteAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { guardRoute } from "@/lib/monitor.mjs";

async function handlePOST(request, { params }) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });
  const forbidden = requireInstituteAdmin(auth);
  if (forbidden) return forbidden;

  const batchId = params.id;
  const { teacher_id } = await request.json();
  if (!teacher_id) return Response.json({ error: "teacher_id is required" }, { status: 400 });

  const admin = createAdminClient();

  const { data: batch } = await admin
    .from("batches")
    .select("id, institute_id")
    .eq("id", batchId)
    .eq("institute_id", auth.instituteId)
    .is("deleted_at", null)
    .maybeSingle();

  if (!batch) {
    return Response.json({ error: "Batch not found in your institute" }, { status: 404 });
  }

  const { data: teacher } = await admin
    .from("profiles")
    .select("id")
    .eq("id", teacher_id)
    .eq("institute_id", auth.instituteId)
    .eq("role", "teacher")
    .maybeSingle();

  if (!teacher) {
    return Response.json({ error: "Teacher not found in your institute" }, { status: 404 });
  }

  const { data, error } = await admin
    .from("teacher_batch_assignments")
    .upsert(
      {
        institute_id: auth.instituteId,
        batch_id: batchId,
        teacher_id: teacher_id,
      },
      { onConflict: "teacher_id,batch_id" }
    )
    .select()
    .single();

  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ success: true, data });
}

async function handleDELETE(request, { params }) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });
  const forbidden = requireInstituteAdmin(auth);
  if (forbidden) return forbidden;

  const batchId = params.id;
  const { searchParams } = new URL(request.url);
  const teacherId = searchParams.get("teacher_id");

  if (!teacherId) return Response.json({ error: "teacher_id is required" }, { status: 400 });

  const admin = createAdminClient();
  const { error } = await admin
    .from("teacher_batch_assignments")
    .delete()
    .eq("institute_id", auth.instituteId)
    .eq("batch_id", batchId)
    .eq("teacher_id", teacherId);

  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ success: true });
}

export const POST = guardRoute("Batches teachers (POST) failed", handlePOST);
export const DELETE = guardRoute("Batches teachers (DELETE) failed", handleDELETE);
