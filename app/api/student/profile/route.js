import { allReportRows, attendancePercent, reportPeriod, inPeriod, studentHolidays } from "@/lib/attendanceStats.mjs";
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
        .eq("teacher_id", authContext.user.id)
        .eq("institute_id", authContext.instituteId);
      const assignedIds = new Set((assignments || []).map((a) => String(a.batch_id)));

      const { data: memberships } = await admin
        .from("student_batches")
        .select("batch_id")
        .eq("student_id", targetStudent.id)
        .eq("institute_id", authContext.instituteId);

      const batchIds = (memberships || []).map(m => m.batch_id).filter(id => assignedIds.has(id));
      if (!batchIds.length) {
        return { error: "Forbidden: student is not in your assigned batches", status: 403 };
      }
      if (!batchIds.includes(targetStudent.batch_id)) targetStudent.batches = null;
      return { student: targetStudent, batchIds };
    }

    return { student: targetStudent };
  }

  if (authContext.role !== "student") return { error: "Student selection required", status: 403 };
  const userId = authContext.user.id;

  const {data:links,error} = await admin.from("guardian_students")
    .select("student_id,accepted_at,expires_at,student:students("+STUDENT_SELECT+")")
    .eq("guardian_id",userId).eq("institute_id",authContext.instituteId).is("revoked_at",null);
  if (error) throw error;
  const active = links.filter(link => link.student?.is_active && !link.student.deleted_at &&
    link.student.institute_id === authContext.instituteId && (link.accepted_at || Date.parse(link.expires_at)>Date.now()));
  if (!requestedStudentId && active.length>1) return {
    choose:true,children:active.map(({student})=>({id:student.id,name:student.full_name})),
  };
  const selected = requestedStudentId ? active.find(link=>link.student_id===requestedStudentId) : active[0];
  if (selected) {
    if (!selected.accepted_at) {
      const now = new Date().toISOString();
      const {data} = await admin.from("guardian_students").update({accepted_at:now})
        .eq("guardian_id",userId).eq("student_id",selected.student_id).is("revoked_at",null)
        .gt("expires_at",now).select("student_id").maybeSingle();
      if (!data) return {error:"Invitation expired",status:403};
    }
    return {student:selected.student,children:active.map(({student})=>({id:student.id,name:student.full_name}))};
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

    if (resolved.choose) return NextResponse.json({success:true,children:resolved.children});
    const student = resolved.student;
    let monthlyReports=[];
    if(authContext.role==="student"){
      const {data,error}=await admin.from("monthly_reports").select("period,present,sessions,scores")
        .eq("institute_id",authContext.instituteId).eq("student_id",student.id).order("period",{ascending:false}).limit(12);
      if(error) throw error;
      monthlyReports=data;
    }
    const period = reportPeriod(searchParams);
    if (!period) return NextResponse.json({error:"Invalid report period"},{status:400});
    const batch = searchParams.get("batch_id");
    if (batch && resolved.batchIds && !resolved.batchIds.includes(batch)) return NextResponse.json({error:"Batch unavailable"},{status:403});
    if (batch) resolved.batchIds = [batch];

    // Fetch multi-batch names if available
    let batchNames = student.batches?.name ? [student.batches.name] : [];
    try {
      const { data: memberships } = await admin
        .from("student_batches")
        .select("batch:batches(id, name, deleted_at, is_active)")
        .eq("student_id", student.id);
      const liveNames = (memberships || [])
        .map((m) => m.batch)
        .filter((b) => b && !b.deleted_at && b.is_active !== false && b.name && (!resolved.batchIds || resolved.batchIds.includes(b.id)))
        .map((b) => b.name);
      if (liveNames.length > 0) batchNames = [...new Set(liveNames)];
    } catch {
      // Optional table fallback
    }

    // 1. Fetch attendance records using verified schema columns (session.date, no created_at)
    let attendanceQuery = admin
      .from("attendance_records")
      .select("id, status, session:attendance_sessions!inner(id, batch_id, date, is_holiday, holiday_title)")
      .eq("student_id", student.id);
    if (resolved.batchIds) attendanceQuery = attendanceQuery.in("session.batch_id", resolved.batchIds);
    const attendanceRows = await allReportRows(inPeriod(attendanceQuery.eq("session.is_holiday",false),"session.date",period));

    const holidays = await studentHolidays(admin,student.institute_id,student.id,period,resolved.batchIds);
    const sortedAttendance = [...(attendanceRows || []),...holidays.map(session=>({id:session.id,session}))].sort((a, b) =>
      String(b.session?.date || "").localeCompare(String(a.session?.date || ""))
    );

    const holidaysCount = sortedAttendance.filter((a) => a.session?.is_holiday).length;
    const nonHolidayAttendance = sortedAttendance.filter((a) => !a.session?.is_holiday);
    const totalAttendance = nonHolidayAttendance.length;
    const presentAttendance = nonHolidayAttendance.filter((a) => a.status === "present").length;
    const absentAttendance = Math.max(0, totalAttendance - presentAttendance);
    const attendancePct = attendancePercent(presentAttendance,totalAttendance);

    // 2. Fetch assessment marks using verified schema columns (assessment.date, no is_absent / created_at)
    let resultsQuery = admin
      .from("assessment_results")
      .select("id, marks_obtained, grade, remarks, assessment:assessments!inner(id, batch_id, title, subject, max_marks, date)")
      .eq("student_id", student.id);
    if (resolved.batchIds) resultsQuery = resultsQuery.in("assessment.batch_id", resolved.batchIds);
    const resultsRows = await allReportRows(inPeriod(resultsQuery,"assessment.date",period));

    const sortedResults = [...(resultsRows || [])].sort((a, b) =>
      String(b.assessment?.date || "").localeCompare(String(a.assessment?.date || ""))
    );

    // 3. Financial records are strictly excluded for teacher callers
    let invoices = [];
    let payments = [];
    if (!hideFinancials) {
      const { data: invRows,error:invError } = await admin
        .from("fee_invoices")
        .select(
          "id, invoice_no, title, amount_due, amount_paid, due_date, status, created_at, subtotal_paise, gst_rate_percent, gst_paise, gstin"
        )
        .eq("student_id", student.id)
        .eq("institute_id", student.institute_id)
        .order("due_date", { ascending: false });
      if (invError) throw invError;
      invoices = invRows || [];

      const { data: payRows,error:payError } = await admin
        .from("fee_payments")
        .select(
          "id, invoice_id, receipt_no, amount, payment_mode, reference_no, payment_date, created_at"
        )
        .eq("student_id", student.id)
        .eq("institute_id", student.institute_id)
        .order("payment_date", { ascending: false })
        .order("created_at", { ascending: false });
      if (payError) throw payError;
      payments = payRows || [];
    }

    return NextResponse.json({
      success: true,
      period, monthlyReports, children: resolved.children,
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
