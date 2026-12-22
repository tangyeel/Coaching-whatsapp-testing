/**
 * Shared in-memory rate limiter.
 *
 * Deliberately keyed per action, never per network. A coaching centre has ten
 * teachers on one wifi marking attendance for a hundred students; an IP-keyed
 * limit would lock the whole staff room out, so authenticated work is keyed on
 * the user id instead. Only genuinely anonymous forms (admissions, demo
 * requests) use the client IP, and their ceilings are set well above what a
 * busy front desk produces in a day.
 *
 * Note: the store is per server instance. On a multi-instance deployment this
 * is a rate *brake*, not a hard quota - the yearly WhatsApp credit quota and
 * the per-phone limits remain the authoritative ceilings.
 */

const buckets = new Map();

/**
 * Sliding window counter. Returns the decision plus how long the caller must wait.
 */
export function checkRateLimit(key, maxPoints = 10, windowMs = 300000) {
  const now = Date.now();
  const record = buckets.get(key);

  if (!record || now - record.startTime > windowMs) {
    buckets.set(key, { count: 1, startTime: now });
    return { allowed: true, remaining: maxPoints - 1, resetInMs: windowMs };
  }

  record.count += 1;

  if (record.count > maxPoints) {
    return {
      allowed: false,
      remaining: 0,
      resetInMs: Math.max(0, windowMs - (now - record.startTime)),
    };
  }

  return {
    allowed: true,
    remaining: maxPoints - record.count,
    resetInMs: windowMs - (now - record.startTime),
  };
}

export const SEND_COOLDOWN_MS = 10000;

export function buildSendCooldownKey({ instituteId, kind, target }) {
  const inst = String(instituteId || "global").trim();
  const k = String(kind || "send").trim();
  const t = String(target || "default").trim();
  return `cooldown:send:${inst}:${k}:${t}`;
}

export function checkSendCooldown(params, windowMs = SEND_COOLDOWN_MS) {
  return checkRateLimit(buildSendCooldownKey(params), 1, windowMs);
}

/**
 * Best-effort client address. Vercel sets x-forwarded-for; the last hop is the
 * proxy, so the first entry is the caller.
 */
export function getClientIp(request) {
  const forwarded = request?.headers?.get?.("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return (
    request?.headers?.get?.("x-real-ip") ||
    request?.headers?.get?.("cf-connecting-ip") ||
    "unknown"
  );
}

/**
 * Standard 429 body. `Retry-After` is in seconds, as the HTTP spec wants.
 */
export function tooManyRequests(resetInMs, message) {
  const retryAfter = Math.max(1, Math.ceil((resetInMs || 60000) / 1000));
  return new Response(
    JSON.stringify({
      success: false,
      error: message || "Too many requests. Please wait a moment and try again.",
      retry_after_seconds: retryAfter,
    }),
    {
      status: 429,
      headers: {
        "Content-Type": "application/json",
        "Retry-After": String(retryAfter),
      },
    }
  );
}

// Drop stale buckets so a long-lived process cannot grow without bound.
// unref keeps the timer from holding a serverless invocation open.
const sweeper = setInterval(() => {
  const now = Date.now();
  for (const [key, record] of buckets) {
    if (now - record.startTime > 3600000) buckets.delete(key);
  }
}, 600000);

if (typeof sweeper?.unref === "function") sweeper.unref();
