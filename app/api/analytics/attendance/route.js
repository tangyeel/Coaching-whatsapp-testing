import { NextResponse } from "next/server";
import { getAuthContext, assertBatchAccess } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { guardRoute, reportFailure } from "@/lib/monitor.mjs";

export const dynamic = "force-dynamic";

async function handleGET(request) {
  try {
    const auth = await getAuthContext(request);
    if (auth.error || !auth.user) {
      return NextResponse.json(
        { success: false, error: auth.error || "Unauthorized" },
        { status: auth.status || 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const batchId = searchParams.get("batch_id");
    const admin = createAdminClient();
    const instituteId = auth.instituteId;

    let allowedBatchIds = null;
    if (batchId) {
      const access = await assertBatchAccess(admin, auth, batchId);
      if (!access.ok) {
        return NextResponse.json({ success: false, error: access.error }, { status: access.status });
      }
    } else if (auth.isTeacher) {
      const { data: assignments } = await admin
        .from("teacher_batch_assignments")
        .select("batch_id")
        .eq("teacher_id", auth.user.id)
        .eq("institute_id", instituteId);
      allowedBatchIds = (assignments || []).map((a) => a.batch_id);
      if (allowedBatchIds.length === 0) {
        return NextResponse.json({
          success: true,
          daily_trends: [],
          batch_comparison: [],
          at_risk_students: [],
        });
      }
    }

    // 1. Fetch sessions for the last 30 days
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const startDateStr = thirtyDaysAgo.toISOString().split("T")[0];

    let sessionQuery = admin
      .from("attendance_sessions")
      .select(`
        id,
        date,
        is_holiday,
        batch_id,
        batches(id, name),
        records:attendance_records(id, student_id, status, student:students(id, full_name, roll_no, guardian_phone))
      `)
      .eq("institute_id", instituteId)
      .eq("is_holiday", false)
      .gte("date", startDateStr)
      .order("date", { ascending: true });

    if (batchId) {
      sessionQuery = sessionQuery.eq("batch_id", batchId);
    } else if (allowedBatchIds) {
      sessionQuery = sessionQuery.in("batch_id", allowedBatchIds);
    }

    const { data: sessions, error } = await sessionQuery;
    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    // 2. Aggregate daily trend data
    const dailyMap = {};
    const batchMap = {};
    const studentAbsenceMap = {};

    (sessions || []).forEach((session) => {
      const date = session.date;
      const batchName = session.batches?.name || "Unassigned";

      if (!dailyMap[date]) {
        dailyMap[date] = { date, present: 0, absent: 0, total: 0 };
      }

      if (!batchMap[batchName]) {
        batchMap[batchName] = { batch_name: batchName, present: 0, total: 0 };
      }

      (session.records || []).forEach((rec) => {
        dailyMap[date].total += 1;
        batchMap[batchName].total += 1;

        if (rec.status === "present") {
          dailyMap[date].present += 1;
          batchMap[batchName].present += 1;
        } else if (rec.status === "absent") {
          dailyMap[date].absent += 1;

          // Track consecutive / high absences
          if (rec.student?.id) {
            const sid = rec.student.id;
            if (!studentAbsenceMap[sid]) {
              studentAbsenceMap[sid] = {
                student_id: sid,
                student_name: rec.student.full_name,
                roll_no: rec.student.roll_no,
                phone: rec.student.guardian_phone,
                batch: batchName,
                absence_count: 0,
              };
            }
            studentAbsenceMap[sid].absence_count += 1;
          }
        }
      });
    });

    const dailyTrend = Object.values(dailyMap).map((d) => ({
      ...d,
      pct: d.total > 0 ? Math.round((d.present / d.total) * 100) : 0,
    }));

    const batchComparison = Object.values(batchMap).map((b) => ({
      ...b,
      avg_pct: b.total > 0 ? Math.round((b.present / b.total) * 100) : 0,
    }));

    // Identify at-risk students (3 or more absences in the period)
    const atRiskStudents = Object.values(studentAbsenceMap)
      .filter((s) => s.absence_count >= 3)
      .sort((a, b) => b.absence_count - a.absence_count)
      .slice(0, 10);

    return NextResponse.json({
      success: true,
      dailyTrend,
      batchComparison,
      atRiskStudents,
      totalSessionsAnalyzed: sessions?.length || 0,
    });
  } catch (err) {
    await reportFailure("Analytics attendance failed", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export const GET = guardRoute("Analytics attendance (GET) failed", handleGET);
