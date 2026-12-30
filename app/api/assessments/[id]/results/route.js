import {deliveryEnabled} from "@/lib/features.mjs";
import { createServerSupabase } from "@/lib/supabase/server";
import { assertRoster } from "@/lib/academicAccess.mjs";
import { getAuthContext, assertBatchAccess } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { dispatchMarksAlerts } from "@/lib/whatsappSend";
import { checkSendCooldown } from "@/lib/rateLimit.mjs";
import { guardRoute } from "@/lib/monitor.mjs";

export const maxDuration = 60;

function calculateGrade(obtained, max) {
  const pct = (obtained / max) * 100;
  if (pct >= 90) return "A+";
  if (pct >= 80) return "A";
  if (pct >= 70) return "B+";
  if (pct >= 60) return "B";
  if (pct >= 50) return "C";
  if (pct >= 35) return "D";
  return "F";
}

async function handleGET(request, { params }) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

  const assessmentId = params.id;
  const admin = createServerSupabase(request);

  const { data: assessment, error: aErr } = await admin
    .from("assessments")
    .select("*, batches(name)")
    .eq("id", assessmentId)
    .eq("institute_id", auth.instituteId)
    .single();

  if (aErr || !assessment) {
    return Response.json({ error: "Assessment not found" }, { status: 404 });
  }

  const access = await assertBatchAccess(admin, auth, assessment.batch_id);
  if (!access.ok) return Response.json({ error: access.error }, { status: access.status });

  const { data: results, error: rErr } = await admin
    .from("assessment_results")
    .select(`
      *,
      student:students(id, full_name, roll_no, guardian_phone)
    `)
    .eq("assessment_id", assessmentId);

  if (rErr) return Response.json({ error: rErr.message }, { status: 500 });

  return Response.json({
    assessment,
    results: results || [],
  });
}

async function handleSaveResults(request, { params }) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

  const assessmentId = params.id;
  const { results, defer_alerts = false } = await request.json();

  if (!Array.isArray(results)) {
    return Response.json({ error: "results array is required" }, { status: 400 });
  }

  const admin = createAdminClient();

  // Verify assessment exists and belongs to institute
  const { data: assessment, error: aErr } = await admin
    .from("assessments")
    .select("id, batch_id, max_marks")
    .eq("id", assessmentId)
    .eq("institute_id", auth.instituteId)
    .single();

  if (aErr || !assessment) {
    return Response.json({ error: "Assessment not found" }, { status: 404 });
  }

  const access = await assertBatchAccess(admin, auth, assessment.batch_id);
  if (!access.ok) return Response.json({ error: access.error }, { status: access.status });

  const studentCheck = await assertRoster(
    admin,
    auth.instituteId,
    assessment.batch_id,
    results.map((r) => r?.student_id)
  );
  if (!studentCheck.ok) {
    return Response.json({ error: studentCheck.error }, { status: studentCheck.status });
  }

  const maxMarks = Number(assessment.max_marks);

  // Validate and format scores
  const records = [];
  for (const r of results) {
    const marksObtained = Number(r.marks_obtained);
    if (r.marks_obtained == null || !["string","number"].includes(typeof r.marks_obtained) ||
        String(r.marks_obtained).trim()==="" || !Number.isFinite(marksObtained)) {
      return Response.json({error:"Enter a numeric score or omit the ungraded student."},{status:400});
    }

    if (marksObtained < 0 || marksObtained > maxMarks) {
      return Response.json({
        error: `Invalid score ${marksObtained} for student. Must be between 0 and ${maxMarks}`,
      }, { status: 400 });
    }

    records.push({
      assessment_id: assessmentId,
      student_id: r.student_id,
      marks_obtained: marksObtained,
      grade: calculateGrade(marksObtained, maxMarks),
      remarks: r.remarks || null,
    });
  }

  if (records.length && deliveryEnabled() && process.env.DISPATCH_QUEUE==="true") {
    const {data,error}=await admin.rpc("save_marks_and_queue",{
      org:assessment.institute_id || auth.instituteId,exam:assessmentId,actor:auth.user.id,entries:records,
    });
    if (error) return Response.json({error:"Could not save grades and alerts. Refresh the roster."},{status:409});
    return Response.json({success:true,savedCount:records.length,alerts:{ok:true,queuedCount:data,successCount:0}});
  }
  if (records.length > 0) {
    const { error: upsertErr } = await admin
      .from("assessment_results")
      .upsert(records, { onConflict: "assessment_id,student_id" });

    if (upsertErr) return Response.json({ error: upsertErr.message }, { status: 500 });
  }

  if(!deliveryEnabled()) return Response.json({success:true,savedCount:records.length,alerts:{ok:true,disabled:true}});

  // Every test notifies parents once. Callers may pass `defer_alerts: true` so
  // the Save button returns immediately (< 200ms) while the browser triggers
  // /api/messages/send asynchronously with per-chunk marks_sent_at stamping.
  let alerts = null;
  if (records.length > 0 && defer_alerts) {
    alerts = { deferred: true };
  } else if (records.length > 0) {
    const institute =
      auth.institute ||
      (await admin.from("institutes").select("*").eq("id", auth.instituteId).single()).data;

    if (institute) {
      const cooldown = checkSendCooldown({
        instituteId: auth.instituteId,
        kind: "marks",
        target: assessmentId,
      });
      if (!cooldown.allowed) {
        alerts = {
          ok: false,
          code: "COOLDOWN",
          retry_after_seconds: Math.max(1, Math.ceil(cooldown.resetInMs / 1000)),
          error:
            "Marks alerts were just sent for this assessment. Please wait a few seconds before sending again.",
        };
      } else {
        alerts = await dispatchMarksAlerts({
          admin,
          institute,
          assessmentId,
          createdBy: auth.user.id,
        });
      }
    }
  }

  return Response.json({
    success: true,
    savedCount: records.length,
    alerts,
    message: "Assessment scores saved successfully",
  });
}

export const POST = guardRoute("Assessment results save failed", handleSaveResults);

export const GET = guardRoute("Assessments results (GET) failed", handleGET);
