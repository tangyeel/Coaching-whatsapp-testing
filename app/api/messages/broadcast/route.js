import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  dispatchWithRetry,
  formatTemplateParameters,
  resolveProviderConfig,
  estimateMessageCostPaise,
  WHATSAPP_BATCH_SIZE,
  WHATSAPP_CHUNK_DELAY_MS,
  sleep,
} from "@/lib/whatsapp";
import { logAudit } from "@/lib/audit";
import { checkRateLimit, tooManyRequests } from "@/lib/rateLimit.mjs";
import { CREDIT_COST, reserveMessageQuota, releaseMessageQuota } from "@/lib/quota.mjs";
import { recordProviderAlert, evaluateAndTriggerQuotaAlerts } from "@/lib/alerts.mjs";
import { guardRoute, reportFailure } from "@/lib/monitor.mjs";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SERVER_TIME_BUDGET_MS = 45000;
const ANNOUNCEMENTS_ENABLED = process.env.ENABLE_ANNOUNCEMENTS === "true";

async function handlePOST(request) {
  const startedAt = Date.now();
  try {
    const authContext = await getAuthContext(request);
    if (!authContext.user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    if (!authContext.isInstituteAdmin && !authContext.isGlobalAdmin) {
      return NextResponse.json({ success: false, error: "Forbidden: Admin privileges required" }, { status: 403 });
    }

    // Announcements are paused for now. Only premade utility templates send.
    if (!ANNOUNCEMENTS_ENABLED) {
      return NextResponse.json(
        {
          success: false,
          code: "ANNOUNCEMENTS_DISABLED",
          error: "Announcements are paused. Only premade utility templates can be sent right now.",
        },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const {
      batch_id,
      subject,
      message,
      recipients: explicitRecipients,
      recipient_phones,
      broadcast_id: requestedBroadcastId,
      total_recipients: requestedTotal,
      is_final_chunk: isFinalChunkBody,
      is_continuation,
    } = body;

    const isContinuation = Boolean(requestedBroadcastId || is_continuation);
    const isFinalChunk = isFinalChunkBody !== false;

    const broadcastLimit = checkRateLimit(
      `messages:broadcast:${isContinuation ? "chunk:" : ""}${authContext.user?.id || authContext.profile?.id}`,
      isContinuation ? 600 : 60,
      60 * 60 * 1000
    );
    if (!broadcastLimit.allowed) {
      return tooManyRequests(
        broadcastLimit.resetInMs,
        "Too many announcements in the last hour. Please wait before sending another."
      );
    }

    if (!message?.trim()) {
      return NextResponse.json({ success: false, error: "Announcement message cannot be empty" }, { status: 400 });
    }

    const admin = createAdminClient();
    const instituteId = authContext.profile?.institute_id;

    // Fetch institute credentials
    const { data: inst, error: instErr } = await admin
      .from("institutes")
      .select("*")
      .eq("id", instituteId)
      .single();

    if (instErr || !inst) {
      return NextResponse.json({ success: false, error: "Institute record not found" }, { status: 404 });
    }

    const providerConfig = resolveProviderConfig(inst);
    if (!providerConfig.configured) {
      return NextResponse.json({
        success: false,
        error: "WhatsApp service is not configured. Please contact your account manager.",
      }, { status: 400 });
    }

    let validRecipients;

    if (Array.isArray(explicitRecipients) && explicitRecipients.length > 0) {
      validRecipients = explicitRecipients
        .map((r) => ({
          id: r.student_id || r.id || null,
          full_name: r.full_name || "",
          phone: String(r.phone || r.guardian_phone || r.student_phone || "").replace(/\D/g, ""),
        }))
        .filter((r) => r.phone.length >= 10);
    } else if (Array.isArray(recipient_phones) && recipient_phones.length > 0) {
      validRecipients = recipient_phones
        .map((p) => ({ phone: String(p).replace(/\D/g, ""), full_name: "" }))
        .filter((r) => r.phone.length >= 10);
    } else {
      // A batch announcement goes to every child on that roster, including the
      // ones who also attend another subject batch.
      const studentSelect =
        "id, full_name, guardian_phone, student_phone, batch_id, batches(name)";
      let studentQuery = admin
        .from("students")
        .select(batch_id ? `${studentSelect}, student_batches!inner(batch_id)` : studentSelect)
        .eq("institute_id", instituteId)
        .is("deleted_at", null)
        .eq("is_active", true);

      if (batch_id) {
        studentQuery = studentQuery.eq("student_batches.batch_id", batch_id);
      }

      const { data: students, error: studErr } = await studentQuery;
      if (studErr) {
        return NextResponse.json({ success: false, error: studErr.message }, { status: 500 });
      }

      const raw = (students || []).filter(
        (s) => (s.guardian_phone || s.student_phone)?.replace(/\D/g, "").length >= 10
      );

      if (raw.length === 0) {
        return NextResponse.json({
          success: false,
          error: "No active students with valid phone numbers found for the selected batch.",
        }, { status: 400 });
      }

      validRecipients = raw.map((s) => ({
        ...s,
        phone: (s.guardian_phone || s.student_phone).replace(/\D/g, ""),
      }));
    }

    if (validRecipients.length === 0) {
      return NextResponse.json({
        success: false,
        error: "No valid recipients in this chunk.",
      }, { status: 400 });
    }

    let broadcastRecord = null;
    if (requestedBroadcastId) {
      const { data: existingBr } = await admin
        .from("broadcasts")
        .select("*")
        .eq("id", requestedBroadcastId)
        .eq("institute_id", instituteId)
        .single();
      broadcastRecord = existingBr || null;
    }

    const fullBatchRequired = isContinuation
      ? validRecipients.length
      : Math.max(validRecipients.length, Number(requestedTotal) || 0);

    const creditCost = CREDIT_COST.announcement;
    const reservation = await reserveMessageQuota(admin, instituteId, validRecipients.length, {
      totalRequired: fullBatchRequired,
      creditCost,
    });

    if (!reservation.allowed) {
      return NextResponse.json(
        {
          success: false,
          code: reservation.code,
          error: reservation.error,
          limit: reservation.limit,
          used: reservation.used,
          remaining: reservation.remaining,
          required: fullBatchRequired,
        },
        { status: reservation.status || 403 }
      );
    }

    if (!requestedBroadcastId && !is_continuation) {
      const { data: br } = await admin
        .from("broadcasts")
        .insert({
          institute_id: instituteId,
          created_by: authContext.profile.id,
          batch_id: batch_id || null,
          subject: (subject || "General Announcement").trim(),
          body: message.trim(),
          status: "sending",
        })
        .select()
        .single();
      broadcastRecord = br || null;
    }

    let sentCount = 0;
    let failedCount = 0;
    const errors = [];

    for (let c = 0; c < validRecipients.length; c += WHATSAPP_BATCH_SIZE) {
      if (c > 0 && Date.now() - startedAt > SERVER_TIME_BUDGET_MS) {
        const skipped = validRecipients.slice(c);
        failedCount += skipped.length;
        for (const r of skipped) {
          errors.push({ phone: r.phone, error: "Skipped to stay within timeout window" });
        }
        break;
      }

      const subBatch = validRecipients.slice(c, c + WHATSAPP_BATCH_SIZE);

      await Promise.allSettled(
        subBatch.map(async (recipient) => {
          const targetPhone = recipient.phone;
          try {
            const params = formatTemplateParameters(
              "test_message",
              {
                institute_name: inst.name || "Coaching Institute",
                message_body: message.trim(),
                student_name: recipient.full_name || "",
              },
              inst.name
            );

            await dispatchWithRetry({
              ...providerConfig,
              recipientPhone: targetPhone,
              templateName: "test_message",
              parameters: params,
            });

            sentCount++;
          } catch (sendErr) {
            failedCount++;
            errors.push({ phone: targetPhone, error: sendErr.message });
          }
        })
      );

      if (c + WHATSAPP_BATCH_SIZE < validRecipients.length) {
        await sleep(WHATSAPP_CHUNK_DELAY_MS);
      }
    }

    if (failedCount > 0 && errors[0]) {
      await recordProviderAlert(admin, {
        instituteId,
        provider: providerConfig.provider,
        alertType: "api_error",
        severity: sentCount === 0 ? "critical" : "warning",
        templateName: "test_message",
        message: `${inst.name}: Broadcast failed for ${failedCount} recipients - ${errors[0].error}`,
        metadata: { broadcast_id: broadcastRecord?.id || requestedBroadcastId, sentCount, failedCount },
      });
    }

    let finalUsedThisMonth = reservation.usedAfter;
    if (failedCount > 0) {
      const released = await releaseMessageQuota(admin, instituteId, failedCount * creditCost);
      if (released !== null && released !== undefined) {
        finalUsedThisMonth = released;
      } else {
        finalUsedThisMonth = Math.max(0, reservation.usedAfter - failedCount * creditCost);
      }
    }

    if (broadcastRecord?.id) {
      const accSent = (broadcastRecord.sent_count || 0) + sentCount;
      const accFailed = (broadcastRecord.failed_count || 0) + failedCount;
      const status = isFinalChunk
        ? (accSent === 0 && accFailed > 0 ? "failed" : "completed")
        : "sending";

      await admin
        .from("broadcasts")
        .update({
          sent_count: accSent,
          failed_count: accFailed,
          estimated_cost_paise: estimateMessageCostPaise("broadcast", accSent),
          status,
        })
        .eq("id", broadcastRecord.id);
    }

    if (sentCount > 0) {
      await evaluateAndTriggerQuotaAlerts(admin, instituteId, {
        usedAfter: finalUsedThisMonth,
        limit: reservation.limit,
      });
    }

    if (isFinalChunk) {
      const finalSent = (broadcastRecord?.sent_count || 0) + sentCount;
      const finalFailed = (broadcastRecord?.failed_count || 0) + failedCount;
      await logAudit({
        institute_id: instituteId,
        actor_id: authContext.profile.id,
        actor_email: authContext.user.email,
        action: "broadcast.dispatched",
        entity_type: "broadcast",
        entity_id: broadcastRecord?.id || null,
        entity_name: subject || "Announcement",
        metadata: {
          sentCount: finalSent,
          failedCount: finalFailed,
          total: Number(requestedTotal) || validRecipients.length,
          batch_id,
        },
      });
    }

    return NextResponse.json({
      success: true,
      broadcast_id: broadcastRecord?.id || requestedBroadcastId || null,
      sentCount,
      failedCount,
      totalRecipients: validRecipients.length,
      usedThisMonth: finalUsedThisMonth,
      effectiveLimit: reservation.limit,
      quotaRemaining: Math.max(0, reservation.limit - finalUsedThisMonth),
      errors: errors.slice(0, 5),
    });
  } catch (err) {
    await reportFailure("Messages broadcast failed", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export const POST = guardRoute("Messages broadcast (POST) failed", handlePOST);
