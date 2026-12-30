import {deliveryEnabled} from "@/lib/features.mjs";
import { dispatchKey, uncertainDelivery } from "@/lib/dispatchIdentity.mjs";
// Shared outbound template dispatch.
//
// The send route, the assessment save, the invoice save and the daily fee cron
// all use this one function, so opt-out suppression, shared-tier protection,
// quota reservation, provider resolution, audit rows, failure alerts and
// estimated cost accounting apply uniformly across every send path.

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
import { last10Digits } from "@/lib/senderMode.mjs";
import {
  creditCostForTemplate,
  isUtilityTemplateKey,
  releaseMessageQuota,
  reserveMessageQuota,
} from "@/lib/quota.mjs";
import { evaluateAndTriggerQuotaAlerts, recordProviderAlert } from "@/lib/alerts.mjs";

export const SERVER_TIME_BUDGET_MS = 45000;

// Fatal account/template errors where retrying remaining recipients in the
// same batch would only generate redundant failures.
const FATAL_META_CODES = new Set([190, 131042, 132001, 131048]);

function failed(status, code, error, extra = {}) {
  return { ok: false, status, code, error, ...extra };
}

async function loadOptedOutTails(admin, instituteId, senderMode, phoneTails) {
  const uniqueTails = [...new Set(phoneTails.filter((t) => t && t.length === 10))];
  if (uniqueTails.length === 0) return new Set();
  try {
    const scopes = senderMode === "shared" ? ["shared", String(instituteId)] : [String(instituteId)];
    const { data, error } = await admin
      .from("whatsapp_opt_outs")
      .select("phone_tail")
      .in("scope_key", scopes)
      .in("phone_tail", uniqueTails);

    if (error || !Array.isArray(data)) return null;
    return new Set(data.map((row) => row.phone_tail));
  } catch {
    return null;
  }
}

async function resolveTemplateMeta(admin, instituteId, templateKey) {
  try {
    const { data } = await admin
      .from("message_templates")
      .select("name, language_code, provider_template_id")
      .eq("institute_id", instituteId)
      .eq("name", templateKey)
      .maybeSingle();
    return data || null;
  } catch {
    return null;
  }
}

async function checkSharedDailyCap(admin, instituteId, sendingCount) {
  const cap = Number(process.env.SHARED_DAILY_INSTITUTE_CAP || 500);
  if (!Number.isFinite(cap) || cap <= 0) return { allowed: true };
  try {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { data: jobs, error } = await admin
      .from("message_jobs")
      .select("success_count")
      .eq("institute_id", instituteId)
      .gte("created_at", since);
    if (error || !jobs) return {unavailable:true};
    const sentLast24h = (jobs || []).reduce((acc, j) => acc + Number(j.success_count || 0), 0);
    if (sentLast24h + sendingCount > cap) {
      return {
        allowed: false,
        sentLast24h,
        cap,
      };
    }
  } catch {
    return {unavailable:true};
  }
  return { allowed: true };
}

export async function dispatchTemplateBatch({
  admin,
  institute,
  templateKey,
  templateName,
  recipients,
  createdBy = null,
  providerOverrides = {},
  source = null,
  lease = null,
  resumeJobId = null,
  isFinalChunk = true,
  totalRecipients = null,
  startedAt = Date.now(),
  timeBudgetMs = SERVER_TIME_BUDGET_MS,
  deadlineMs = null,
  onChunkComplete = null,
}) {
  if (!institute?.id) return failed(404, "INSTITUTE_NOT_FOUND", "Institute record not found");
  if (!deliveryEnabled() || institute.dispatch_paused) return failed(503, "PAUSED", "Messaging paused");
  if (!templateKey) return failed(400, "TEMPLATE_REQUIRED", "template_key is required");
  if (!isUtilityTemplateKey(templateKey)) {
    return failed(
      403,
      "ANNOUNCEMENTS_DISABLED",
      "Announcements are paused. Only premade utility templates can be sent right now."
    );
  }

  const rawList = (Array.isArray(recipients) ? recipients : []).filter(Boolean);
  if (rawList.length === 0) {
    return failed(400, "NO_RECIPIENTS", "There is nobody to notify for this selection.");
  }

  const effectiveDeadline = deadlineMs || startedAt + timeBudgetMs;
  const name = (templateName || templateKey).trim();
  const schoolName = institute.name || "School Portal";

  // 1. Resolve provider config before quota.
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

  // 2. Enforce persistent STOP opt-out suppression BEFORE reserving/charging credits.
  const optedOutTails = await loadOptedOutTails(
    admin,
    institute.id,
    providerConfig.senderMode,
    rawList.map((item) => last10Digits(item.phone || item.guardian_phone))
  );

  if (!optedOutTails) return failed(503, "CONSENT_UNAVAILABLE", "Could not verify opt-outs. Try again later.");
  const list = [];
  const optOutSkipped = [];
  for (const item of rawList) {
    const tail = last10Digits(item.phone || item.guardian_phone);
    if (tail && optedOutTails.has(tail)) {
      optOutSkipped.push({
        ref: item.ref ?? item.student_id ?? null,
        phone: item.phone || item.guardian_phone,
        success: false,
        skippedOptOut: true,
        error: "Parent opted out via STOP",
      });
    } else {
      list.push(item);
    }
  }

  if (list.length === 0) {
    return {
      ok: true,
      jobId: resumeJobId || null,
      provider: providerConfig.provider,
      total: rawList.length,
      successCount: 0,
      failedCount: 0,
      skippedOptOutCount: optOutSkipped.length,
      results: optOutSkipped,
    };
  }

  // 3. Protect shared Meta messaging tier against a single noisy tenant.
  if (!lease && providerConfig.senderMode === "shared") {
    const capCheck = await checkSharedDailyCap(admin, institute.id, list.length);
    if (capCheck.unavailable) return failed(503,"CAP_UNAVAILABLE","Could not verify sender limit");
    if (!capCheck.allowed) {
      return failed(
        429,
        "SHARED_DAILY_CAP",
        `Daily shared-sender safeguard reached (${capCheck.sentLast24h}/${capCheck.cap} messages in 24h). Try again later or contact support to raise your daily cap.`
      );
    }
  }

  // 4. Verify parent job when continuing a chunked send.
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
    if (existingJob.template_key !== templateKey || existingJob.status === "cancelled") return failed(409,"JOB_MISMATCH","Invalid job");
    job = existingJob;
  }

  // 5. Atomically reserve credits before dispatching anything.
  const creditCost = creditCostForTemplate(templateKey);
  const fullBatchMessages = resumeJobId
    ? list.length
    : Math.max(list.length, Number(totalRecipients) || 0);

  const enqueue = !lease && source && process.env.DISPATCH_QUEUE === "true";
  const reservation = enqueue || lease ? {allowed:true} : await reserveMessageQuota(admin, institute.id, list.length, {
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

  // 6. Create the job on the first chunk.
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
      if (!enqueue) await releaseMessageQuota(admin, institute.id, list.length * creditCost);
      return failed(500, "JOB_FAILED", jobErr.message);
    }
    job = createdJob;
  }

  const keyFor = (item, phone) => dispatchKey({ instituteId: institute.id, jobId: job.id, source, item, phone });
  const origin = item => source ? {
    source_kind: source.kind, source_id: source.id || item.ref, original_id: source.originalId || null,
  } : {};
  if (enqueue) {
    const rows = list.map(item => ({
      ...origin(item), job_id: job.id, student_id: item.student_id, status: "pending",
      phone: normalizePhone(item.guardian_phone || item.phone), idempotency_key: keyFor(item),
      payload_snapshot: { ref: item.ref },
    }));
    const {data, error} = await admin.from("message_recipients").upsert(rows, {
      onConflict:"idempotency_key", ignoreDuplicates:true
    }).select("id");
    if (!data?.length && !resumeJobId) await admin.from("message_jobs").update({total_count:0,status:error ? "failed" : "completed"}).eq("id",job.id);
    if (error || !data) return failed(503,"QUEUE_ERROR","Could not queue messages");
    return {ok:true,jobId:job.id,queuedCount:data.length,total:list.length,successCount:0,failedCount:0,results:data.map(row=>({recipientId:row.id,originalId:source.originalId,queued:true}))};
  }
  const templateMeta = await resolveTemplateMeta(admin, institute.id, name);
  const templateId = templateMeta?.provider_template_id || undefined;
  const languageCode =
    templateMeta?.language_code || process.env.META_TEMPLATE_LANGUAGE || "en";

  // 7. Chunked dispatch with backoff retry, deterministic idempotency, and per-chunk stamping.
  let successCount = 0;
  let failedCount = 0;
  let heldCount = 0;
  let firstErrorMessage = null;
  let firstErrorCode = null;
  let fatalAbortError = null;
  const dispatchResults = [...optOutSkipped];

  for (let c = 0; c < list.length; c += WHATSAPP_BATCH_SIZE) {
    if (fatalAbortError || Date.now() >= effectiveDeadline) {
      const reason = fatalAbortError
        ? `Aborted after fatal provider error: ${fatalAbortError}`
        : "timeout_skipped";
      const skippedSlice = list.slice(c);
      const skippedRows = [];

      for (let i = 0; i < skippedSlice.length; i++) {
        const item = skippedSlice[i];
        const phone = normalizePhone(item.phone || item.guardian_phone);
        const studentId = item.student_id || item.id || null;
        failedCount++;
        dispatchResults.push({
          ref: item.ref ?? studentId ?? null,
          phone: phone || item.phone || item.guardian_phone,
          success: false,
          error: reason,
        });
        if (phone) {
          skippedRows.push({
            job_id: job.id,
            student_id: studentId && !String(studentId).startsWith("new-") ? studentId : null,
            phone,
            payload_snapshot: item, ...origin(item),
            idempotency_key: keyFor(item, phone),
            status: "failed",
            error_message: reason,
          });
        }
      }

      if (skippedRows.length > 0) {
        await admin
          .from("message_recipients")
          .upsert(skippedRows, { onConflict: "idempotency_key", ignoreDuplicates: true });
      }
      break;
    }

    const chunk = list.slice(c, c + WHATSAPP_BATCH_SIZE);
    const validItems = [];
    const rowsToInsert = [];

    for (let chunkIndex = 0; chunkIndex < chunk.length; chunkIndex++) {
      const item = chunk[chunkIndex];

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

      const idempotencyKey = keyFor(item, phone);
      const templateParams = formatTemplateParameters(templateKey, item, schoolName);

      validItems.push({ item, phone, templateParams, idempotencyKey });
      rowsToInsert.push({
        job_id: job.id,
        student_id: studentId && !String(studentId).startsWith("new-") ? studentId : null,
        phone,
        payload_snapshot: item, ...origin(item),
        idempotency_key: idempotencyKey,
        status: "sending", lease_until:new Date(Date.now()+90000).toISOString(),
      });
    }

    const recordIdByKey = new Map();
    if (lease && validItems.length === 1) {
      const {data,error} = await admin.rpc("begin_dispatch",{
        target:lease.id,worker:lease.lease_owner,destination:validItems[0].phone,
        daily_limit:providerConfig.senderMode==="shared" ? Number(process.env.SHARED_DAILY_INSTITUTE_CAP || 500) : 0,
      });
      if (error || !data?.allowed) return failed(503,data?.code || "LEASE_UNAVAILABLE","Could not claim message");
      reservation.usedAfter=data.used_after;
      reservation.limit=data.effective_limit;
      recordIdByKey.set(validItems[0].idempotencyKey,lease.id);
    } else if (!lease && rowsToInsert.length > 0) {
      const { data: insertedRows, error: claimError } = await admin
        .from("message_recipients")
        .upsert(rowsToInsert, { onConflict: "idempotency_key", ignoreDuplicates: true })
        .select("id, idempotency_key");

      for (const row of claimError ? [] : insertedRows || []) {
        recordIdByKey.set(row.idempotency_key, row.id);
      }
    }

    const chunkResults = [];

    await Promise.allSettled(
      validItems.map(async ({ item, phone, templateParams, idempotencyKey }) => {
        const recipientId = recordIdByKey.get(idempotencyKey);
        if (!recipientId) {
          failedCount++;
          dispatchResults.push({ref:item.ref,phone,success:false,error:"Recipient already claimed or unavailable"});
          return;
        }
        recordIdByKey.delete(idempotencyKey);
        let accepted = false;
        try {
          const res = await dispatchWithRetry(
            {
              ...providerConfig,
              recipientPhone: phone,
              templateName: name,
              templateId,
              languageCode,
              parameters: templateParams,
            },
            3,
            { deadlineMs: effectiveDeadline }
          );

          if (!res.messageId) throw new Error("Provider acknowledgement missing");
          accepted = true;
          successCount++;
          const outcome = {
            recipientId, originalId: source?.originalId, ref: item.ref ?? item.student_id ?? null,
            phone,
            success: true,
            messageId: res.messageId,
          };
          dispatchResults.push(outcome);
          chunkResults.push(outcome);

          if (lease) {
            const {data,error} = await admin.rpc("finalize_dispatch",{
              target:recipientId,worker:lease.lease_owner,outcome:"sent",provider_id:res.messageId,detail:null,
            });
            if (error || !data) console.error("Provider accepted message pending reconciliation",recipientId);
          } else if (recipientId) {
            const {error:saveError} = await admin
              .from("message_recipients")
              .update({
                status: "sent",
                provider_message_id: res.messageId,
                sent_at: new Date().toISOString(),
              })
              .eq("id", recipientId);
            if (saveError) console.error("Provider acceptance needs review",recipientId);
          }
        } catch (err) {
          if (accepted) return; // never refund or retry after provider acceptance
          if (uncertainDelivery(err)) heldCount++;
          failedCount++;
          if (!firstErrorMessage) {
            firstErrorMessage = err.message;
            firstErrorCode = err.metaCode || err.status;
          }
          if (FATAL_META_CODES.has(Number(err.metaCode)) && !fatalAbortError) {
            fatalAbortError = err.message;
          }
          const outcome = {
            recipientId, originalId: source?.originalId, ref: item.ref ?? item.student_id ?? null,
            phone,
            success: false,
            error: err.message,
          };
          dispatchResults.push(outcome);
          chunkResults.push(outcome);

          if (lease) {
            const {data,error} = await admin.rpc("finalize_dispatch",{
              target:recipientId,worker:lease.lease_owner,outcome:uncertainDelivery(err)?"held":"failed",provider_id:null,detail:err.message,
            });
            if (error || !data) console.error("Provider error pending reconciliation",recipientId);
          } else if (recipientId) {
            await admin
              .from("message_recipients")
              .update({ status: uncertainDelivery(err) ? "held" : "failed", error_message: err.message })
              .eq("id", recipientId);
          }
        }
      })
    );

    // Stamp accepted rows immediately after each chunk so a crash mid-batch
    // never causes duplicate sends for already-delivered families.
    if (typeof onChunkComplete === "function" && chunkResults.length > 0) {
      await onChunkComplete(chunkResults);
    }

    if (c + WHATSAPP_BATCH_SIZE < list.length && Date.now() + WHATSAPP_CHUNK_DELAY_MS < effectiveDeadline) {
      await sleep(WHATSAPP_CHUNK_DELAY_MS);
    }
  }

  // 8. Record a provider alert when anything failed.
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

  // 9. Give back reserved credits for sends the provider never accepted.
  let finalUsedThisMonth = reservation.usedAfter;
  const refundable = failedCount - heldCount;
  if (!lease && refundable > 0) {
    const released = await releaseMessageQuota(admin, institute.id, refundable * creditCost);
    finalUsedThisMonth =
      released !== null && released !== undefined
        ? released
        : Math.max(0, reservation.usedAfter - refundable * creditCost);
  }

  // 10. Job totals and estimated provider cost.
  const totalSuccess = (job.success_count || 0) + successCount;
  const totalFailed = (job.failed_count || 0) + failedCount;
  const nextStatus = isFinalChunk
    ? totalSuccess === 0 && totalFailed > 0
      ? "failed"
      : "completed"
    : "processing";

  if (!lease) await admin
    .from("message_jobs")
    .update({
      status: nextStatus,
      success_count: totalSuccess,
      failed_count: totalFailed,
      estimated_cost_paise: estimateMessageCostPaise(templateKey, totalSuccess),
      updated_at: new Date().toISOString(),
    })
    .eq("id", job.id);

  // 11. 80% / 100% low-quota alerts.
  if (successCount > 0) {
    await evaluateAndTriggerQuotaAlerts(admin, institute.id, {
      instituteName: institute.name,
      used: finalUsedThisMonth,
      limit: reservation.limit,
      lowAlertSentAt: institute.low_quota_alert_sent_at,
      exhaustedAlertSentAt: institute.exhausted_quota_alert_sent_at,
    });
  }

  return {
    ok: true,
    jobId: job.id,
    provider: providerConfig.provider,
    total: rawList.length,
    successCount,
    failedCount, heldCount,
    skippedOptOutCount: optOutSkipped.length,
    usedThisMonth: finalUsedThisMonth,
    effectiveLimit: reservation.limit,
    quotaRemaining: Math.max(0, reservation.limit - finalUsedThisMonth),
    results: dispatchResults,
  };
}
