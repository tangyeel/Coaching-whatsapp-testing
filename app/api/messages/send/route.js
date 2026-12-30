import {currentRecipient} from "@/lib/dispatchWorker";
import { getAuthContext, assertBatchAccess, requireInstituteAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkRateLimit, checkSendCooldown, tooManyRequests } from "@/lib/rateLimit.mjs";
import { buildFeeRecipients, ATTENDANCE_ALERT_TEMPLATE, MARKS_ALERT_TEMPLATE } from "@/lib/whatsappAlerts.mjs";
import { dispatchTemplateBatch } from "@/lib/whatsappDispatch";
import { dispatchAttendanceAlerts, dispatchMarksAlerts } from "@/lib/whatsappSend";
import { guardRoute } from "@/lib/monitor.mjs";
import { isUtilityTemplateKey } from "@/lib/quota.mjs";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const STATUS_BY_CODE = {
  ALREADY_SENT: 409,
  ANNOUNCEMENTS_DISABLED: 403,
  QUOTA_PAUSED: 403,
  QUOTA_EXCEEDED: 403,
  QUOTA_PARTIAL: 403,
  SUBSCRIPTION_STOPPED: 403,
  SUBSCRIPTION_ENDED: 403,
  TRIAL_EXPIRED: 403,
  INSTITUTE_SUSPENDED: 403,
  NO_ABSENTEES: 400,
  NO_RESULTS: 400,
  HOLIDAY: 400,
  SESSION_NOT_FOUND: 404,
  ASSESSMENT_NOT_FOUND: 404,
  SESSION_REQUIRED: 400,
  ASSESSMENT_REQUIRED: 400,
  NO_RECIPIENTS: 400,
  LOOKUP_FAILED: 500,
};

function rejected(result) {
  const { ok, code, error, ...rest } = result || {};
  return Response.json(
    { success: false, code, error: error || "Message dispatch failed", ...rest },
    { status: result?.status || STATUS_BY_CODE[code] || 400 }
  );
}

function accepted(result) {
  return Response.json({
    success: true,
    job_id: result.jobId,
    provider: result.provider,
    total: result.total,
    queuedCount: result.queuedCount || 0,
    successCount: result.successCount,
    failedCount: result.failedCount,
    usedThisMonth: result.usedThisMonth,
    effectiveLimit: result.effectiveLimit,
    quotaRemaining: result.quotaRemaining,
    session_id: result.sessionId || null,
    assessment_id: result.assessmentId || null,
    stamped: result.stamped ?? null,
    stampError: result.stampError || null,
    results: result.results,
  });
}

async function handleSend(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

  const senderLimit = checkRateLimit(`messages:send:${auth.user?.id || auth.profile?.id}`, 600, 60 * 60 * 1000);
  if (!senderLimit.allowed) {
    return tooManyRequests(
      senderLimit.resetInMs,
      "You have sent a very large number of WhatsApp messages in the last hour. Please try again later."
    );
  }

  const body = await request.json().catch(() => ({}));
  const {
    template_key,
    recipients,
    custom_token,
    custom_phone_id,
    custom_template_name,
    job_id: requestedJobId,
    total_recipients: requestedTotal,
    is_final_chunk: isFinalChunkBody,
    attendance_session_id,
    assessment_id,
    batch_id,
    date,
    resend,
  } = body;

  const admin = createAdminClient();

  const { data: institute, error: instErr } = await admin
    .from("institutes")
    .select("*")
    .eq("id", auth.instituteId)
    .single();

  if (instErr || !institute) {
    return Response.json({ error: "Institute record not found" }, { status: 404 });
  }

  if (template_key && !isUtilityTemplateKey(template_key)) {
    return Response.json(
      {
        success: false,
        code: "ANNOUNCEMENTS_DISABLED",
        error: "Announcements are paused. Only premade utility templates can be sent right now.",
      },
      { status: 403 }
    );
  }

  // 1. Absence alerts. The absentees come from the saved session, so a present
  // student can neither be alerted nor billed, whatever the client sent.
  const wantsAttendance =
    Boolean(attendance_session_id) ||
    Boolean(batch_id && date) ||
    template_key === ATTENDANCE_ALERT_TEMPLATE;

  if (wantsAttendance) {
    // Verify teacher is assigned to the target batch before sending alerts.
    let targetBatchId = batch_id || null;
    if (attendance_session_id) {
      const { data: sess } = await admin
        .from("attendance_sessions")
        .select("batch_id")
        .eq("id", attendance_session_id)
        .eq("institute_id", auth.instituteId)
        .maybeSingle();
      if (!sess?.batch_id || (batch_id && batch_id !== sess.batch_id)) {
        return Response.json({ error: "Session not found for this batch" }, { status: 404 });
      }
      targetBatchId = sess.batch_id;
    }
    if (targetBatchId) {
      const access = await assertBatchAccess(admin, auth, targetBatchId);
      if (!access.ok) return Response.json({ error: access.error }, { status: access.status });
    }

    const cooldownTarget = attendance_session_id || `${batch_id || ""}:${date || ""}`;
    if (cooldownTarget && cooldownTarget !== ":") {
      const cooldown = checkSendCooldown({
        instituteId: auth.instituteId,
        kind: "attendance",
        target: cooldownTarget,
      });
      if (!cooldown.allowed) {
        const waitSeconds = Math.max(1, Math.ceil(cooldown.resetInMs / 1000));
        return tooManyRequests(
          cooldown.resetInMs,
          `Attendance alerts were just sent for this batch. Please wait ${waitSeconds} seconds before sending again.`
        );
      }
    }
    const result = await dispatchAttendanceAlerts({
      admin,
      institute,
      sessionId: attendance_session_id,
      batchId: batch_id,
      date,
      resend: Boolean(resend),
      createdBy: auth.user.id,
    });
    return result.ok ? accepted(result) : rejected(result);
  }

  // 2. Marks, one message per scored student, read from the saved results.
  if (assessment_id || template_key === MARKS_ALERT_TEMPLATE) {
    if (assessment_id) {
      const { data: assess } = await admin
        .from("assessments")
        .select("batch_id")
        .eq("id", assessment_id)
        .eq("institute_id", auth.instituteId)
        .maybeSingle();
      if (!assess?.batch_id || (batch_id && batch_id !== assess.batch_id)) {
        return Response.json({ error: "Assessment not found for this batch" }, { status: 404 });
      }
      const access = await assertBatchAccess(admin, auth, assess.batch_id);
      if (!access.ok) return Response.json({ error: access.error }, { status: access.status });
      const cooldown = checkSendCooldown({
        instituteId: auth.instituteId,
        kind: "marks",
        target: assessment_id,
      });
      if (!cooldown.allowed) {
        const waitSeconds = Math.max(1, Math.ceil(cooldown.resetInMs / 1000));
        return tooManyRequests(
          cooldown.resetInMs,
          `Marks alerts were just sent for this assessment. Please wait ${waitSeconds} seconds before sending again.`
        );
      }
    }
    const result = await dispatchMarksAlerts({
      admin,
      institute,
      assessmentId: assessment_id,
      resend: Boolean(resend),
      createdBy: auth.user.id,
    });
    return result.ok ? accepted(result) : rejected(result);
  }

  // 3. An explicit recipient list (single fee reminder, receipt, etc.): admin only.
  const forbidden = requireInstituteAdmin(auth, "Only institute admins can dispatch custom or fee messages");
  if (forbidden) return forbidden;

  if (!template_key || !Array.isArray(recipients) || recipients.length === 0) {
    return Response.json({ error: "template_key and recipients array are required" }, { status: 400 });
  }

  if (body.queue_overdue === true && process.env.DISPATCH_QUEUE !== "true") {
    return Response.json({code:"QUEUE_DISABLED"},{status:409});
  }
  if (!requestedJobId) {
    const recipientSignature = recipients
      .map((r) => String(r?.student_id || r?.guardian_phone || r?.phone || "").trim())
      .filter(Boolean)
      .sort()
      .join(",")
      .slice(0, 160);
    const cooldown = checkSendCooldown({
      instituteId: auth.instituteId,
      kind: "template",
      target: `${template_key}:${recipientSignature}`,
    });
    if (!cooldown.allowed) {
      const waitSeconds = Math.max(1, Math.ceil(cooldown.resetInMs / 1000));
      return tooManyRequests(
        cooldown.resetInMs,
        `This message was just sent. Please wait ${waitSeconds} seconds before sending again.`
      );
    }
  }

  let source = null;
  let verified = recipients;
  if (template_key === "fee_reminder" || template_key === "fee_paid") {
    const kind = template_key === "fee_paid" ? "receipt" : "manual_reminder";
    const bulk = body.queue_overdue === true && kind === "manual_reminder";

    if (recipients.length > (bulk ? 1000 : 100) || recipients.some(row=>!row?.ref || !row?.student_id)) {
      return Response.json({error:"Refresh the ledger to verify the selected records."},{status:409});
    }
    source = {kind,revision:requestedJobId || crypto.randomUUID()};
    verified = [];
    if (bulk) {
      const selected=new Map(recipients.map(row=>[row.ref,row.student_id]));
      if(selected.size!==recipients.length || requestedJobId) return Response.json({error:"Invalid selection"},{status:400});
      for (let i=0;i<recipients.length;i+=100) {
        const ids=recipients.slice(i,i+100).map(row=>row.ref);
        const {data,error}=await admin.from("fee_invoices")
          .select("id,student_id,invoice_no,amount_due,amount_paid,due_date,student:students(full_name,institute_id,guardian_name,guardian_phone,is_active,deleted_at)")
          .eq("institute_id",institute.id).in("id",ids).in("status",["unpaid","partial"]);
        if(error) throw error;
        const current=buildFeeRecipients({invoices:data.filter(row=>row.student?.is_active && !row.student.deleted_at &&
          row.student.institute_id===institute.id && row.student_id===selected.get(row.id) && row.student.guardian_phone)});
        if(current.length!==ids.length) return Response.json({error:"The ledger changed. Refresh before sending."},{status:409});
        verified.push(...current);
      }
    } else for (let i=0;i<recipients.length;i+=10) {
      const current = await Promise.all(recipients.slice(i,i+10).map(row=>currentRecipient(admin,institute,{
        source_kind:kind,source_id:row.ref,student_id:row.student_id,
      })));
      if (current.some(item=>!item?.guardian_phone)) {
        return Response.json({error:"The ledger or recipient changed. Refresh before sending."},{status:409});
      }
      verified.push(...current);
    }
  }
  // Only global admins may override provider credentials on a dispatch call.
  const providerOverrides = auth.isGlobalAdmin
    ? { accessToken: custom_token, phoneNumberId: custom_phone_id }
    : {};

  const result = await dispatchTemplateBatch({
    admin,
    institute,
    templateKey: template_key,
    templateName: (auth.isGlobalAdmin && custom_template_name || template_key).trim(),
    recipients:verified,source,
    createdBy: auth.user.id,
    providerOverrides,
    resumeJobId: requestedJobId || null,
    isFinalChunk: isFinalChunkBody !== false,
    totalRecipients: requestedTotal,
  });

  if (!result.ok) {
    return Response.json(
      {
        success: false,
        code: result.code,
        error: result.error,
        used: result.used,
        remaining: result.remaining,
        attempted: result.attempted,
        limit: result.limit,
      },
      { status: result.status || 400 }
    );
  }

  return accepted(result);
}

export const POST = guardRoute("WhatsApp send failed", handleSend);
