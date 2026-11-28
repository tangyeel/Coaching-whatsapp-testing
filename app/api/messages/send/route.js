import crypto from "node:crypto";
import { getAuthContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  formatTemplateParameters,
  dispatchWithRetry,
  WHATSAPP_BATCH_SIZE,
  WHATSAPP_CHUNK_DELAY_MS,
  sleep,
} from "@/lib/whatsapp";
import { normalizePhone } from "@/lib/utils";
import { checkRateLimit, tooManyRequests } from "@/lib/rateLimit.mjs";

export const dynamic = "force-dynamic";

// Safety ceiling so chunked loops never run past Vercel Hobby's 10s hard kill.
const SERVER_TIME_BUDGET_MS = 7800;

export async function POST(request) {
  const startedAt = Date.now();
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

  // Keyed on the signed-in user, never on the IP: a staff room shares one
  // connection, so an IP bucket would throttle every teacher at once. 600
  // sends an hour is far above a real roll-call burst and still stops a loop.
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

  // 1. Fetch fresh institute record with plan quota
  const { data: institute, error: instErr } = await admin
    .from("institutes")
    .select("*, plan_defaults(*)")
    .eq("id", auth.instituteId)
    .single();

  if (instErr || !institute) {
    return Response.json({ error: "Institute record not found" }, { status: 404 });
  }

  // 2. Enforce monthly message quota (check total requested batch upfront on chunk 1)
  const effectiveLimit = institute.msg_limit_override !== null && institute.msg_limit_override !== undefined
    ? institute.msg_limit_override
    : (institute.plan_defaults?.msg_limit || 500);

  const used = institute.messages_sent_this_month || 0;
  const requiredQuota = requestedJobId
    ? recipients.length
    : Math.max(recipients.length, Number(requestedTotal) || 0);

  if (effectiveLimit > 0) {
    const remaining = effectiveLimit - used;
    if (remaining <= 0) {
      return Response.json({
        success: false,
        code: "QUOTA_EXCEEDED",
        error: `Monthly WhatsApp message limit reached (${used}/${effectiveLimit}). Contact your administrator to upgrade your plan.`,
        used,
        limit: effectiveLimit,
      }, { status: 403 });
    }

    if (requiredQuota > remaining) {
      return Response.json({
        success: false,
        code: "QUOTA_PARTIAL",
        error: `You have ${remaining} message${remaining === 1 ? "" : "s"} remaining this month, but attempted to dispatch ${requiredQuota}. Please reduce recipient batch size or upgrade your plan.`,
        remaining,
        attempted: requiredQuota,
        limit: effectiveLimit,
      }, { status: 400 });
    }
  }

  // 3. Resolve WhatsApp credentials
  const whatsappToken = (custom_token || institute.whatsapp_token || "").trim();
  const phoneNumberId = (custom_phone_id || institute.phone_number_id || "").trim();
  const templateName = (custom_template_name || template_key).trim();
  const schoolName = institute.name || "School Portal";

  if (!whatsappToken || !phoneNumberId) {
    return Response.json({
      error: "WhatsApp credentials not configured for this institute. Contact your administrator.",
    }, { status: 400 });
  }

  // 4. Create or resume message_jobs record (keeps chunked batches as 1 Outbox row)
  let job;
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
  } else {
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

    if (jobErr) return Response.json({ error: jobErr.message }, { status: 500 });
    job = createdJob;
  }

  // 5. Chunked dispatch with exponential backoff retry and bulk recipient inserts
  let successCount = 0;
  let failedCount = 0;
  const dispatchResults = [];

  for (let c = 0; c < recipients.length; c += WHATSAPP_BATCH_SIZE) {
    // Guard against hitting Vercel Hobby 10s limit if Meta API is unusually slow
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

    // Single bulk DB insert per batch of 10 instead of 10 sequential round-trips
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
          phoneNumberId,
          accessToken: whatsappToken,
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

  // 6. Accumulate job totals & finalize when final chunk completes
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
      updated_at: new Date().toISOString(),
    })
    .eq("id", job.id);

  // 7. Increment institute monthly usage counter
  if (successCount > 0) {
    await admin
      .from("institutes")
      .update({
        messages_sent_this_month: used + successCount,
      })
      .eq("id", auth.instituteId);
  }

  return Response.json({
    success: true,
    job_id: job.id,
    total: recipients.length,
    successCount,
    failedCount,
    usedThisMonth: used + successCount,
    effectiveLimit,
    results: dispatchResults,
  });
}
