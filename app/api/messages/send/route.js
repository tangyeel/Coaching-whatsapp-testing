import { getAuthContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkRateLimit, tooManyRequests } from "@/lib/rateLimit.mjs";
import { ATTENDANCE_ALERT_TEMPLATE, MARKS_ALERT_TEMPLATE } from "@/lib/whatsappAlerts.mjs";
import { dispatchTemplateBatch } from "@/lib/whatsappDispatch";
import { dispatchAttendanceAlerts, dispatchMarksAlerts } from "@/lib/whatsappSend";
import { guardRoute } from "@/lib/monitor.mjs";

export const dynamic = "force-dynamic";

const STATUS_BY_CODE = {
  ALREADY_SENT: 409,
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
    { status: STATUS_BY_CODE[code] || 400 }
  );
}

function accepted(result) {
  return Response.json({
    success: true,
    job_id: result.jobId,
    provider: result.provider,
    total: result.total,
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

  // 1. Absence alerts. The absentees come from the saved session, so a present
  // student can neither be alerted nor billed, whatever the client sent.
  const wantsAttendance =
    Boolean(attendance_session_id) ||
    Boolean(batch_id && date) ||
    template_key === ATTENDANCE_ALERT_TEMPLATE;

  if (wantsAttendance) {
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
    const result = await dispatchMarksAlerts({
      admin,
      institute,
      assessmentId: assessment_id,
      resend: Boolean(resend),
      createdBy: auth.user.id,
    });
    return result.ok ? accepted(result) : rejected(result);
  }

  // 3. An explicit recipient list: single fee reminder, custom broadcast.
  if (!template_key || !Array.isArray(recipients) || recipients.length === 0) {
    return Response.json({ error: "template_key and recipients array are required" }, { status: 400 });
  }

  const result = await dispatchTemplateBatch({
    admin,
    institute,
    templateKey: template_key,
    templateName: (custom_template_name || template_key).trim(),
    recipients,
    createdBy: auth.user.id,
    providerOverrides: { accessToken: custom_token, phoneNumberId: custom_phone_id },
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
