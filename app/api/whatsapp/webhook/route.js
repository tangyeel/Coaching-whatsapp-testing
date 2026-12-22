import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseIntent, buildInboundReply } from "@/lib/replyHandler.mjs";
import { isVerifiedAdminNumber, respondToAdminMessage } from "@/lib/adminWhatsAppBot.mjs";
import {
  getSharedSenderConfig,
  resolveProviderConfig,
  sendWhatsAppDocumentReply,
  sendWhatsAppTextReply,
} from "@/lib/whatsapp";
import {
  buildReportCardUrl,
  resolvePublicBaseUrl,
  resolveReportSecret,
} from "@/lib/reportCardLink.mjs";
import { findInstituteForSharedInbound } from "@/lib/inboundRouting.mjs";
import { safeCompare, verifyWebhookSignature } from "@/lib/whatsappSignature.mjs";
import { recordProviderAlert } from "@/lib/alerts.mjs";
import { guardRoute, reportFailure } from "@/lib/monitor.mjs";

export const dynamic = "force-dynamic";

// Fallback used only when the dedupe table cannot be reached.
const seenMessageIds = new Map();
const SEEN_TTL_MS = 10 * 60 * 1000;

function rememberMessageInMemory(id) {
  const now = Date.now();
  for (const [key, at] of seenMessageIds) {
    if (now - at > SEEN_TTL_MS) seenMessageIds.delete(key);
  }
  if (seenMessageIds.has(id)) return true;
  seenMessageIds.set(id, now);
  return false;
}

/**
 * Claims a message id in the database so every serverless instance sees the
 * same answer. The primary key on message_id makes the insert atomic. Returns
 * true when the id was already handled.
 */
async function rememberMessage(admin, id) {
  if (!id) return false;
  const key = String(id);
  try {
    const { error } = await admin
      .from("whatsapp_webhook_events")
      .insert({ message_id: key });
    if (!error) return false;
    if (error.code === "23505") return true;
  } catch {
    // Fall through to the in-memory guard when the table is unavailable.
  }
  return rememberMessageInMemory(key);
}

async function sendAdminReply(recipientPhone, text) {
  const shared = getSharedSenderConfig();
  const providerConfig = {
    ...shared,
    provider: "meta",
    senderMode: "shared",
    senderLabel: shared.label,
  };
  if (!providerConfig.configured) {
    await reportFailure(
      "Admin WhatsApp reply skipped",
      new Error("Shared sender is not configured"),
      { severity: "warning" }
    );
    return;
  }
  try {
    await sendWhatsAppTextReply({ providerConfig, recipientPhone, text });
  } catch (err) {
    await reportFailure("Admin WhatsApp reply failed", err, { severity: "warning" });
  }
}

/**
 * Gupshup does not sign webhooks, so the callback URL carries a shared secret
 * (`?token=...`) that must match GUPSHUP_WEBHOOK_SECRET. Fails closed when unset.
 */
function checkGupshupToken(request) {
  const secret = process.env.GUPSHUP_WEBHOOK_SECRET;
  if (!secret) {
    return { ok: false, status: 503, error: "Gupshup webhook secret is not configured" };
  }
  const { searchParams } = new URL(request.url);
  const token = searchParams.get("token") || request.headers.get("x-gupshup-token") || "";
  if (!safeCompare(token, secret)) {
    return { ok: false, status: 403, error: "Invalid webhook token" };
  }
  return { ok: true };
}

/**
 * Reads the parent's words out of any inbound message shape.
 *
 * Meta delivers a tapped template button or an interactive list row as
 * `interactive` (or `button`), not as `text`. Those were being skipped, so the
 * reply bot could never answer a button. This returns the same string either
 * way and lets the intent parser do the routing.
 */
function readInboundMessage(msg) {
  if (!msg) return null;

  if (msg.type === "text") {
    const text = String(msg.text?.body || "").trim();
    return text ? { kind: "text", text } : null;
  }

  if (msg.type === "button") {
    const text = String(msg.button?.payload || msg.button?.text || "").trim();
    return text ? { kind: "button", text } : null;
  }

  if (msg.type === "interactive") {
    const reply = msg.interactive?.button_reply || msg.interactive?.list_reply || null;
    const text = String(reply?.id || reply?.title || "").trim();
    const kind = msg.interactive?.list_reply ? "list" : "button";
    return text ? { kind, text } : null;
  }

  return null;
}

async function handleInboundText(admin, institute, senderPhone, textContent, requestUrl = "") {
  if (!institute || institute.is_active === false || institute.billing_status === "stopped") return;

  const cleanedPhone = String(senderPhone || "").replace(/\D/g, "");
  const last10Digits = cleanedPhone.slice(-10);

  const { data: matchedStudents } = await admin
    .from("students")
    .select("id, full_name, guardian_phone, student_phone, batch_id")
    .eq("institute_id", institute.id)
    .or(`guardian_phone.ilike.%${last10Digits}%,student_phone.ilike.%${last10Digits}%`)
    .is("deleted_at", null)
    .limit(1);

  const student = matchedStudents?.[0] || null;
  let invoices = [];
  let attendanceRecords = [];
  let assessmentResults = [];

  if (student) {
    const { data: invs } = await admin
      .from("fee_invoices")
      .select("*")
      .eq("student_id", student.id)
      .order("due_date", { ascending: true });
    invoices = invs || [];

    const { data: atts } = await admin
      .from("attendance_records")
      .select("status, created_at")
      .eq("student_id", student.id)
      .order("created_at", { ascending: false })
      .limit(30);
    attendanceRecords = atts || [];

    const { data: results } = await admin
      .from("assessment_results")
      .select("marks_obtained, grade, assessment:assessments(id, title, subject, max_marks, date)")
      .eq("student_id", student.id);
    assessmentResults = [...(results || [])].sort((a, b) =>
      String(b.assessment?.date || "").localeCompare(String(a.assessment?.date || ""))
    );
  }

  const intent = parseIntent(textContent);
  const providerConfig = resolveProviderConfig(institute);

  // REPORT sends the printable report card as a free-form PDF document reply.
  // If the link cannot be built or WhatsApp rejects the file, the text report
  // below still answers the parent.
  if (intent === "report" && student && assessmentResults.length > 0 && providerConfig.configured) {
    const link = buildReportCardUrl({
      baseUrl: resolvePublicBaseUrl(process.env, requestUrl),
      studentId: student.id,
      instituteId: institute.id,
      secret: resolveReportSecret(process.env),
    });
    if (link) {
      try {
        const filename = `report-card-${String(student.full_name || "student")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "") || "student"}.pdf`;
        const docResponse = await sendWhatsAppDocumentReply({
          providerConfig,
          recipientPhone: senderPhone,
          link,
          filename,
          caption: `Report card for ${student.full_name} from ${institute.name || "your institute"}.`,
        });
        if (docResponse && docResponse.ok) return;
      } catch (docErr) {
        await reportFailure("Report card document reply failed", docErr, { severity: "warning" });
      }
    }
  }

  const replyText = buildInboundReply({
    intent,
    student,
    institute,
    invoices,
    attendanceRecords,
    assessmentResults,
  });

  if (providerConfig.configured) {
    try {
      await sendWhatsAppTextReply({
        providerConfig,
        recipientPhone: senderPhone,
        text: replyText,
      });
    } catch (dispatchErr) {
      await reportFailure("Inbound WhatsApp reply failed", dispatchErr, { severity: "warning" });
    }
  }
}

async function updateDeliveryStatus(admin, institute, { messageId, status, errorMessage, recipientPhone }) {
  if (!messageId) return;

  const normalized =
    status === "delivered" || status === "read"
      ? "sent"
      : status === "failed"
      ? "failed"
      : null;

  if (normalized) {
    await admin
      .from("message_recipients")
      .update({
        status: normalized,
        ...(errorMessage ? { error_message: errorMessage } : {}),
      })
      .eq("provider_message_id", messageId);
  }

  if (status === "failed") {
    await recordProviderAlert(admin, {
      instituteId: institute?.id || null,
      provider: institute?.whatsapp_provider || "gupshup",
      alertType: "delivery_failed",
      severity: "warning",
      recipientPhone,
      message: `${institute?.name || "Institute"}: Delivery failed (${recipientPhone || "unknown"}) - ${errorMessage || "Provider rejected message"}`,
      metadata: { messageId },
    });
  }
}

/**
 * On the shared CoachingPulse number every institute presents the same
 * phone_number_id, so the sender is what identifies the school. Returns null
 * when the parent matches no institute, or more than one.
 */
async function resolveSharedInstitute(admin, senderPhone) {
  const instituteId = await findInstituteForSharedInbound(admin, senderPhone);
  if (!instituteId) return null;

  const { data } = await admin.from("institutes").select("*").eq("id", instituteId).maybeSingle();
  return data || null;
}

/**
 * Verification handshake for Meta Cloud API webhook subscription & Gupshup ping.
 */
async function handleGET(request) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  if (!mode && !token && !challenge) {
    return NextResponse.json({ ok: true, status: "webhook_ready" });
  }

  const expectedToken = process.env.WHATSAPP_VERIFY_TOKEN;
  if (!expectedToken) {
    return new Response("Webhook verification is not configured", { status: 500 });
  }

  if (mode === "subscribe" && safeCompare(token || "", expectedToken)) {
    return new Response(challenge, { status: 200 });
  }

  return new Response("Forbidden: Verification token mismatch", { status: 403 });
}

/**
 * Unified Inbound Webhook for BOTH Gupshup Apps & Meta Cloud API.
 */
async function handlePOST(request) {
  try {
    const rawBody = await request.text();
    const body = JSON.parse(rawBody || "{}");
    const admin = createAdminClient();
    const sharedPhoneNumberId = getSharedSenderConfig().phoneNumberId;

    // ------------------------------------------------------------------
    // BRANCH 1: GUPSHUP WEBHOOK PAYLOAD (v2: { app, type, payload })
    // ------------------------------------------------------------------
    if (body.app && (body.type === "message" || body.type === "message-event")) {
      const tokenCheck = checkGupshupToken(request);
      if (!tokenCheck.ok) {
        return new Response(tokenCheck.error, { status: tokenCheck.status });
      }

      const { data: inst } = await admin
        .from("institutes")
        .select("*")
        .eq("gupshup_app_name", body.app)
        .maybeSingle();

      if (body.type === "message") {
        const msgId = body.payload?.id;
        if (!(await rememberMessage(admin, msgId))) {
          const senderPhone = body.payload?.sender?.phone || body.payload?.source;
          const textContent = body.payload?.payload?.text || body.payload?.text || "";
          if (senderPhone && textContent && (await isVerifiedAdminNumber(admin, senderPhone))) {
            const replyText = await respondToAdminMessage(admin, textContent);
            await sendAdminReply(senderPhone, replyText);
          } else if (inst && senderPhone && textContent) {
            await handleInboundText(admin, inst, senderPhone, textContent, request.url);
          }
        }
      } else if (body.type === "message-event") {
        const ev = body.payload || {};
        const evType = ev.type; // enqueued | sent | delivered | read | failed
        const msgId = ev.gsId || ev.id;
        const errText = ev.payload?.reason || ev.payload?.errorMessage || null;
        await updateDeliveryStatus(admin, inst, {
          messageId: msgId,
          status: evType,
          errorMessage: errText,
          recipientPhone: ev.destination,
        });
      }

      return new Response("EVENT_RECEIVED", { status: 200 });
    }

    // ------------------------------------------------------------------
    // BRANCH 2: META CLOUD API WEBHOOK PAYLOAD
    // ------------------------------------------------------------------
    const appSecret = process.env.META_APP_SECRET;
    if (!appSecret) {
      return new Response("Meta webhook secret is not configured", { status: 503 });
    }
    const signature = request.headers.get("x-hub-signature-256");
    if (!verifyWebhookSignature(appSecret, rawBody, signature)) {
      return new Response("Invalid signature", { status: 403 });
    }

    if (body.object === "whatsapp_business_account") {
      const entries = body.entry || [];

      for (const entry of entries) {
        const changes = entry.changes || [];
        for (const change of changes) {
          const value = change.value;
          if (!value) continue;

          const phoneNumberId = value.metadata?.phone_number_id;
          // The shared number is not tied to one row, so its institute is
          // resolved per sender below instead of by phone_number_id.
          const onSharedNumber = Boolean(
            phoneNumberId && sharedPhoneNumberId && phoneNumberId === sharedPhoneNumberId
          );
          let institute = null;
          if (phoneNumberId && !onSharedNumber) {
            const { data: inst } = await admin
              .from("institutes")
              .select("*")
              .eq("phone_number_id", phoneNumberId)
              .maybeSingle();
            institute = inst;
          }

          // Process status callbacks (sent / delivered / read / failed)
          for (const st of value.statuses || []) {
            await updateDeliveryStatus(admin, institute, {
              messageId: st.id,
              status: st.status,
              errorMessage: st.errors?.[0]?.title || st.errors?.[0]?.message || null,
              recipientPhone: st.recipient_id,
            });
          }

          // Process inbound messages, including button and list taps.
          for (const msg of value.messages || []) {
            const inbound = readInboundMessage(msg);
            if (!inbound) continue; // media, reactions, location: nothing to answer
            if (await rememberMessage(admin, msg.id)) continue;

            if (await isVerifiedAdminNumber(admin, msg.from)) {
              const replyText = await respondToAdminMessage(admin, inbound.text);
              await sendAdminReply(msg.from, replyText);
              continue;
            }

            const targetInstitute = onSharedNumber
              ? await resolveSharedInstitute(admin, msg.from)
              : institute;

            if (targetInstitute) {
              await handleInboundText(admin, targetInstitute, msg.from, inbound.text, request.url);
            } else if (onSharedNumber) {
              console.warn(
                `[WhatsApp webhook] Shared number: no single institute owns ${msg.from}`
              );
            }
          }
        }
      }
    }

    return new Response("EVENT_RECEIVED", { status: 200 });
  } catch (err) {
    await reportFailure("WhatsApp webhook failed", err, { severity: "critical" });
    return new Response("Internal Server Error", { status: 500 });
  }
}

export const GET = guardRoute("WhatsApp webhook (GET) failed", handleGET);

export const POST = guardRoute("WhatsApp webhook (POST) failed", handlePOST);
