// Admin WhatsApp bot: command parsing and reply formatting.
// Pure functions with no Next aliases, so tests can run in plain Node.

import { last10Digits } from "./senderMode.mjs";

export const ADMIN_MENU_TEXT = `*CoachingPulse Admin*

Reply with a number or keyword:
1  STATUS: API and health checks
2  METRICS: platform totals
3  CLIENTS: client list and quota
4  QUOTA: clients near or over limit
5  MESSAGES: message counts
6  HELP: show this menu`;

const MENU_FOOTER = "Reply MENU for options.";
const CLIENTS_PAGE_SIZE = 12;
const QUOTA_PAGE_SIZE = 12;

export function normalizeAdminPhone(input) {
  const raw = String(input || "").replace(/\D/g, "");
  if (raw.length < 10) return "";
  return last10Digits(raw);
}

export function parseAdminCommand(text) {
  const clean = String(text || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!clean) return "menu";
  if (/^1(\b|$)/.test(clean) || /^(STATUS|HEALTH|API)\b/.test(clean)) return "status";
  if (/^2(\b|$)/.test(clean) || /^(METRICS?|OVERVIEW)\b/.test(clean)) return "metrics";
  if (/^3(\b|$)/.test(clean) || /^(CLIENTS?|INSTITUTES?|TENANTS?)\b/.test(clean)) return "clients";
  if (/^4(\b|$)/.test(clean) || /^(QUOTA|QUOTAS|LIMITS?)\b/.test(clean)) return "quota";
  if (/^5(\b|$)/.test(clean) || /^(MESSAGES?|SENT|DISPATCH)\b/.test(clean)) return "messages";
  if (/^6(\b|$)/.test(clean) || /^(MENU|HELP|HI|HELLO|START)\b/.test(clean)) return "menu";
  return "menu";
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString("en-IN");
}

function formatRupees(paise) {
  return `₹${formatNumber(Math.round(Number(paise || 0) / 100))}`;
}

function truncate(value, max) {
  const text = String(value || "");
  return text.length > max ? `${text.slice(0, max - 3)}...` : text;
}

function titleCase(value) {
  const text = String(value || "").trim();
  if (!text) return "Unknown";
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatRelativeTime(dateStr, now = new Date()) {
  if (!dateStr) return "never";
  const time = new Date(dateStr).getTime();
  if (!Number.isFinite(time)) return "never";
  const diff = Math.max(0, now.getTime() - time);
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function formatIstTime(now) {
  try {
    const text = now.toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    return `${text} IST`;
  } catch {
    return now.toISOString();
  }
}

function buildStatusReply(data = {}, now = new Date()) {
  const flag = (value) => (value ? "Set" : "Missing");
  const lines = [
    "*CoachingPulse status*",
    `Time: ${formatIstTime(now)}`,
    "",
    `Database: ${data.dbOk === false ? "UNREACHABLE" : "OK"}`,
    `Shared sender (${data.sharedSenderLabel || "CoachingPulse"}): ${
      data.sharedSenderConfigured ? "Ready" : "Not configured"
    }`,
    `Meta webhook secret: ${flag(data.metaSecretConfigured)}`,
    `Gupshup webhook secret: ${flag(data.gupshupSecretConfigured)}`,
    `Webhook verify token: ${flag(data.verifyTokenConfigured)}`,
    `Cron secret: ${flag(data.cronSecretConfigured)}`,
    `Telegram alerts: ${data.telegramConfigured ? "On" : "Off"}`,
    `Email (Resend): ${data.resendConfigured ? "On" : "Off"}`,
    "",
    "Cron jobs:",
  ];

  const cronRows = Array.isArray(data.crons) ? data.crons : [];
  const byKey = new Map(cronRows.map((row) => [row.key, row]));
  for (const key of ["fee-reminders", "reset-quota", "prune"]) {
    const row = byKey.get(key);
    const lastRun = row?.last_run_at ? new Date(row.last_run_at).getTime() : 0;
    const age = lastRun ? now.getTime() - lastRun : Infinity;
    const stale = age > 26 * 60 * 60 * 1000;
    const label = row?.last_run_at ? formatRelativeTime(row.last_run_at, now) : "never recorded";
    lines.push(`- ${key}: ${label}${stale ? " (STALE)" : ""}`);
  }

  lines.push("");
  lines.push(
    data.clientsTotal === null
      ? "Clients: unavailable"
      : `Clients: ${data.clientsActive} active of ${data.clientsTotal}`
  );
  lines.push(
    data.openAlerts === null || data.openAlerts === undefined
      ? "Open alerts: unavailable"
      : `Open alerts: ${formatNumber(data.openAlerts)}`
  );
  lines.push("", MENU_FOOTER);
  return lines.join("\n");
}

function buildMetricsReply(data = {}) {
  const students =
    data.studentsActive === null || data.studentsActive === undefined
      ? "unavailable"
      : `${formatNumber(data.studentsActive)} active of ${formatNumber(data.studentsTotal)}`;
  const lines = [
    "*Platform metrics*",
    "",
    `Clients: ${formatNumber(data.clientsTotal)} total (${formatNumber(
      data.clientsActive
    )} active, ${formatNumber(data.suspended)} suspended)`,
    `Students: ${students}`,
    `Credits used this year: ${formatNumber(data.messagesThisMonth)}`,
    data.openAlerts === null || data.openAlerts === undefined
      ? "Open alerts: unavailable"
      : `Open alerts: ${formatNumber(data.openAlerts)}`,
    "",
    MENU_FOOTER,
  ];
  return lines.join("\n");
}

function quotaLine(client) {
  const usage = client.isPaused
    ? `${formatNumber(client.used)} sent, limit paused`
    : `${formatNumber(client.used)}/${formatNumber(client.limit)} (${client.usagePct}%)`;
  return `${usage}`;
}

function buildClientsReply(data = {}) {
  const clients = Array.isArray(data.clients) ? data.clients : [];
  const total = data.total ?? clients.length;
  if (clients.length === 0) {
    return `*Clients*\n\nNo clients yet.\n\n${MENU_FOOTER}`;
  }

  const lines = [`*Clients (${formatNumber(total)})*`, ""];
  clients.slice(0, CLIENTS_PAGE_SIZE).forEach((client, index) => {
    const state = !client.is_active ? "Suspended" : titleCase(client.billing_status || "active");
    lines.push(`${index + 1}. ${truncate(client.name, 36)}`);
    lines.push(`   ${client.plan_tier || "starter"} | ${state} | ${quotaLine(client)}`);
  });
  if (total > CLIENTS_PAGE_SIZE) {
    lines.push("", `and ${formatNumber(total - CLIENTS_PAGE_SIZE)} more in /admin.`);
  }
  lines.push("", MENU_FOOTER);
  return lines.join("\n");
}

function buildQuotaReply(data = {}) {
  const atRisk = Array.isArray(data.atRisk) ? data.atRisk : [];
  if (atRisk.length === 0) {
    return `*Client quota health*\n\nAll clients are active and below 80% usage.\n\n${MENU_FOOTER}`;
  }

  const lines = [`*Client quota health (${formatNumber(atRisk.length)} need attention)*`, ""];
  atRisk.slice(0, QUOTA_PAGE_SIZE).forEach((client) => {
    lines.push(
      `- ${truncate(client.name, 32)} (${client.plan_tier || "starter"}): ${client.statusLabel} - ${quotaLine(client)}`
    );
  });
  if (atRisk.length > QUOTA_PAGE_SIZE) {
    lines.push("", `and ${formatNumber(atRisk.length - QUOTA_PAGE_SIZE)} more in /admin.`);
  }
  lines.push("", MENU_FOOTER);
  return lines.join("\n");
}

function buildMessagesReply(data = {}) {
  const lines = [
    "*Message metrics*",
    "",
    `Yearly credit meters used: ${formatNumber(data.messagesThisMonth)}`,
    `Dispatch jobs this month: ${formatNumber(data.jobsCount)} jobs, ${formatNumber(
      data.jobSuccess
    )} sent, ${formatNumber(data.jobFailed)} failed`,
    data.sentToday === null || data.sentToday === undefined
      ? "Sent today: unavailable"
      : `Sent today: ${formatNumber(data.sentToday)}`,
    `Estimated cost this month: ${formatRupees(data.estimatedCostPaise)}`,
    data.openAlerts === null || data.openAlerts === undefined
      ? "Open alerts: unavailable"
      : `Open alerts: ${formatNumber(data.openAlerts)}`,
    "",
    MENU_FOOTER,
  ];
  return lines.join("\n");
}

export function buildAdminReply({ command, data = {}, now = new Date() } = {}) {
  switch (command) {
    case "status":
      return buildStatusReply(data, now);
    case "metrics":
      return buildMetricsReply(data);
    case "clients":
      return buildClientsReply(data);
    case "quota":
      return buildQuotaReply(data);
    case "messages":
      return buildMessagesReply(data);
    default:
      return ADMIN_MENU_TEXT;
  }
}
