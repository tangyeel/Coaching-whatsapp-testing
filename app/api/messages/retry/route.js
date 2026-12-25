import { getAuthContext, requireInstituteAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { dispatchTemplateBatch } from "@/lib/whatsappDispatch";
import { checkSendCooldown, tooManyRequests } from "@/lib/rateLimit.mjs";
import { logAudit } from "@/lib/audit";
import { guardRoute } from "@/lib/monitor.mjs";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_RETRY_PER_CALL = 50;

// Re-dispatch only the recipients that failed in an earlier job. Marks original
// failed rows as 'retried' so double-clicking Retry never double-messages parents.
async function handleRetry(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });
  const forbidden = requireInstituteAdmin(auth, "Only institute admins can retry dispatches");
  if (forbidden) return forbidden;

  const body = await request.json().catch(() => ({}));
  const { job_id } = body;
  if (!job_id) return Response.json({ error: "job_id is required" }, { status: 400 });

  const cooldown = checkSendCooldown({
    instituteId: auth.instituteId,
    kind: "retry",
    target: job_id,
  });
  if (!cooldown.allowed) {
    const waitSeconds = Math.max(1, Math.ceil(cooldown.resetInMs / 1000));
    return tooManyRequests(
      cooldown.resetInMs,
      `Retry was just triggered for this dispatch. Please wait ${waitSeconds} seconds.`
    );
  }

  const admin = createAdminClient();

  const { data: job, error: jobErr } = await admin
    .from("message_jobs")
    .select("id, template_key, status, failed_count, total_count")
    .eq("id", job_id)
    .eq("institute_id", auth.instituteId)
    .single();

  if (jobErr || !job) return Response.json({ error: "Message job not found" }, { status: 404 });

  const { data: instituteRecord, error: instErr } = await admin
    .from("institutes")
    .select("*")
    .eq("id", auth.instituteId)
    .single();
  if (instErr || !instituteRecord) return Response.json({ error: "Institute record not found" }, { status: 404 });

  // Query actual failed rows directly so async webhook failures are retryable too.
  const { data: failedRows, error: rowsErr } = await admin
    .from("message_recipients")
    .select("id, student_id, phone, payload_snapshot")
    .eq("job_id", job.id)
    .eq("status", "failed")
    .order("id", { ascending: true })
    .limit(MAX_RETRY_PER_CALL);

  if (rowsErr) return Response.json({ error: rowsErr.message }, { status: 500 });
  if (!failedRows || failedRows.length === 0) {
    return Response.json({ error: "This dispatch has no remaining failed recipients" }, { status: 400 });
  }

  const recipients = [];
  const rowIdByRecipientIndex = new Map();

  for (const row of failedRows) {
    const snapshot =
      row.payload_snapshot && typeof row.payload_snapshot === "object" ? row.payload_snapshot : {};
    const phone = snapshot.guardian_phone || snapshot.phone || row.phone;
    if (!phone) continue;
    rowIdByRecipientIndex.set(recipients.length, row.id);
    recipients.push({
      ...snapshot,
      student_id: snapshot.student_id || row.student_id || undefined,
      guardian_phone: phone,
      phone,
      ref: snapshot.ref ?? null,
    });
  }

  if (recipients.length === 0) {
    return Response.json({ error: "The failed rows no longer carry a usable phone number" }, { status: 400 });
  }

  const result = await dispatchTemplateBatch({
    admin,
    institute: instituteRecord,
    templateKey: job.template_key,
    templateName: job.template_key,
    recipients,
    createdBy: auth.user.id,
  });

  if (!result.ok) {
    return Response.json(
      {
        success: false,
        code: result.code,
        error: result.error,
        used: result.used,
        remaining: result.remaining,
        limit: result.limit,
      },
      { status: result.status || 400 }
    );
  }

  // Mark succeeded rows on the original job as 'retried' so another Retry click
  // never messages those families twice.
  const succeededPhones = new Set(
    (result.results || []).filter((r) => r.success).map((r) => String(r.phone || ""))
  );
  const retriedOriginalIds = [];
  for (let i = 0; i < recipients.length; i++) {
    if (succeededPhones.has(String(recipients[i].phone || ""))) {
      const origId = rowIdByRecipientIndex.get(i);
      if (origId) retriedOriginalIds.push(origId);
    }
  }

  if (retriedOriginalIds.length > 0) {
    await admin
      .from("message_recipients")
      .update({ status: "retried" })
      .in("id", retriedOriginalIds);

    const nextFailedCount = Math.max(0, Number(job.failed_count || 0) - retriedOriginalIds.length);
    await admin
      .from("message_jobs")
      .update({ failed_count: nextFailedCount, updated_at: new Date().toISOString() })
      .eq("id", job.id);
  }

  // Sync fee_invoices.notice_sent_at when retrying fee reminders so the daily
  // cron does not send the same invoice notice again tomorrow.
  if (job.template_key === "fee_reminder") {
    const invoiceRefs = [
      ...new Set(
        (result.results || [])
          .filter((r) => r.success && r.ref)
          .map((r) => r.ref)
      ),
    ];
    if (invoiceRefs.length > 0) {
      await admin
        .from("fee_invoices")
        .update({ notice_sent_at: new Date().toISOString() })
        .eq("institute_id", auth.instituteId)
        .is("notice_sent_at", null)
        .in("id", invoiceRefs);
    }
  }

  await logAudit({
    institute_id: auth.instituteId,
    actor_id: auth.user.id,
    actor_email: auth.user.email,
    action: "message.retried",
    entity_type: "message_job",
    entity_id: job.id,
    entity_name: job.template_key,
    metadata: { retried: recipients.length, succeeded: result.successCount, new_job_id: result.jobId },
  });

  return Response.json({
    success: true,
    job_id: result.jobId,
    retried: recipients.length,
    successCount: result.successCount,
    failedCount: result.failedCount,
    message: `Re-sent ${result.successCount} of ${recipients.length} failed messages`,
  });
}

export const POST = guardRoute("Message retry failed", handleRetry);
