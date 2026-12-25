import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { guardRoute, reportFailure } from "@/lib/monitor.mjs";

export const dynamic = "force-dynamic";

const STUDENT_SELECT =
  "*, batches(id, name, academic_year), institutes(id, name, logo_url, banner_color, contact_phone, address, gstin)";

async function resolveStudentForRequest(admin, authContext, requestedStudentId) {
  if (requestedStudentId && (authContext.isTeacher || authContext.isInstituteAdmin || authContext.isGlobalAdmin)) {
    let query = admin
      .from("students")
      .select(STUDENT_SELECT)
      .eq("id", requestedStudentId)
      .is("deleted_at", null);

    if (!authContext.isGlobalAdmin) {
      query = query.eq("institute_id", authContext.instituteId);
    }

    const { data: targetStudent } = await query.maybeSingle();
    if (!targetStudent) {
      return { error: "Student not found in your institute", status: 404 };
    }

    if (authContext.isTeacher) {
      const { data: assignments } = await admin
        .from("teacher_batch_assignments")
        .select("batch_id")
        .eq("teacher_id", authContext.user.id);
      const assignedIds = new Set((assignments || []).map((a) => String(a.batch_id)));

      const { data: memberships } = await admin
        .from("student_batches")
        .select("batch_id")
        .eq("student_id", targetStudent.id);

      const studentBatchIds = new Set(
        [targetStudent.batch_id, ...(memberships || []).map((m) => m.batch_id)]
          .filter(Boolean)
          .map(String)
      );

      const allowed = [...studentBatchIds].some((bid) => assignedIds.has(bid));
      if (!allowed) {
        return { error: "Forbidden: student is not in your assigned batches", status: 403 };
      }
    }

    return { student: targetStudent };
  }

  const userEmail = authContext.user.email?.toLowerCase();
  const userId = authContext.user.id;

  const { data: s1 } = await admin
    .from("students")
    .select(STUDENT_SELECT)
    .eq("auth_user_id", userId)
    .is("deleted_at", null)
    .maybeSingle();

  if (s1) return { student: s1 };

  if (userEmail) {
    const { data: s2 } = await admin
      .from("students")
      .select(STUDENT_SELECT)
      .eq("email", userEmail)
      .is("deleted_at", null)
      .maybeSingle();
    if (s2) return { student: s2 };
  }

  return {
    error:
      "No active student enrollment profile linked with your account. Contact your institute administrator.",
    status: 404,
  };
}

async function handleGET(request) {
  try {
    const authContext = await getAuthContext(request);
    if (authContext.error || !authContext.user) {
      return NextResponse.json(
        { success: false, error: authContext.error || "Unauthorized" },
        { status: authContext.status || 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const requestedStudentId = searchParams.get("student_id");
    const hideFinancials = Boolean(authContext.isTeacher);

    const admin = createAdminClient();
    const resolved = await resolveStudentForRequest(admin, authContext, requestedStudentId);
    if (resolved.error) {
      return NextResponse.json(
        { success: false, error: resolved.error },
        { status: resolved.status || 404 }
      );
    }

    const student = resolved.student;

    // Fetch multi-batch names if available
    let batchNames = student.batches?.name ? [student.batches.name] : [];
    try {
      const { data: memberships } = await admin
        .from("student_batches")
        .select("batch:batches(name, deleted_at, is_active)")
        .eq("student_id", student.id);
      const liveNames = (memberships || [])
        .map((m) => m.batch)
        .filter((b) => b && !b.deleted_at && b.is_active !== false && b.name)
        .map((b) => b.name);
      if (liveNames.length > 0) batchNames = [...new Set(liveNames)];
    } catch {
      // Optional table fallback
    }

    // 1. Fetch attendance records using verified schema columns (session.date, no created_at)
    const { data: attendanceRows, error: attErr } = await admin
      .from("attendance_records")
      .select("id, status, session:attendance_sessions(id, date, is_holiday, holiday_title)")
      .eq("student_id", student.id);

    if (attErr) throw attErr;

    const sortedAttendance = [...(attendanceRows || [])].sort((a, b) =>
      String(b.session?.date || "").localeCompare(String(a.session?.date || ""))
    );

    const holidaysCount = sortedAttendance.filter((a) => a.session?.is_holiday).length;
    const nonHolidayAttendance = sortedAttendance.filter((a) => !a.session?.is_holiday);
    const totalAttendance = nonHolidayAttendance.length;
    const presentAttendance = nonHolidayAttendance.filter((a) => a.status === "present").length;
    const absentAttendance = Math.max(0, totalAttendance - presentAttendance);
    const attendancePct =
      totalAttendance > 0 ? Math.round((presentAttendance / totalAttendance) * 100) : 100;

    // 2. Fetch assessment marks using verified schema columns (assessment.date, no is_absent / created_at)
    const { data: resultsRows, error: resErr } = await admin
      .from("assessment_results")
      .select("id, marks_obtained, grade, remarks, assessment:assessments(id, title, subject, max_marks, date)")
      .eq("student_id", student.id);

    if (resErr) throw resErr;

    const sortedResults = [...(resultsRows || [])].sort((a, b) =>
      String(b.assessment?.date || "").localeCompare(String(a.assessment?.date || ""))
    );

    // 3. Financial records are strictly excluded for teacher callers
    let invoices = [];
    let payments = [];
    if (!hideFinancials) {
      const { data: invRows } = await admin
        .from("fee_invoices")
        .select(
          "id, invoice_no, title, amount_due, amount_paid, due_date, status, created_at, subtotal_paise, gst_rate_percent, gst_paise, gstin"
        )
        .eq("student_id", student.id)
        .order("due_date", { ascending: false });
      invoices = invRows || [];

      const { data: payRows } = await admin
        .from("fee_payments")
        .select(
          "id, invoice_id, receipt_no, amount, payment_mode, reference_no, payment_date, notes, created_at"
        )
        .eq("student_id", student.id)
        .order("payment_date", { ascending: false })
        .order("created_at", { ascending: false });
      payments = payRows || [];
    }

    return NextResponse.json({
      success: true,
      student: {
        id: student.id,
        name: student.full_name,
        roll_no: student.roll_no,
        guardian_name: student.guardian_name || null,
        batch: student.batches?.name || batchNames[0] || "Unassigned",
        batch_names: batchNames,
        academic_year: student.batches?.academic_year || "",
        institute: student.institutes,
      },
      attendance: {
        total: totalAttendance + holidaysCount,
        effective_sessions: totalAttendance,
        holidays: holidaysCount,
        present: presentAttendance,
        absent: absentAttendance,
        percentage: attendancePct,
        recentSessions: sortedAttendance.slice(0, 60).map((row) => ({
          id: row.id,
          status: row.session?.is_holiday ? "holiday" : row.status,
          date: row.session?.date || null,
          holiday_title: row.session?.holiday_title || null,
          session: row.session || null,
        })),
      },
      invoices,
      payments,
      assessments: sortedResults,
    });
  } catch (err) {
    await reportFailure("Student profile failed", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export const GET = guardRoute("Student profile (GET) failed", handleGET);
