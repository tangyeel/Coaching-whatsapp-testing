import { createServerSupabase } from "@/lib/supabase/server";
import { assertRoster } from "@/lib/academicAccess.mjs";
import { getAuthContext, assertBatchAccess } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAudit } from "@/lib/audit";
import { guardRoute } from "@/lib/monitor.mjs";

async function handleGET(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

  const { searchParams } = new URL(request.url);
  const batchId = searchParams.get("batch_id");
  const date = searchParams.get("date");

  if (!batchId) return Response.json({ error: "batch_id is required" }, { status: 400 });

  const admin = createServerSupabase(request);

  const access = await assertBatchAccess(admin, auth, batchId);
  if (!access.ok) return Response.json({ error: access.error }, { status: access.status });

  let query = admin
    .from("attendance_sessions")
    .select(`
      *,
      records:attendance_records(
        id, student_id, status,
        student:students(id, full_name, roll_no, guardian_phone)
      )
    `)
    .eq("batch_id", batchId)
    .eq("institute_id", auth.instituteId);

  if (date) {
    query = query.eq("date", date);
  } else {
    query = query.order("date", { ascending: false }).limit(30);
  }

  const { data, error } = await query;
  if (error) return Response.json({ error: error.message }, { status: 500 });

  return Response.json({ data: date ? data?.[0] || null : data });
}

async function handlePOST(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

  const body = await request.json();
  const { batch_id, date, is_holiday, holiday_title, notes, records } = body;

  if (!batch_id || !date) {
    return Response.json({ error: "batch_id and date are required" }, { status: 400 });
  }

  const admin = createAdminClient();

  const access = await assertBatchAccess(admin, auth, batch_id);
  if (!access.ok) return Response.json({ error: access.error }, { status: access.status });

  const targetInstituteId = access.batch.institute_id;

  if (!is_holiday && Array.isArray(records) && records.length > 0) {
    const studentCheck = await assertRoster(
      admin,
      targetInstituteId,
      batch_id,
      records.map((r) => r?.student_id)
    );
    if (!studentCheck.ok) {
      return Response.json({ error: studentCheck.error }, { status: studentCheck.status });
    }
  }

  if (!is_holiday && (!Array.isArray(records) || !records.length ||
    records.some(row=>!["present","absent"].includes(row.status)))) {
    return Response.json({error:"Provide present or absent for each submitted student"},{status:400});
  }
  const {data,error} = await admin.rpc("save_roll_call",{
    org:targetInstituteId,placement:batch_id,day_of_class:date,holiday:Boolean(is_holiday),
    title:holiday_title || null,memo:notes || null,actor:auth.user.id,entries:is_holiday ? [] : records,
  });
  if (error) return Response.json({error:"Attendance could not be saved. Refresh the roster."},{status:409});
  return Response.json({success:true,data:Array.isArray(data)?data[0]:data,
    message:is_holiday ? "Holiday saved" : "Attendance saved successfully"});
}

export const GET = guardRoute("Attendance sessions (GET) failed", handleGET);

// Remove a saved session so a mis-marked day can be taken again cleanly.
// Records go first because attendance_records references the session.
async function handleDELETE(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

  const { searchParams } = new URL(request.url);
  let sessionId = searchParams.get("session_id");
  let batchId = searchParams.get("batch_id");
  let date = searchParams.get("date");
  if (!sessionId && !(batchId && date)) {
    const body = await request.json().catch(() => ({}));
    sessionId = body.session_id || sessionId;
    batchId = body.batch_id || batchId;
    date = body.date || date;
  }
  if (!sessionId && !(batchId && date)) {
    return Response.json({ error: "session_id or batch_id with date is required" }, { status: 400 });
  }

  const admin = createAdminClient();
  let sessionQuery = admin
    .from("attendance_sessions")
    .select("id, batch_id, date, is_holiday")
    .eq("institute_id", auth.instituteId);

  sessionQuery = sessionId
    ? sessionQuery.eq("id", sessionId)
    : sessionQuery.eq("batch_id", batchId).eq("date", date);

  const { data: session, error: fetchErr } = await sessionQuery.single();

  if (fetchErr || !session) return Response.json({ error: "Attendance session not found" }, { status: 404 });

  if ((batchId && session.batch_id!==batchId) || (date && session.date!==date)) {
    return Response.json({error:"Session does not match the selected batch or date"},{status:409});
  }
  const access = await assertBatchAccess(admin, auth, session.batch_id);
  if (!access.ok) return Response.json({ error: access.error }, { status: access.status });

  // The FK cascades to records in the same transaction.
  const { error,count } = await admin
    .from("attendance_sessions")
    .delete({count:"exact"})
    .eq("id", session.id)
    .eq("institute_id", auth.instituteId);

  if (error) return Response.json({ error: error.message }, { status: 500 });

  if (!count) return Response.json({error:"Session no longer exists"},{status:404});
  await logAudit({
    institute_id: auth.instituteId,
    actor_id: auth.user.id,
    actor_email: auth.user.email,
    action: "attendance.session_deleted",
    entity_type: "attendance_session",
    entity_id: session.id,
    entity_name: session.date,
    metadata: { batch_id: session.batch_id, was_holiday: session.is_holiday },
  });

  return Response.json({ success: true, message: `Attendance for ${session.date} cleared` });
}

export const DELETE = guardRoute("Attendance session delete failed", handleDELETE);

export const POST = guardRoute("Attendance sessions (POST) failed", handlePOST);
