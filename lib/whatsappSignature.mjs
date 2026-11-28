import crypto from "crypto";

/**
 * Constant-time string comparison. Node throws when buffers differ in length,
 * so the length check has to happen before timingSafeEqual.
 */
export function safeCompare(actual, expected) {
  if (typeof actual !== "string" || typeof expected !== "string") return false;
  if (!actual || !expected) return false;
  if (actual.length !== expected.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(actual), Buffer.from(expected));
  } catch {
    return false;
  }
}

export function computeSignature(appSecret, rawBody) {
  return "sha256=" + crypto.createHmac("sha256", appSecret).update(rawBody).digest("hex");
}

/**
 * Verifies Meta's X-Hub-Signature-256 header against the raw request body.
 * A missing header is a failure: an unsigned POST is indistinguishable from a
 * forged one once a secret is configured.
 */
export function verifyWebhookSignature(appSecret, rawBody, headerValue) {
  if (!appSecret) return false;
  if (!headerValue) return false;
  return safeCompare(String(headerValue).trim(), computeSignature(appSecret, rawBody));
}
