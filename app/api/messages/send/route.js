import crypto from "node:crypto";
import { getAuthContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  formatTemplateParameters,
  dispatchWithRetry,
  resolveProviderConfig,
  estimateMessageCostPaise,
  WHATSAPP_BATCH_SIZE,
  WHATSAPP_CHUNK_DELAY_MS,
  sleep,
} from "@/lib/whatsapp";
import { normalizePhone } from "@/lib/utils";
import { checkRateLimit, tooManyRequests } from "@/lib/rateLimit.mjs";
import { reserveMessageQuota, releaseMessageQuota } from "@/lib/quota.mjs";
import { recordProviderAlert, evaluateAndTriggerQuotaAlerts } from "@/lib/alerts.mjs";

export const dynamic = "force-dynamic";

const SERVER_TIME_BUDGET_MS = 7800;

export async function POST(request) {
  const startedAt = Date.now();
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

  const senderLimit = checkRateLimit(`messages:send:${auth.user?.id || auth.profile?.id}`, 600, 60 * 60 * 1000);
  if (!senderLimit.allowed) {
    return tooManyRequests(
      senderLimit.resetInMs,
      "You have sent a very large number of WhatsApp messages in the last hour. Please try again later."
    );
  }

  const body = await request.json();
  const {
    template_key,
    recipients,
    custom_token,
    custom_phone_id,
    custom_template_name,
    job_id: requestedJobId,
    total_recipients: requestedTotal,
    is_final_chunk: isFinalChunkBody,
  } = body;

  const isFinalChunk = isFinalChunkBody !== false;

  if (!template_key || !Array.isArray(recipients) || recipients.length === 0) {
    return Response.json({ error: "template_key and recipients array are required" }, { status: 400 });
  }

  const admin = createAdminClient();

  // 1. Fetch institute credentials & metadata
  const { data: institute, error: instErr } = await admin
    .from("institutes")
    .select("*")
    .eq("id", auth.instituteId)
    .single();

  if (instErr || !institute) {
    return Response.json({ error: "Institute record not found" }, { status: 404 });
  }

  // 2. Resolve provider config (Gupshup primary, Meta fallback) before reserving quota
  const providerConfig = resolveProviderConfig(institute, {
    accessToken: custom_token,
    phoneNumberId: custom_phone_id,
  });

  if (!providerConfig.configured) {
    await recordProviderAlert(admin, {
      instituteId: institute.id,
      provider: providerConfig.provider,
      alertType: "credentials_missing",
      severity: "warning",
      templateName: template_key,
      message: `${institute.name} attempted WhatsApp dispatch without configured ${providerConfig.provider} credentials.`,
    });
    return Response.json({
      error: "WhatsApp service is not configured yet for this institute. Please contact your account manager.",
    }, { status: 400 });
  }

  const templateName = (custom_template_name || template_key).trim();
  const schoolName = institute.name || "School Portal";

  // 3. Verify parent job upfront if continuing a chunked send
  let job = null;
  if (requestedJobId) {
    const { data: existingJob, error: existingErr } = await admin
      .from("message_jobs")
      .select("*")
      .eq("id", requestedJobId)
      .eq("institute_id", auth.instituteId)
      .single();

    if (existingErr || !existingJob) {
      return Response.json({ error: "Parent message job not found" }, { status: 404 });
    }
    job = existingJob;
  }

  // 4. Atomically reserve quota BEFORE dispatching
  const fullBatchRequired = requestedJobId
    ? recipients.length
    : Math.max(recipients.length, Number(requestedTotal) || 0);

  const reservation = await reserveMessageQuota(admin, auth.instituteId, recipients.length, {
    totalRequired: fullBatchRequired,
  });

  if (!reservation.allowed) {
    return Response.json(
      {
        success: false,
        code: reservation.code,
        error: reservation.error,
        used: reservation.used,
        remaining: reservation.remaining,
        attempted: fullBatchRequired,
        limit: reservation.limit,
      },
      { status: reservation.status || 403 }
    );
  }

  // 5. Create message_jobs record if chunk 1
  if (!job) {
    const { data: createdJob, error: jobErr } = await admin
      .from("message_jobs")
      .insert([
        {
          institute_id: auth.instituteId,
          template_key,
          status: "processing",
          total_count: Math.max(recipients.length, Number(requestedTotal) || 0),
          created_by: auth.user.id,
        },
      ])
      .select()
      .single();

    if (jobErr) {
      await releaseMessageQuota(admin, auth.instituteId, recipients.length);
      return Response.json({ error: jobErr.message }, { status: 500 });
    }
    job = createdJob;
  }

  // 6. Chunked dispatch with exponential backoff retry and bulk recipient inserts
  let successCount = 0;
  let failedCount = 0;
  let firstErrorMessage = null;
  let firstErrorCode = null;
  const dispatchResults = [];

  for (let c = 0; c < recipients.length; c += WHATSAPP_BATCH_SIZE) {
    if (c > 0 && Date.now() - startedAt > SERVER_TIME_BUDGET_MS) {
      const skipped = recipients.slice(c);
      for (const item of skipped) {
        failedCount++;
        dispatchResults.push({
          phone: item.phone || item.guardian_phone,
          success: false,
          error: "Skipped to stay within serverless timeout window",
        });
      }
      break;
    }

    const chunk = recipients.slice(c, c + WHATSAPP_BATCH_SIZE);
    const validItems = [];
    const rowsToInsert = [];

    for (let chunkIndex = 0; chunkIndex < chunk.length; chunkIndex++) {
      const item = chunk[chunkIndex];
      const globalIndex = c + chunkIndex;
      const phone = normalizePhone(item.phone || item.guardian_phone);
      const studentId = item.student_id || item.id || null;

      if (!phone) {
        failedCount++;
        dispatchResults.push({ phone: item.phone, success: false, error: "Missing or invalid phone" });
        continue;
      }

      const idempotencyKey = `${job.id}:${studentId || globalIndex}:${phone}:${crypto.randomUUID().slice(0, 8)}`;
      const templateParams = formatTemplateParameters(template_key, item, schoolName);

      validItems.push({ item, phone, templateParams, idempotencyKey });
      rowsToInsert.push({
        job_id: job.id,
        student_id: studentId && !String(studentId).startsWith("new-") ? studentId : null,
        phone,
        payload_snapshot: item,
        idempotency_key: idempotencyKey,
        status: "queued",
      });
    }

    const recordIdByKey = new Map();
    if (rowsToInsert.length > 0) {
      const { data: insertedRows } = await admin
        .from("message_recipients")
        .insert(rowsToInsert)
        .select("id, idempotency_key");

      for (const row of insertedRows || []) {
        recordIdByKey.set(row.idempotency_key, row.id);
      }
    }

    const chunkPromises = validItems.map(async ({ phone, templateParams, idempotencyKey }) => {
      const recipientId = recordIdByKey.get(idempotencyKey);
      try {
        const res = await dispatchWithRetry({
          ...providerConfig,
          recipientPhone: phone,
          templateName,
          parameters: templateParams,
        });

        successCount++;
        dispatchResults.push({ phone, success: true, messageId: res.messageId });

        if (recipientId) {
          await admin
            .from("message_recipients")
            .update({
              status: "sent",
              provider_message_id: res.messageId,
              sent_at: new Date().toISOString(),
            })
            .eq("id", recipientId);
        }
      } catch (err) {
        failedCount++;
        if (!firstErrorMessage) {
          firstErrorMessage = err.message;
          firstErrorCode = err.metaCode || err.status;
        }
        dispatchResults.push({ phone, success: false, error: err.message });

        if (recipientId) {
          await admin
            .from("message_recipients")
            .update({
              status: "failed",
              error_message: err.message,
            })
            .eq("id", recipientId);
        }
      }
    });

    await Promise.allSettled(chunkPromises);

    if (c + WHATSAPP_BATCH_SIZE < recipients.length) {
      await sleep(WHATSAPP_CHUNK_DELAY_MS);
    }
  }

  // 7. Record provider failure alert if errors occurred
  if (failedCount > 0 && firstErrorMessage) {
    await recordProviderAlert(admin, {
      instituteId: institute.id,
      provider: providerConfig.provider,
      alertType: "api_error",
      severity: successCount === 0 ? "critical" : "warning",
      templateName,
      errorCode: firstErrorCode,
      message: `${institute.name}: ${failedCount}/${recipients.length} failed on ${templateName} — ${firstErrorMessage}`,
      metadata: { job_id: job.id, successCount, failedCount },
    });
  }

  // 8. Release reserved slots for any dispatches that failed before acceptance
  let finalUsedThisMonth = reservation.usedAfter;
  if (failedCount > 0) {
    const released = await releaseMessageQuota(admin, auth.instituteId, failedCount);
    if (released !== null && released !== undefined) {
      finalUsedThisMonth = released;
    } else {
      finalUsedThisMonth = Math.max(0, reservation.usedAfter - failedCount);
    }
  }

  // 9. Update job totals + estimated Gupshup cost
  const totalSuccess = (job.success_count || 0) + successCount;
  const totalFailed = (job.failed_count || 0) + failedCount;
  const nextStatus = isFinalChunk
    ? (totalSuccess === 0 && totalFailed > 0 ? "failed" : "completed")
    : "processing";

  await admin
    .from("message_jobs")
    .update({
      status: nextStatus,
      success_count: totalSuccess,
      failed_count: totalFailed,
      estimated_cost_paise: estimateMessageCostPaise(template_key, totalSuccess),
      updated_at: new Date().toISOString(),
    })
    .eq("id", job.id);

  // 10. Evaluate 80% / 100% low-quota alerts
  if (successCount > 0) {
    await evaluateAndTriggerQuotaAlerts(admin, auth.instituteId, {
      usedAfter: finalUsedThisMonth,
      limit: reservation.limit,
    });
  }

  return Response.json({
    success: true,
    job_id: job.id,
    total: recipients.length,
    successCount,
    failedCount,
    usedThisMonth: finalUsedThisMonth,
    effectiveLimit: reservation.limit,
    quotaRemaining: Math.max(0, reservation.limit - finalUsedThisMonth),
    results: dispatchResults,
  });
}
