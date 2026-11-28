import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  dispatchWithRetry,
  formatTemplateParameters,
  WHATSAPP_BATCH_SIZE,
  WHATSAPP_CHUNK_DELAY_MS,
  sleep,
} from "@/lib/whatsapp";
import { logAudit } from "@/lib/audit";
import { checkRateLimit, tooManyRequests } from "@/lib/rateLimit.mjs";

export const dynamic = "force-dynamic";

const SERVER_TIME_BUDGET_MS = 7800;

export async function POST(request) {
  const startedAt = Date.now();
  try {
    const authContext = await getAuthContext(request);
    if (!authContext.user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    if (!authContext.isInstituteAdmin && !authContext.isGlobalAdmin) {
      return NextResponse.json({ success: false, error: "Forbidden: Admin privileges required" }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    // Client-side chunked flow sends:
    //   recipients: [{ student_id, full_name, phone }] (or legacy recipient_phones)
    //   broadcast_id: UUID returned from chunk 1 so all chunks update 1 broadcast row
    //   total_recipients: full count across all chunks (checked upfront on chunk 1)
    //   is_final_chunk: false until the last chunk completes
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

    // Rate-limit announcements per broadcaster: 60 broadcast starts/hour,
    // with higher ceiling for continuation chunks of an active broadcast.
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

    // Fetch institute credentials & quota
    const { data: inst, error: instErr } = await admin
      .from("institutes")
      .select("*, plan_defaults(msg_limit)")
      .eq("id", instituteId)
      .single();

    if (instErr || !inst) {
      return NextResponse.json({ success: false, error: "Institute record not found" }, { status: 404 });
    }

    if (!inst.whatsapp_token || !inst.phone_number_id) {
      return NextResponse.json({
        success: false,
        error: "WhatsApp API is not configured. Please contact platform admin.",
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
      // Legacy fallback: server fetches students itself when caller omits recipients
      let studentQuery = admin
        .from("students")
        .select("id, full_name, guardian_phone, student_phone, batch_id, batches(name)")
        .eq("institute_id", instituteId)
        .is("deleted_at", null)
        .eq("is_active", true);

      if (batch_id) {
        studentQuery = studentQuery.eq("batch_id", batch_id);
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

    // Check quota limits (on chunk 1, check the full broadcast size upfront)
    const limit = inst.msg_limit_override !== null && inst.msg_limit_override !== undefined
      ? inst.msg_limit_override
      : (inst.plan_defaults?.msg_limit || 500);

    const used = inst.messages_sent_this_month || 0;
    const requiredQuota = isContinuation
      ? validRecipients.length
      : Math.max(validRecipients.length, Number(requestedTotal) || 0);

    if (limit > 0 && used + requiredQuota > limit) {
      return NextResponse.json({
        success: false,
        error: `Insufficient quota. This broadcast requires ${requiredQuota} messages, but you only have ${Math.max(0, limit - used)} remaining this month.`,
        limit,
        used,
        required: requiredQuota,
      }, { status: 403 });
    }

    // Create or load parent broadcast row so chunked calls aggregate into 1 record
    let broadcastRecord = null;
    if (requestedBroadcastId) {
      const { data: existingBr } = await admin
        .from("broadcasts")
        .select("*")
        .eq("id", requestedBroadcastId)
        .eq("institute_id", instituteId)
        .single();
      broadcastRecord = existingBr || null;
    } else if (!is_continuation) {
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

    // Concurrent batches of WHATSAPP_BATCH_SIZE (10) keep 40-recipient chunks ~2.5s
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
              phoneNumberId: inst.phone_number_id,
              accessToken: inst.whatsapp_token,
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

    // Update broadcast record totals across chunks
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
          status,
        })
        .eq("id", broadcastRecord.id);
    }

    // Increment institute quota accurately (fresh `used` was read for this sequential chunk)
    if (sentCount > 0) {
      await admin
        .from("institutes")
        .update({
          messages_sent_this_month: used + sentCount,
        })
        .eq("id", instituteId);
    }

    // Record audit event once final chunk completes (or per single-shot request)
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
      usedThisMonth: used + sentCount,
      errors: errors.slice(0, 5),
    });
  } catch (err) {
    console.error("[Broadcast API] Error:", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
