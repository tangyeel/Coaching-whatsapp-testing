import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {parentMenu} from "@/lib/parentMenu.mjs";
import {deliveryEnabled} from "@/lib/features.mjs";
import { parseIntent } from "@/lib/replyHandler.mjs";
import { isVerifiedAdminNumber, respondToAdminMessage } from "@/lib/adminWhatsAppBot.mjs";
import {
  getSharedSenderConfig,
  resolveProviderConfig,
  sendWhatsAppTextReply,
} from "@/lib/whatsapp";
import { findInstituteForSharedInbound } from "@/lib/inboundRouting.mjs";
import { last10Digits } from "@/lib/senderMode.mjs";
import { safeCompare, verifyWebhookSignature } from "@/lib/whatsappSignature.mjs";
import { guardRoute, reportFailure } from "@/lib/monitor.mjs";
import { sendTelegramAlert } from "@/lib/telegram.mjs";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Fallback used only when the dedupe table cannot be reached.
const seenMessageIds = new Map();
const SEEN_TTL_MS = 10 * 60 * 1000;

const STATUS_RANK = {
  queued: 0,
  sent: 1,
  delivered: 2,
  read: 3,
};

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
 * Claims a message/event id in the database so every serverless instance sees
 * the same answer. Returns true when already handled.
 */
async function rememberMessage(admin, id) {
  if (!id) return false;
  const key = String(id).slice(0, 180);
  try {
    const { error } = await admin
      .from("whatsapp_webhook_events")
      .insert({ message_id: key });
    if (!error) return false;
    if (error.code === "23505") return true;
  } catch {
    // Fall through to in-memory guard when table is unavailable.
  }
  return rememberMessageInMemory(key);
}

async function sendTextSafe({ providerConfig, recipientPhone, text, context = "Inbound WhatsApp reply" }) {
  if (!deliveryEnabled() || !providerConfig?.configured || !recipientPhone || !text) return false;
  try {
    const res = await sendWhatsAppTextReply({ providerConfig, recipientPhone, text });
    if (res && !res.ok) {
      const errBody = await res.text().catch(() => "");
      console.warn(`[WhatsApp webhook] ${context} HTTP ${res.status}: ${errBody.slice(0, 200)}`);
      return false;
    }
    return true;
  } catch (err) {
    await reportFailure(`${context} failed`, err, { severity: "warning" });
    return false;
  }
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
  await sendTextSafe({
    providerConfig,
    recipientPhone,
    text,
    context: "Admin WhatsApp reply",
  });
}

function checkGupshupToken(request) {
  const secret = process.env.GUPSHUP_WEBHOOK_SECRET;
  if (!secret) {
    return { ok: false, status: 503, error: "Gupshup webhook secret is not configured" };
  }
  const { searchParams } = new URL(request.url);
  const token = request.headers.get("x-gupshup-token") || searchParams.get("token") || "";
  if (!safeCompare(token, secret)) {
    return { ok: false, status: 403, error: "Invalid webhook token" };
  }
  return { ok: true };
}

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

/**
 * Persist STOP opt-out or START re-opt-in in whatsapp_opt_outs.
 */
async function applyConsent(admin,eventId,scopeKey,instituteId,senderPhone,intent){
  const tail=last10Digits(senderPhone);
  if(!eventId || tail.length!==10) return "ignored";
  const {data,error}=await admin.rpc("apply_consent_event",{
    event_key:"consent:"+eventId,scope:scopeKey,org:instituteId,tail,blocked:intent==="optout",
  });
  if(error) throw new Error("Consent storage unavailable");
  return data?"changed":"duplicate";
}

async function handleInboundText(admin, institute, senderPhone, textContent) {
  if (!institute || institute.is_active === false || institute.billing_status === "stopped") return;

  const tail = last10Digits(senderPhone);
  if (!tail || tail.length < 10) return;

  const providerConfig = resolveProviderConfig(institute);

  // Always require an authenticated child selection for private information.
  if(!deliveryEnabled() || institute.dispatch_paused) return;
  const replyText=parentMenu(textContent,process.env.NEXT_PUBLIC_APP_URL||process.env.NEXT_PUBLIC_SITE_URL);
  await sendTextSafe({
    providerConfig,
    recipientPhone: senderPhone,
    text: replyText,
    context: "Inbound WhatsApp reply",
  });
}

async function updateDeliveryStatus(admin, institute, { messageId, status, errorMessage, recipientPhone, provider = "meta" }) {
  if (!messageId || !status) return;

  const dedupeKey = `status:${messageId}:${status}`;
  if (await rememberMessage(admin, dedupeKey)) return;

  const { data: existing } = await admin
    .from("message_recipients")
    .select("id, job_id, status")
    .eq("provider_message_id", messageId)
    .maybeSingle();

  if (!existing) return;

  // Enforce monotonic status progression: queued -> sent -> delivered -> read.
  // Never regress delivered/read back to sent, and never overwrite delivered/read with stale events.
  let nextStatus = null;
  if (status === "failed") {
    if (existing.status !== "delivered" && existing.status !== "read" && existing.status !== "failed") {
      nextStatus = "failed";
    }
  } else if (status in STATUS_RANK) {
    const currentRank = existing.status in STATUS_RANK ? STATUS_RANK[existing.status] : -1;
    if (STATUS_RANK[status] > currentRank) {
      nextStatus = status;
    }
  }

  if (nextStatus) {
    await admin
      .from("message_recipients")
      .update({
        status: nextStatus,
        ...(errorMessage ? { error_message: errorMessage } : {}),
      })
      .eq("id", existing.id);
  }

  if (nextStatus === "failed") {
    let resolvedInstituteId = institute?.id || null;
    let resolvedInstituteName = institute?.name || "Institute";

    if (existing.job_id) {
      const { data: job } = await admin
        .from("message_jobs")
        .select("id, institute_id, failed_count, institutes(name)")
        .eq("id", existing.job_id)
        .maybeSingle();

      if (job) {
        resolvedInstituteId = resolvedInstituteId || job.institute_id;
        resolvedInstituteName = job.institutes?.name || resolvedInstituteName;
        await admin
          .from("message_jobs")
          .update({
            failed_count: Number(job.failed_count || 0) + 1,
            updated_at: new Date().toISOString(),
          })
          .eq("id", job.id);
      }
    }

    // Log directly to provider_alerts without triggering a synchronous Telegram push
    // per individual failed handset (prevents webhook timeouts & retry storms).
    await admin.from("provider_alerts").insert({
      institute_id: resolvedInstituteId,
      provider: institute?.whatsapp_provider || provider,
      alert_type: "delivery_failed",
      severity: "warning",
      recipient_phone: recipientPhone || null,
      message: `${resolvedInstituteName}: Delivery failed (${recipientPhone || "unknown"}) - ${errorMessage || "Provider rejected message"}`,
      metadata: { messageId, jobId: existing.job_id },
    });
  }
}

async function resolveSharedInstitute(admin, senderPhone) {
  const instituteId = await findInstituteForSharedInbound(admin, senderPhone);
  if (!instituteId) return null;

  const { data } = await admin.from("institutes").select("*").eq("id", instituteId).maybeSingle();
  return data || null;
}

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

async function handlePOST(request) {
  try {
    const rawBody = await request.text();
    const metaSignature = request.headers.get("x-hub-signature-256");
    const { searchParams } = new URL(request.url);
    const hasGupshupAuth = Boolean(
      request.headers.get("x-gupshup-token") || searchParams.get("token")
    );

    // 1. Verify webhook authenticity BEFORE parsing JSON so unauthenticated junk
    // payloads never trigger JSON.parse exceptions or critical Telegram alerts.
    let providerBranch = null;
    if (metaSignature) {
      const appSecret = process.env.META_APP_SECRET;
      if (!appSecret) {
        return new Response("Meta webhook secret is not configured", { status: 503 });
      }
      if (!verifyWebhookSignature(appSecret, rawBody, metaSignature)) {
        return new Response("Invalid signature", { status: 403 });
      }
      providerBranch = "meta";
    } else if (hasGupshupAuth) {
      const tokenCheck = checkGupshupToken(request);
      if (!tokenCheck.ok) {
        return new Response(tokenCheck.error, { status: tokenCheck.status });
      }
      providerBranch = "gupshup";
    } else {
      return new Response("Missing webhook signature or token", { status: 403 });
    }

    let body;
    try {
      body = JSON.parse(rawBody || "{}");
    } catch {
      return new Response("Invalid JSON payload", { status: 400 });
    }

    const admin = createAdminClient();
    const sharedConfig = getSharedSenderConfig();
    const sharedPhoneNumberId = sharedConfig.phoneNumberId;

    // ------------------------------------------------------------------
    // BRANCH 1: GUPSHUP WEBHOOK PAYLOAD (custom tenant numbers only)
    // ------------------------------------------------------------------
    if (providerBranch === "gupshup") {
      if (body.app && (body.type === "message" || body.type === "message-event")) {
        const { data: inst } = await admin
          .from("institutes")
          .select("*")
          .eq("gupshup_app_name", body.app)
          .maybeSingle();

        if (body.type === "message") {
          const msgId = body.payload?.id;
          const senderPhone = body.payload?.sender?.phone || body.payload?.source;
          const textContent = body.payload?.payload?.text || body.payload?.text || "";
          if(inst && senderPhone && textContent){
            const intent=parseIntent(textContent);
            const fresh=["optout","optin"].includes(intent)
              ? await applyConsent(admin,msgId,String(inst.id),inst.id,senderPhone,intent)==="changed"
              : !(await rememberMessage(admin,msgId));
            if(fresh) await handleInboundText(admin,inst,senderPhone,textContent);
          }
        } else if (body.type === "message-event") {
          const ev = body.payload || {};
          const evType = ev.type;
          const msgId = ev.gsId || ev.id;
          const errText = ev.payload?.reason || ev.payload?.errorMessage || null;
          await updateDeliveryStatus(admin, inst, {
            messageId: msgId,
            status: evType,
            errorMessage: errText,
            recipientPhone: ev.destination,
            provider: "gupshup",
          });
        }
      }
      return new Response("EVENT_RECEIVED", { status: 200 });
    }

    // ------------------------------------------------------------------
    // BRANCH 2: META CLOUD API WEBHOOK PAYLOAD (HMAC-SHA256 verified)
    // ------------------------------------------------------------------
    if (body.object === "whatsapp_business_account") {
      const entries = body.entry || [];

      for (const entry of entries) {
        const changes = entry.changes || [];
        for (const change of changes) {
          const field = change.field;
          const value = change.value;
          if (!value) continue;

          // Critical Meta account/quality/template health events -> immediate Telegram alert.
          if (
            field === "phone_number_quality_update" ||
            field === "message_template_status_update" ||
            field === "account_alerts" ||
            field === "account_update"
          ) {
            await sendTelegramAlert({
              title: `Meta WABA Event: ${field}`,
              severity: "critical",
              lines: [
                value.event ? `Event: ${value.event}` : "",
                value.current_limit ? `Tier: ${value.current_limit}` : "",
                value.message_template_name ? `Template: ${value.message_template_name}` : "",
                value.reason ? `Reason: ${value.reason}` : "",
                value.display_phone_number ? `Number: ${value.display_phone_number}` : "",
              ].filter(Boolean),
              code: JSON.stringify(value).slice(0, 600),
            });
            continue;
          }

          if (field && field !== "messages") continue;

          const phoneNumberId = value.metadata?.phone_number_id;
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

          // Process status callbacks concurrently with bounded error isolation.
          await Promise.allSettled(
            (value.statuses || []).map((st) =>
              updateDeliveryStatus(admin, institute, {
                messageId: st.id,
                status: st.status,
                errorMessage: st.errors?.[0]?.title || st.errors?.[0]?.message || null,
                recipientPhone: st.recipient_id,
                provider: "meta",
              })
            )
          );

          // Process inbound messages, including button and list taps.
          for (const msg of value.messages || []) {
            const inbound = readInboundMessage(msg);
            if (!inbound) continue;
            const intent=parseIntent(inbound.text);
            if(["optout","optin"].includes(intent)){
              if(!onSharedNumber && !institute) continue;
              const state=await applyConsent(admin,msg.id,onSharedNumber?"shared":String(institute.id),
                onSharedNumber?null:institute.id,msg.from,intent);
              if(state==="changed") await sendTextSafe({providerConfig:onSharedNumber?sharedConfig:resolveProviderConfig(institute),
                recipientPhone:msg.from,text:parentMenu(inbound.text)});
              continue;
            }
            if (await rememberMessage(admin, msg.id)) continue;

            // Admin WhatsApp bot only runs on the HMAC-verified shared Meta number
            // and requires an Indian E.164 prefix (91 + 10 digits) to avoid cross-country collisions.
            const rawDigits = String(msg.from || "").replace(/\D/g, "");
            if (
              onSharedNumber &&
              rawDigits.startsWith("91") &&
              rawDigits.length === 12 &&
              (await isVerifiedAdminNumber(admin, msg.from))
            ) {
              const replyText = await respondToAdminMessage(admin, inbound.text);
              await sendAdminReply(msg.from, replyText);
              continue;
            }

            const targetInstitute = onSharedNumber
              ? await resolveSharedInstitute(admin, msg.from)
              : institute;

            if (targetInstitute) {
              await handleInboundText(admin,targetInstitute,msg.from,inbound.text);
            } else if (onSharedNumber) {
              await sendTextSafe({providerConfig:sharedConfig,recipientPhone:msg.from,text:"Sign in to your parent portal or contact your institute."});
            }
          }
        }
      }
    }

    return new Response("EVENT_RECEIVED", { status: 200 });
  } catch (err) {
    await reportFailure("WhatsApp webhook failed", err, { severity: "critical" });
    if(err.message==="Consent storage unavailable") return new Response("Retry later",{status:503});
    // Return 200 after alerting so Meta does not retry-storm a deterministic error.
    return new Response("EVENT_RECEIVED", { status: 200 });
  }
}

export const GET = guardRoute("WhatsApp webhook (GET) failed", handleGET);
export const POST = guardRoute("WhatsApp webhook (POST) failed", handlePOST);
