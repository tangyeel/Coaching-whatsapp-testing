import { normalizePhone } from "@/lib/utils";
import { sanitizeWhatsAppParam } from "@/lib/sanitize";
import { buildFeeReceiptParams, formatPaymentModeLabel } from "@/lib/feeReceipt.mjs";
import {
  DEFAULT_SENDER_MODE,
  normalizeSenderMode,
  resolveSenderConfig,
  SHARED_SENDER_FALLBACK_LABEL,
  SENDER_MODES,
} from "@/lib/senderMode.mjs";

export { DEFAULT_SENDER_MODE, normalizeSenderMode, SENDER_MODES, formatPaymentModeLabel };

export const META_API_VERSION = "v21.0";
export const GUPSHUP_TEMPLATE_ENDPOINT = "https://api.gupshup.io/wa/api/v1/template/msg";
export const GUPSHUP_TEXT_ENDPOINT = "https://api.gupshup.io/wa/api/v1/msg";
export const WHATSAPP_BATCH_SIZE = 10;
export const WHATSAPP_CHUNK_DELAY_MS = 500;

// Effective cost per delivered template in paise, for super-admin margin tracking.
// Meta India rates effective 1 October 2026: utility ₹0.115, marketing ₹0.8631.
// Gupshup self-serve adds $0.001 (about ₹0.088) per message, plus 6% on
// marketing sent outside MM Lite. A Meta-direct deployment pays 12 and 87
// instead; see docs/WHATSAPP_SETUP.md before changing these.
export const TEMPLATE_COST_PAISE = {
  marks_update: 20,
  attendance_absent: 20,
  attendance_present: 20,
  attendance_summary: 20,
  fee_reminder: 20,
  fee_paid: 20,
  test_message: 100,
  broadcast: 100,
};

export function estimateMessageCostPaise(templateKey, count = 1) {
  const unitPaise = TEMPLATE_COST_PAISE[templateKey] ?? 20;
  return Math.max(0, Math.round(unitPaise * Math.max(0, Number(count) || 0)));
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * The shared CoachingPulse number: one Meta app and one verified number for
 * every institute that has not asked for its own. Read from the environment so
 * an onboarded school needs no Meta credentials of its own and the platform
 * holds the only copy of the token.
 */
export function getSharedSenderConfig() {
  const accessToken = (process.env.META_WHATSAPP_TOKEN || process.env.WHATSAPP_TOKEN || "").trim();
  const phoneNumberId = (
    process.env.META_PHONE_NUMBER_ID ||
    process.env.WHATSAPP_PHONE_NUMBER_ID ||
    ""
  ).trim();
  const label = (
    process.env.WHATSAPP_SHARED_SENDER_NAME || SHARED_SENDER_FALLBACK_LABEL
  ).trim();

  return {
    accessToken,
    phoneNumberId,
    label,
    configured: Boolean(accessToken && phoneNumberId),
  };
}

/**
 * Resolves everything the dispatcher needs for one institute.
 *
 * A shared institute sends from the CoachingPulse number and fails loudly if
 * the server has no credentials for it. A custom institute sends from its own
 * Gupshup app and never silently borrows the shared number.
 */
export function resolveProviderConfig(institute, overrides = {}) {
  return resolveSenderConfig({ institute, overrides, shared: getSharedSenderConfig() });
}

/**
 * Standard WhatsApp template parameter schemas
 */
export function formatTemplateParameters(templateKey, data, schoolName = "School") {
  const cleanSchool = sanitizeWhatsAppParam(schoolName);

  switch (templateKey) {
    case "marks_update":
      // Schema: student_name, test_name, max_marks, marks_obtained, test_date, school_name
      return [
        { type: "text", text: sanitizeWhatsAppParam(data.student_name || "Student") },
        { type: "text", text: sanitizeWhatsAppParam(data.test_name || "Test") },
        { type: "text", text: sanitizeWhatsAppParam(data.max_marks || "100") },
        { type: "text", text: sanitizeWhatsAppParam(data.marks_obtained || "0") },
        { type: "text", text: sanitizeWhatsAppParam(data.test_date || "Today") },
        { type: "text", text: cleanSchool },
      ];

    case "attendance_absent":
      // Schema: student_name, batch_name, attendance_date, school_name
      return [
        { type: "text", text: sanitizeWhatsAppParam(data.student_name || "Student") },
        { type: "text", text: sanitizeWhatsAppParam(data.batch_name || "Class") },
        { type: "text", text: sanitizeWhatsAppParam(data.attendance_date || "Today") },
        { type: "text", text: cleanSchool },
      ];

    case "attendance_present":
      // Schema: student_name, batch_name, attendance_date, school_name
      return [
        { type: "text", text: sanitizeWhatsAppParam(data.student_name || "Student") },
        { type: "text", text: sanitizeWhatsAppParam(data.batch_name || "Class") },
        { type: "text", text: sanitizeWhatsAppParam(data.attendance_date || data.date || "Today") },
        { type: "text", text: cleanSchool },
      ];

    case "attendance_summary":
      // Schema: student_name, period_label, present_count, absent_count, attendance_percentage, school_name
      return [
        { type: "text", text: sanitizeWhatsAppParam(data.student_name || "Student") },
        { type: "text", text: sanitizeWhatsAppParam(data.period_label || "This Month") },
        { type: "text", text: sanitizeWhatsAppParam(data.present_count || "0") },
        { type: "text", text: sanitizeWhatsAppParam(data.absent_count || "0") },
        { type: "text", text: sanitizeWhatsAppParam(data.attendance_percentage || "100%") },
        { type: "text", text: cleanSchool },
      ];

    case "fee_reminder":
      // Schema: guardian_name, student_name, invoice_no, amount_due, due_date, school_name
      return [
        { type: "text", text: sanitizeWhatsAppParam(data.guardian_name || "Parent/Guardian") },
        { type: "text", text: sanitizeWhatsAppParam(data.student_name || "Student") },
        { type: "text", text: sanitizeWhatsAppParam(data.invoice_no || "") },
        { type: "text", text: sanitizeWhatsAppParam(data.amount_due || "0") },
        { type: "text", text: sanitizeWhatsAppParam(data.due_date || "Immediate") },
        { type: "text", text: cleanSchool },
      ];

    case "fee_paid":
      // Schema: student_name, amount, payment_mode, payment_date, receipt_no, school_name
      return buildFeeReceiptParams(data, cleanSchool);

    case "test_message":
      // Broadcast / general announcement notice: message_body, school_name
      return [
        { type: "text", text: sanitizeWhatsAppParam(data.message_body || "Notice") },
        { type: "text", text: cleanSchool },
      ];

    default:
      if (Array.isArray(data.params)) {
        return data.params.map((p) => ({ type: "text", text: String(p || " ").trim() || " " }));
      }
      return [];
  }
}

/**
 * Dispatches a WhatsApp template message through either Gupshup or Meta Cloud API.
 */
export async function dispatchWhatsAppMessage({
  provider,
  apiKey,
  appName,
  sourceNumber,
  phoneNumberId,
  accessToken,
  recipientPhone,
  templateName,
  templateId,
  parameters = [],
  languageCode = "en",
}) {
  const normalizedTo = normalizePhone(recipientPhone);
  if (!normalizedTo) {
    throw new Error("Invalid recipient phone number");
  }

  const activeProvider =
    provider === "gupshup" || (apiKey && appName && sourceNumber) ? "gupshup" : "meta";

  if (activeProvider === "gupshup") {
    if (!apiKey || !appName || !sourceNumber) {
      throw new Error("Gupshup credentials not configured for this institute");
    }

    const cleanSource = normalizePhone(sourceNumber) || String(sourceNumber).replace(/\D/g, "");
    const paramStrings = (parameters || []).map((p) =>
      typeof p === "string" ? p : String(p?.text ?? " ")
    );

    const form = new URLSearchParams({
      channel: "whatsapp",
      source: cleanSource,
      destination: normalizedTo,
      "src.name": appName,
      template: JSON.stringify({
        id: templateId || templateName,
        params: paramStrings,
      }),
    });

    const response = await fetch(GUPSHUP_TEMPLATE_ENDPOINT, {
      method: "POST",
      headers: {
        apikey: apiKey,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form.toString(),
    });

    const resJson = await response.json().catch(() => ({}));
    if (!response.ok || resJson.status === "error") {
      const errorMsg =
        resJson.message ||
        resJson.error?.message ||
        `Gupshup HTTP ${response.status}`;
      const err = new Error(`Gupshup API Error (${response.status}): ${errorMsg}`);
      err.status = response.status;
      err.provider = "gupshup";
      err.metaCode = resJson.code || response.status;
      err.data = resJson;
      throw err;
    }

    return {
      success: true,
      provider: "gupshup",
      messageId: resJson.messageId || resJson.message_id || null,
      data: resJson,
    };
  }

  // Legacy / Meta Cloud API path
  if (!phoneNumberId || !accessToken) {
    throw new Error("WhatsApp credentials not configured for this institute");
  }

  const payload = {
    messaging_product: "whatsapp",
    to: normalizedTo,
    type: "template",
    template: {
      name: templateName,
      language: { code: languageCode },
      components: [
        {
          type: "body",
          parameters: parameters,
        },
      ],
    },
  };

  const response = await fetch(
    `https://graph.facebook.com/${META_API_VERSION}/${phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    }
  );

  const resJson = await response.json().catch(() => ({}));

  if (!response.ok) {
    const errorMsg =
      resJson.error?.error_data?.details ||
      resJson.error?.message ||
      "Unknown WhatsApp API Error";
    const metaCode = resJson.error?.code;
    const err = new Error(`WhatsApp API Error (${response.status}): ${errorMsg}`);
    err.status = response.status;
    err.provider = "meta";
    err.metaCode = metaCode;
    err.data = resJson;
    throw err;
  }

  return {
    success: true,
    provider: "meta",
    messageId: resJson.messages?.[0]?.id,
    data: resJson,
  };
}

/**
 * Dispatches WhatsApp message with exponential backoff retry for rate limits.
 */
export async function dispatchWithRetry(params, maxRetries = 3) {
  let delay = 1000;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await dispatchWhatsAppMessage(params);
    } catch (err) {
      const isRateLimit = err.status === 429 || err.metaCode === 80007;
      if (!isRateLimit || attempt === maxRetries) {
        throw err;
      }
      await sleep(delay + Math.random() * 500);
      delay *= 2;
    }
  }
}

/**
 * Sends a free-form 24h customer service session text reply (for inbound webhook auto-replies).
 */
/**
 * Sends a free-form 24h customer service session document reply. Used for the
 * report card PDF link after a parent asks for REPORT. No template is charged.
 */
export async function sendWhatsAppDocumentReply({ providerConfig, recipientPhone, link, filename, caption }) {
  const normalizedTo = normalizePhone(recipientPhone) || String(recipientPhone).replace(/\D/g, "");
  const safeFilename = String(filename || "report-card.pdf")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!normalizedTo || !link || !providerConfig?.configured) return null;

  if (providerConfig.provider === "gupshup") {
    const cleanSource =
      normalizePhone(providerConfig.sourceNumber) ||
      String(providerConfig.sourceNumber).replace(/\D/g, "");
    const form = new URLSearchParams({
      channel: "whatsapp",
      source: cleanSource,
      destination: normalizedTo,
      "src.name": providerConfig.appName,
      message: JSON.stringify({
        type: "file",
        url: link,
        filename: safeFilename,
        caption: caption || "",
      }),
    });

    return fetch(GUPSHUP_TEXT_ENDPOINT, {
      method: "POST",
      headers: {
        apikey: providerConfig.apiKey,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form.toString(),
    });
  }

  return fetch(
    `https://graph.facebook.com/${META_API_VERSION}/${providerConfig.phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${providerConfig.accessToken}`,
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: normalizedTo,
        type: "document",
        document: {
          link,
          filename: safeFilename || "report-card.pdf",
          ...(caption ? { caption } : {}),
        },
      }),
    }
  );
}

export async function sendWhatsAppTextReply({ providerConfig, recipientPhone, text }) {
  const normalizedTo = normalizePhone(recipientPhone) || String(recipientPhone).replace(/\D/g, "");
  if (!normalizedTo || !text || !providerConfig?.configured) return null;

  if (providerConfig.provider === "gupshup") {
    const cleanSource =
      normalizePhone(providerConfig.sourceNumber) ||
      String(providerConfig.sourceNumber).replace(/\D/g, "");
    const form = new URLSearchParams({
      channel: "whatsapp",
      source: cleanSource,
      destination: normalizedTo,
      "src.name": providerConfig.appName,
      message: JSON.stringify({ type: "text", text }),
    });

    return fetch(GUPSHUP_TEXT_ENDPOINT, {
      method: "POST",
      headers: {
        apikey: providerConfig.apiKey,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form.toString(),
    });
  }

  return fetch(
    `https://graph.facebook.com/${META_API_VERSION}/${providerConfig.phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${providerConfig.accessToken}`,
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: normalizedTo,
        type: "text",
        text: { body: text },
      }),
    }
  );
}
