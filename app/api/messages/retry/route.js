import { getAuthContext, requireInstituteAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendCurrent } from "@/lib/dispatchWorker";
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

  if (job.status === "cancelled") return Response.json({error:"Job cancelled"},{status:409});

  const { data: instituteRecord, error: instErr } = await admin
    .from("institutes")
    .select("*")
    .eq("id", auth.instituteId)
    .single();
  if (instErr || !instituteRecord) return Response.json({ error: "Institute record not found" }, { status: 404 });

  // Query actual failed rows directly so async webhook failures are retryable too.
  const { data: failedRows, error: rowsErr } = await admin
    .from("message_recipients")
    .select("id, student_id, source_id, source_kind, status")
    .eq("job_id", job.id)
    .eq("status", "failed")
    .order("id", { ascending: true })
    .limit(MAX_RETRY_PER_CALL);

  if (rowsErr) return Response.json({ error: rowsErr.message }, { status: 500 });
  if (!failedRows || failedRows.length === 0) {
    return Response.json({ error: "This dispatch has no remaining failed recipients" }, { status: 400 });
  }

  const recipients = failedRows.filter(row => row.source_id && row.source_kind);
  if (!recipients.length) return Response.json({error:"No verified source. Create a fresh preview."},{status:409});
  const started = Date.now();
  let successCount = 0;
  let attempted = 0;
  let queued = 0;
  const jobs = [];
  for (const row of recipients) {
    if (Date.now()-started>35000) break;
    const result = await sendCurrent(admin,instituteRecord,job,row,auth.user.id);
    attempted++;
    queued += result.queuedCount || 0;
    if (result.jobId) jobs.push(result.jobId);
    if (result.results?.some(item => item.originalId === row.id && item.recipientId)) {
      const {error} = await admin.from("message_recipients").update({status:"retried"})
        .eq("id",row.id).eq("status","failed");
      if (error) throw error;
    }
    successCount += result.successCount || 0;
  }
  const {error} = await admin.rpc("refresh_dispatch",{target:job.id});
  if (error) throw error;
  const result = {successCount,failedCount:attempted-successCount-queued,jobId:jobs[0],jobs};
  await logAudit({
    institute_id: auth.instituteId,
    actor_id: auth.user.id,
    actor_email: auth.user.email,
    action: "message.retried",
    entity_type: "message_job",
    entity_id: job.id,
    entity_name: job.template_key,
    metadata: { retried: attempted, succeeded: result.successCount, new_job_ids: jobs },
  });

  return Response.json({
    success: true,
    job_id: result.jobId,
    retried: attempted,
    successCount: result.successCount,
    failedCount: result.failedCount,
    queuedCount:queued,
    message: queued ? queued+" retries queued." : `Re-sent ${result.successCount} of ${attempted} failed messages`,
  });
}

export const POST = guardRoute("Message retry failed", handleRetry);
