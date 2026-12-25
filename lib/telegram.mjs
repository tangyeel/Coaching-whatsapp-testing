// Instant operator alerts over Telegram.
//
// Optional by design: with no TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID set, every
// call is a quiet no-op. Alerts never throw and never hold a request for more
// than four seconds. Repeated alerts with the same fingerprint are folded for
// one minute so a retry loop cannot flood the chat.

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const CHAT_ID = process.env.TELEGRAM_CHAT_ID;
const DEDUPE_MS = 60 * 1000;
const recent = new Map();

export function telegramConfigured() {
  return Boolean(TOKEN && CHAT_ID);
}

export function escapeTelegramHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** Builds the exact message body, exported so it can be tested offline. */
export function formatTelegramAlert({ title, lines = [], code = "", severity = "error" }) {
  const icon =
    severity === "critical"
      ? "🔥"
      : severity === "warning"
      ? "⚠️"
      : severity === "info"
      ? "📩"
      : "🚨";
  const body = lines.filter(Boolean).map((line) => `• ${escapeTelegramHtml(line)}`);
  return [
    `${icon} <b>${escapeTelegramHtml(title)}</b>`,
    ...body,
    code ? `<pre>${escapeTelegramHtml(code).slice(0, 2500)}</pre>` : "",
    `<i>${new Date().toISOString()}</i>`,
  ]
    .filter(Boolean)
    .join("\n");
}

export async function sendTelegramAlert(alert) {
  if (!telegramConfigured()) return false;

  const text = formatTelegramAlert(alert);
  const fingerprint = `${alert.title}|${(alert.lines || [])[0] || ""}|${alert.code || ""}`;
  const now = Date.now();
  for (const [key, at] of recent) {
    if (now - at > DEDUPE_MS) recent.delete(key);
  }
  if (recent.has(fingerprint)) return false;
  recent.set(fingerprint, now);

  try {
    const res = await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: CHAT_ID,
        text,
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) {
      console.warn("[Telegram] Alert rejected with HTTP", res.status);
      return false;
    }
    return true;
  } catch (err) {
    console.warn("[Telegram] Alert failed:", err.message);
    return false;
  }
}
