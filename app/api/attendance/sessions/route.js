import { getAuthContext, assertBatchAccess, assertStudentsInInstitute } from "@/lib/auth";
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

  const admin = createAdminClient();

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
    const studentCheck = await assertStudentsInInstitute(
      admin,
      targetInstituteId,
      records.map((r) => r.student_id)
    );
    if (!studentCheck.ok) {
      return Response.json({ error: studentCheck.error }, { status: studentCheck.status });
    }
  }

  // 1. Create or update session
  const { data: session, error: sessionErr } = await admin
    .from("attendance_sessions")
    .upsert(
      {
        institute_id: targetInstituteId,
        batch_id,
        date,
        is_holiday: Boolean(is_holiday),
        holiday_title: is_holiday ? holiday_title || "Holiday" : null,
        notes: notes || null,
        created_by: auth.user.id,
      },
      { onConflict: "batch_id,date" }
    )
    .select()
    .single();

  if (sessionErr) return Response.json({ error: sessionErr.message }, { status: 500 });

  // 2. If it's a holiday, remove any old student records for this day
  if (is_holiday) {
    await admin.from("attendance_records").delete().eq("session_id", session.id);
    return Response.json({
      success: true,
      data: session,
      message: `Date marked as holiday: ${holiday_title || "Holiday"}`,
    });
  }

  // 3. Insert / update student attendance records
  if (Array.isArray(records) && records.length > 0) {
    const recordsToInsert = records.map(r => ({
      session_id: session.id,
      student_id: r.student_id,
      status: r.status === "absent" ? "absent" : "present",
    }));

    const { error: recErr } = await admin
      .from("attendance_records")
      .upsert(recordsToInsert, { onConflict: "session_id,student_id" });

    if (recErr) return Response.json({ error: recErr.message }, { status: 500 });
  }

  return Response.json({
    success: true,
    data: session,
    message: "Attendance saved successfully",
  });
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

  if (auth.isTeacher) {
    const { data: assignment } = await admin
      .from("teacher_batch_assignments")
      .select("id")
      .eq("teacher_id", auth.user.id)
      .eq("batch_id", session.batch_id)
      .single();
    if (!assignment) return Response.json({ error: "Access denied to this batch" }, { status: 403 });
  }

  const { error: recordsErr } = await admin
    .from("attendance_records")
    .delete()
    .eq("session_id", session.id);
  if (recordsErr) return Response.json({ error: recordsErr.message }, { status: 500 });

  const { error } = await admin
    .from("attendance_sessions")
    .delete()
    .eq("id", session.id)
    .eq("institute_id", auth.instituteId);

  if (error) return Response.json({ error: error.message }, { status: 500 });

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
