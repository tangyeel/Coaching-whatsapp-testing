import { getAuthContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { dispatchTemplateBatch } from "@/lib/whatsappDispatch";
import { logAudit } from "@/lib/audit";
import { guardRoute } from "@/lib/monitor.mjs";

export const dynamic = "force-dynamic";

// Re-dispatch only the recipients that failed in an earlier job. The original
// payload snapshot is replayed, so names, amounts and invoice numbers stay
// exactly as they were on the first attempt.
async function handleRetry(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });
  if (auth.isTeacher) return Response.json({ error: "Only institute admins can retry dispatches" }, { status: 403 });

  const body = await request.json().catch(() => ({}));
  const { job_id } = body;
  if (!job_id) return Response.json({ error: "job_id is required" }, { status: 400 });

  const admin = createAdminClient();

  const { data: job, error: jobErr } = await admin
    .from("message_jobs")
    .select("id, template_key, status, failed_count, total_count")
    .eq("id", job_id)
    .eq("institute_id", auth.instituteId)
    .single();

  if (jobErr || !job) return Response.json({ error: "Message job not found" }, { status: 404 });
  if (!job.failed_count) return Response.json({ error: "This dispatch has no failed recipients" }, { status: 400 });

  const { data: instituteRecord, error: instErr } = await admin
    .from("institutes")
    .select("*")
    .eq("id", auth.instituteId)
    .single();
  if (instErr || !instituteRecord) return Response.json({ error: "Institute record not found" }, { status: 404 });

  const { data: failedRows, error: rowsErr } = await admin
    .from("message_recipients")
    .select("id, student_id, phone, payload_snapshot")
    .eq("job_id", job.id)
    .eq("status", "failed")
    .order("id", { ascending: true })
    .limit(100);

  if (rowsErr) return Response.json({ error: rowsErr.message }, { status: 500 });

  const recipients = (failedRows || [])
    .map((row) => {
      const snapshot =
        row.payload_snapshot && typeof row.payload_snapshot === "object" ? row.payload_snapshot : {};
      const phone = snapshot.guardian_phone || snapshot.phone || row.phone;
      if (!phone) return null;
      return {
        ...snapshot,
        student_id: snapshot.student_id || row.student_id || undefined,
        guardian_phone: phone,
        phone,
        ref: snapshot.ref ?? null,
      };
    })
    .filter(Boolean);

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

  await logAudit({
    institute_id: auth.instituteId,
    actor_id: auth.user.id,
    actor_email: auth.user.email,
    action: "message.retried",
    entity_type: "message_job",
    entity_id: job.id,
    entity_name: job.template_key,
    metadata: { retried: recipients.length, new_job_id: result.jobId },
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
