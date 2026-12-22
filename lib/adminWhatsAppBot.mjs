// Data layer for the operator WhatsApp bot.
// Only numbers listed in admin_whatsapp_numbers reach this code.

import { computeQuotaSnapshot } from "./quota.mjs";
import { buildAdminReply, normalizeAdminPhone, parseAdminCommand } from "./adminWhatsApp.mjs";
import { estimateMessageCostPaise } from "@/lib/whatsapp";

const CRON_KEYS = ["fee-reminders", "reset-quota", "prune"];
const QUOTA_RISK_ORDER = {
  Exhausted: 0,
  "Limit paused": 1,
  Stopped: 2,
  Paused: 3,
  "Trial expired": 4,
  Suspended: 5,
  "Low quota": 6,
};
const MENU_FOOTER = "Reply MENU for options.";

export async function isVerifiedAdminNumber(admin, phone) {
  const tail = normalizeAdminPhone(phone);
  if (!tail) return false;
  try {
    const { data, error } = await admin
      .from("admin_whatsapp_numbers")
      .select("id")
      .eq("phone", tail)
      .eq("is_active", true)
      .maybeSingle();
    return Boolean(!error && data);
  } catch {
    return false;
  }
}

function readConfig() {
  const token = Boolean(
    (process.env.META_WHATSAPP_TOKEN || process.env.WHATSAPP_TOKEN || "").trim()
  );
  const phoneId = Boolean(
    (process.env.META_PHONE_NUMBER_ID || process.env.WHATSAPP_PHONE_NUMBER_ID || "").trim()
  );
  return {
    sharedSenderConfigured: token && phoneId,
    sharedSenderLabel: (process.env.WHATSAPP_SHARED_SENDER_NAME || "CoachingPulse").trim(),
    metaSecretConfigured: Boolean((process.env.META_APP_SECRET || "").trim()),
    gupshupSecretConfigured: Boolean((process.env.GUPSHUP_WEBHOOK_SECRET || "").trim()),
    verifyTokenConfigured: Boolean((process.env.WHATSAPP_VERIFY_TOKEN || "").trim()),
    cronSecretConfigured: Boolean((process.env.CRON_SECRET || "").trim()),
    telegramConfigured: Boolean(
      (process.env.TELEGRAM_BOT_TOKEN || "").trim() && (process.env.TELEGRAM_CHAT_ID || "").trim()
    ),
    resendConfigured: Boolean((process.env.RESEND_API_KEY || "").trim()),
  };
}

async function loadInstitutes(admin) {
  const { data, error } = await admin
    .from("institutes")
    .select(
      "id, name, plan_tier, is_active, billing_status, msg_limit_override, messages_sent_this_month, messages_month_reset_at, current_period_start, current_period_end, billing_anchor_day, auto_renew, trial_ends_at, plan_defaults(msg_limit)"
    )
    .order("name", { ascending: true });
  if (error) throw new Error(error.message || "could not read institutes");
  return data || [];
}

async function countOpenAlerts(admin) {
  try {
    const { count, error } = await admin
      .from("provider_alerts")
      .select("id", { count: "exact", head: true })
      .eq("resolved", false);
    if (error) return null;
    return count ?? 0;
  } catch {
    return null;
  }
}

async function countStudents(admin, activeOnly) {
  try {
    let query = admin.from("students").select("id", { count: "exact", head: true }).is("deleted_at", null);
    if (activeOnly) query = query.eq("is_active", true);
    const { count, error } = await query;
    if (error) return null;
    return count ?? 0;
  } catch {
    return null;
  }
}

function trialExpired(inst, now) {
  if (inst.billing_status !== "trial" || !inst.trial_ends_at) return false;
  const raw = String(inst.trial_ends_at);
  const iso = raw.length === 10 ? `${raw}T23:59:59.999+05:30` : raw;
  const time = new Date(iso).getTime();
  return Number.isFinite(time) && time < now.getTime();
}

function buildClientRows(institutes, now) {
  return institutes.map((inst) => {
    const snap = computeQuotaSnapshot(inst, now);
    let statusLabel = null;
    if (!inst.is_active) statusLabel = "Suspended";
    else if (inst.billing_status === "paused") statusLabel = "Paused";
    else if (inst.billing_status === "stopped") statusLabel = "Stopped";
    else if (trialExpired(inst, now)) statusLabel = "Trial expired";
    else if (snap.isPaused) statusLabel = "Limit paused";
    else if (snap.isExhausted) statusLabel = "Exhausted";
    else if (snap.isLowQuota) statusLabel = "Low quota";

    return {
      id: inst.id,
      name: inst.name || "Unnamed client",
      plan_tier: inst.plan_tier || "starter",
      billing_status: inst.billing_status || "active",
      is_active: Boolean(inst.is_active),
      used: snap.used,
      limit: snap.limit,
      remaining: snap.remaining,
      usagePct: snap.usagePct,
      isPaused: snap.isPaused,
      isExhausted: snap.isExhausted,
      isLowQuota: snap.isLowQuota,
      statusLabel,
    };
  });
}

function startOfIstDayIso(now) {
  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const start = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - IST_OFFSET_MS;
  return new Date(start).toISOString();
}

async function collectData(admin, command, now) {
  if (command === "menu") return {};

  if (command === "status") {
    const config = readConfig();
    let dbOk = true;
    let institutes = [];
    try {
      institutes = await loadInstitutes(admin);
    } catch {
      dbOk = false;
    }

    let crons = [];
    let openAlerts = null;
    if (dbOk) {
      try {
        const { data } = await admin
          .from("cron_runs")
          .select("key, last_run_at")
          .in("key", CRON_KEYS);
        crons = data || [];
      } catch {
        crons = [];
      }
      openAlerts = await countOpenAlerts(admin);
    }

    return {
      ...config,
      dbOk,
      crons,
      openAlerts,
      clientsTotal: dbOk ? institutes.length : null,
      clientsActive: dbOk ? institutes.filter((inst) => inst.is_active).length : null,
    };
  }

  if (command === "metrics") {
    const institutes = await loadInstitutes(admin);
    const [studentsTotal, studentsActive, openAlerts] = await Promise.all([
      countStudents(admin, false),
      countStudents(admin, true),
      countOpenAlerts(admin),
    ]);
    const messagesThisMonth = institutes.reduce(
      (sum, inst) => sum + computeQuotaSnapshot(inst, now).used,
      0
    );
    const active = institutes.filter((inst) => inst.is_active).length;
    return {
      clientsTotal: institutes.length,
      clientsActive: active,
      suspended: institutes.length - active,
      studentsTotal,
      studentsActive,
      messagesThisMonth,
      openAlerts,
    };
  }

  if (command === "clients") {
    const institutes = await loadInstitutes(admin);
    const clients = buildClientRows(institutes, now);
    return { clients, total: clients.length };
  }

  if (command === "quota") {
    const institutes = await loadInstitutes(admin);
    const clients = buildClientRows(institutes, now);
    const atRisk = clients
      .filter((client) => Boolean(client.statusLabel))
      .sort((a, b) => {
        const orderDiff =
          (QUOTA_RISK_ORDER[a.statusLabel] ?? 99) - (QUOTA_RISK_ORDER[b.statusLabel] ?? 99);
        if (orderDiff !== 0) return orderDiff;
        return b.usagePct - a.usagePct;
      });
    return { atRisk, totalClients: clients.length };
  }

  if (command === "messages") {
    const institutes = await loadInstitutes(admin);
    const messagesThisMonth = institutes.reduce(
      (sum, inst) => sum + computeQuotaSnapshot(inst, now).used,
      0
    );
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
    const dayStart = startOfIstDayIso(now);

    const [jobsRes, sentRes, openAlerts] = await Promise.all([
      admin
        .from("message_jobs")
        .select("success_count, failed_count, template_key, estimated_cost_paise")
        .gte("created_at", monthStart),
      admin
        .from("message_recipients")
        .select("id", { count: "exact", head: true })
        .eq("status", "sent")
        .gte("sent_at", dayStart),
      countOpenAlerts(admin),
    ]);

    if (jobsRes.error) throw new Error(jobsRes.error.message || "could not read message jobs");
    const jobs = jobsRes.data || [];
    let jobSuccess = 0;
    let jobFailed = 0;
    let estimatedCostPaise = 0;
    for (const job of jobs) {
      const success = Number(job.success_count) || 0;
      jobSuccess += success;
      jobFailed += Number(job.failed_count) || 0;
      const stored = Number(job.estimated_cost_paise) || 0;
      estimatedCostPaise +=
        stored > 0 ? stored : estimateMessageCostPaise(job.template_key, success);
    }

    return {
      messagesThisMonth,
      jobsCount: jobs.length,
      jobSuccess,
      jobFailed,
      estimatedCostPaise,
      sentToday: sentRes.error ? null : sentRes.count ?? 0,
      openAlerts,
    };
  }

  return {};
}

export async function respondToAdminMessage(admin, text, { now = new Date() } = {}) {
  const command = parseAdminCommand(text);
  if (command === "menu") {
    return buildAdminReply({ command, now });
  }

  try {
    const data = await collectData(admin, command, now);
    return buildAdminReply({ command, data, now });
  } catch (err) {
    return `*Admin bot error*\n\nCould not read platform data: ${
      err.message || "database error"
    }.\n\n${MENU_FOOTER}`;
  }
}
