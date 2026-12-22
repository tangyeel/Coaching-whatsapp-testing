// Shared outbound template dispatch.
//
// The send route, the assessment save, the invoice save and the daily fee cron
// all use this one function, so quota reservation, provider resolution, the
// job/recipient audit rows, failure alerts and the estimated cost ledger apply
// to every send regardless of which feature triggered it.
//
// Extracted from app/api/messages/send/route.js without changing its rules.

import crypto from "node:crypto";
import {
  WHATSAPP_BATCH_SIZE,
  WHATSAPP_CHUNK_DELAY_MS,
  dispatchWithRetry,
  estimateMessageCostPaise,
  formatTemplateParameters,
  resolveProviderConfig,
  sleep,
} from "@/lib/whatsapp";
import { normalizePhone } from "@/lib/utils";
import {
  creditCostForTemplate,
  isUtilityTemplateKey,
  releaseMessageQuota,
  reserveMessageQuota,
} from "@/lib/quota.mjs";
import { evaluateAndTriggerQuotaAlerts, recordProviderAlert } from "@/lib/alerts.mjs";

export const SERVER_TIME_BUDGET_MS = 7800;

function failed(status, code, error, extra = {}) {
  return { ok: false, status, code, error, ...extra };
}

export async function dispatchTemplateBatch({
  admin,
  institute,
  templateKey,
  templateName,
  recipients,
  createdBy = null,
  providerOverrides = {},
  resumeJobId = null,
  isFinalChunk = true,
  totalRecipients = null,
  startedAt = Date.now(),
  timeBudgetMs = SERVER_TIME_BUDGET_MS,
}) {
  if (!institute?.id) return failed(404, "INSTITUTE_NOT_FOUND", "Institute record not found");
  if (!templateKey) return failed(400, "TEMPLATE_REQUIRED", "template_key is required");
  if (!isUtilityTemplateKey(templateKey)) {
    return failed(
      403,
      "ANNOUNCEMENTS_DISABLED",
      "Announcements are paused. Only premade utility templates can be sent right now."
    );
  }

  const list = (Array.isArray(recipients) ? recipients : []).filter(Boolean);
  if (list.length === 0) {
    return failed(400, "NO_RECIPIENTS", "There is nobody to notify for this selection.");
  }

  const name = (templateName || templateKey).trim();
  const schoolName = institute.name || "School Portal";

  // 1. Resolve provider config (Gupshup preferred, Meta fallback) before quota.
  const providerConfig = resolveProviderConfig(institute, providerOverrides);
  if (!providerConfig.configured) {
    await recordProviderAlert(admin, {
      instituteId: institute.id,
      provider: providerConfig.provider,
      alertType: "credentials_missing",
      severity: "warning",
      templateName,
      message: `${institute.name} attempted WhatsApp dispatch without configured ${providerConfig.provider} credentials.`,
    });
    return failed(
      400,
      "NO_CREDENTIALS",
      "WhatsApp service is not configured yet for this institute. Please contact your account manager."
    );
  }

  // 2. Verify the parent job upfront when continuing a chunked send.
  let job = null;
  if (resumeJobId) {
    const { data: existingJob, error: existingErr } = await admin
      .from("message_jobs")
      .select("*")
      .eq("id", resumeJobId)
      .eq("institute_id", institute.id)
      .single();

    if (existingErr || !existingJob) {
      return failed(404, "JOB_NOT_FOUND", "Parent message job not found");
    }
    job = existingJob;
  }

  // 3. Atomically reserve credits before dispatching anything.
  const creditCost = creditCostForTemplate(templateKey);
  const fullBatchMessages = resumeJobId
    ? list.length
    : Math.max(list.length, Number(totalRecipients) || 0);

  const reservation = await reserveMessageQuota(admin, institute.id, list.length, {
    totalRequired: fullBatchMessages,
    creditCost,
  });

  if (!reservation.allowed) {
    return failed(
      reservation.status || 403,
      reservation.code || "QUOTA_EXCEEDED",
      reservation.error || "Yearly WhatsApp credit quota exceeded.",
      {
        used: reservation.used,
        remaining: reservation.remaining,
        attempted: fullBatchMessages * creditCost,
        limit: reservation.limit,
      }
    );
  }

  // 4. Create the job on the first chunk.
  if (!job) {
    const { data: createdJob, error: jobErr } = await admin
      .from("message_jobs")
      .insert([
        {
          institute_id: institute.id,
          template_key: templateKey,
          status: "processing",
          total_count: fullBatchMessages,
          created_by: createdBy,
        },
      ])
      .select()
      .single();

    if (jobErr) {
      await releaseMessageQuota(admin, institute.id, list.length * creditCost);
      return failed(500, "JOB_FAILED", jobErr.message);
    }
    job = createdJob;
  }

  // 5. Chunked dispatch with backoff retry and bulk recipient inserts.
  let successCount = 0;
  let failedCount = 0;
  let firstErrorMessage = null;
  let firstErrorCode = null;
  const dispatchResults = [];

  for (let c = 0; c < list.length; c += WHATSAPP_BATCH_SIZE) {
    if (c > 0 && Date.now() - startedAt > timeBudgetMs) {
      for (const item of list.slice(c)) {
        failedCount++;
        dispatchResults.push({
          ref: item.ref ?? item.student_id ?? null,
          phone: item.phone || item.guardian_phone,
          success: false,
          error: "Skipped to stay within serverless timeout window",
        });
      }
      break;
    }

    const chunk = list.slice(c, c + WHATSAPP_BATCH_SIZE);
    const validItems = [];
    const rowsToInsert = [];

    for (let chunkIndex = 0; chunkIndex < chunk.length; chunkIndex++) {
      const item = chunk[chunkIndex];
      const globalIndex = c + chunkIndex;
      const phone = normalizePhone(item.phone || item.guardian_phone);
      const studentId = item.student_id || item.id || null;

      if (!phone) {
        failedCount++;
        dispatchResults.push({
          ref: item.ref ?? null,
          phone: item.phone || item.guardian_phone,
          success: false,
          error: "Missing or invalid phone",
        });
        continue;
      }

      const idempotencyKey = `${job.id}:${studentId || globalIndex}:${phone}:${crypto.randomUUID().slice(0, 8)}`;
      const templateParams = formatTemplateParameters(templateKey, item, schoolName);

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

    await Promise.allSettled(
      validItems.map(async ({ item, phone, templateParams, idempotencyKey }) => {
        const recipientId = recordIdByKey.get(idempotencyKey);
        try {
          const res = await dispatchWithRetry({
            ...providerConfig,
            recipientPhone: phone,
            templateName: name,
            parameters: templateParams,
          });

          successCount++;
          dispatchResults.push({
            ref: item.ref ?? item.student_id ?? null,
            phone,
            success: true,
            messageId: res.messageId,
          });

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
          dispatchResults.push({
            ref: item.ref ?? item.student_id ?? null,
            phone,
            success: false,
            error: err.message,
          });

          if (recipientId) {
            await admin
              .from("message_recipients")
              .update({ status: "failed", error_message: err.message })
              .eq("id", recipientId);
          }
        }
      })
    );

    if (c + WHATSAPP_BATCH_SIZE < list.length) {
      await sleep(WHATSAPP_CHUNK_DELAY_MS);
    }
  }

  // 6. Record a provider alert when anything failed.
  if (failedCount > 0 && firstErrorMessage) {
    await recordProviderAlert(admin, {
      instituteId: institute.id,
      provider: providerConfig.provider,
      alertType: "api_error",
      severity: successCount === 0 ? "critical" : "warning",
      templateName: name,
      errorCode: firstErrorCode,
      message: `${institute.name}: ${failedCount}/${list.length} failed on ${name} - ${firstErrorMessage}`,
      metadata: { job_id: job.id, successCount, failedCount },
    });
  }

  // 7. Give back reserved credits for sends the provider never accepted.
  let finalUsedThisMonth = reservation.usedAfter;
  if (failedCount > 0) {
    const released = await releaseMessageQuota(admin, institute.id, failedCount * creditCost);
    finalUsedThisMonth =
      released !== null && released !== undefined
        ? released
        : Math.max(0, reservation.usedAfter - failedCount * creditCost);
  }

  // 8. Job totals and the estimated provider cost.
  const totalSuccess = (job.success_count || 0) + successCount;
  const totalFailed = (job.failed_count || 0) + failedCount;
  const nextStatus = isFinalChunk
    ? totalSuccess === 0 && totalFailed > 0
      ? "failed"
      : "completed"
    : "processing";

  await admin
    .from("message_jobs")
    .update({
      status: nextStatus,
      success_count: totalSuccess,
      failed_count: totalFailed,
      estimated_cost_paise: estimateMessageCostPaise(templateKey, totalSuccess),
      updated_at: new Date().toISOString(),
    })
    .eq("id", job.id);

  // 9. 80% / 100% low-quota alerts.
  if (successCount > 0) {
    await evaluateAndTriggerQuotaAlerts(admin, institute.id, {
      usedAfter: finalUsedThisMonth,
      limit: reservation.limit,
    });
  }

  return {
    ok: true,
    jobId: job.id,
    provider: providerConfig.provider,
    senderMode: providerConfig.senderMode,
    senderLabel: providerConfig.senderLabel,
    templateKey,
    total: list.length,
    successCount,
    failedCount,
    usedThisMonth: finalUsedThisMonth,
    effectiveLimit: reservation.limit,
    quotaRemaining: Math.max(0, reservation.limit - finalUsedThisMonth),
    results: dispatchResults,
  };
}
