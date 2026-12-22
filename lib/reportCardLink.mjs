import crypto from "node:crypto";

/** Report card links stay valid for seven days, enough to reopen from chat. */
export const REPORT_CARD_TTL_SECONDS = 7 * 24 * 60 * 60;

export function resolveReportSecret(env = process.env) {
  return String(env.REPORT_CARD_SECRET || env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
}

/**
 * Public origin WhatsApp can fetch the PDF from. Local addresses are rejected
 * because Meta and Gupshup cannot reach the developer machine.
 */
export function resolvePublicBaseUrl(env = process.env, requestUrl = "") {
  const configured = String(env.NEXT_PUBLIC_APP_URL || env.NEXT_PUBLIC_SITE_URL || "").trim();
  if (configured) return configured.replace(/\/+$/, "");

  if (env.VERCEL_URL) {
    return `https://${String(env.VERCEL_URL).replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
  }

  if (requestUrl) {
    try {
      const origin = new URL(requestUrl).origin;
      if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(origin)) {
        return origin;
      }
    } catch {
      // Ignore a malformed request URL.
    }
  }
  return "";
}

function signPayload(payload, secret) {
  return crypto.createHmac("sha256", secret).update(payload).digest("base64url");
}

export function signReportToken({ studentId, instituteId, expiresAt }, secret) {
  if (!studentId || !instituteId || !secret) return null;
  const exp = Math.floor(Number(expiresAt));
  if (!Number.isFinite(exp)) return null;
  const payload = `${studentId}.${instituteId}.${exp}`;
  return `${payload}.${signPayload(payload, secret)}`;
}

export function verifyReportToken(token, secret, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (!token || !secret) return { ok: false, reason: "invalid" };

  const parts = String(token).split(".");
  if (parts.length !== 4) return { ok: false, reason: "invalid" };
  const [studentId, instituteId, expRaw, sig] = parts;

  if (
    !/^[0-9a-zA-Z-]{1,64}$/.test(studentId) ||
    !/^[0-9a-zA-Z-]{1,64}$/.test(instituteId) ||
    !/^\d{1,12}$/.test(expRaw)
  ) {
    return { ok: false, reason: "invalid" };
  }

  const payload = `${studentId}.${instituteId}.${expRaw}`;
  const expected = signPayload(payload, secret);
  const givenBytes = Buffer.from(sig);
  const expectedBytes = Buffer.from(expected);
  if (
    givenBytes.length !== expectedBytes.length ||
    !crypto.timingSafeEqual(givenBytes, expectedBytes)
  ) {
    return { ok: false, reason: "invalid" };
  }

  const expiresAt = Number(expRaw);
  if (expiresAt <= nowSeconds) return { ok: false, reason: "expired" };

  return { ok: true, studentId, instituteId, expiresAt };
}

export function buildReportCardUrl({
  baseUrl,
  studentId,
  instituteId,
  secret,
  nowSeconds = Math.floor(Date.now() / 1000),
  ttlSeconds = REPORT_CARD_TTL_SECONDS,
}) {
  if (!baseUrl || !secret) return null;
  const token = signReportToken(
    { studentId, instituteId, expiresAt: nowSeconds + ttlSeconds },
    secret
  );
  if (!token) return null;
  return `${String(baseUrl).replace(/\/+$/, "")}/api/report-card/${encodeURIComponent(token)}`;
}
