import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { computeQuotaSnapshot } from "@/lib/quota.mjs";
import { inferSenderMode } from "@/lib/senderMode.mjs";
import { estimateMessageCostPaise, getSharedSenderConfig } from "@/lib/whatsapp";
import { guardRoute, reportFailure } from "@/lib/monitor.mjs";

export const dynamic = "force-dynamic";

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function toIstDateKey(dateOrIso) {
  const d = dateOrIso instanceof Date ? dateOrIso : new Date(dateOrIso);
  if (Number.isNaN(d.getTime())) return null;
  const ist = new Date(d.getTime() + IST_OFFSET_MS);
  return ist.toISOString().slice(0, 10);
}

function getIstStartOfDayIso(dateKey) {
  // dateKey is YYYY-MM-DD in IST; subtract 05:30 to get UTC ISO
  const utcMs = Date.parse(`${dateKey}T00:00:00.000Z`) - IST_OFFSET_MS;
  return new Date(utcMs).toISOString();
}

function formatDayLabel(dateKey) {
  const d = new Date(`${dateKey}T00:00:00.000Z`);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]}`;
}

function maskId(val) {
  const s = String(val || "").trim();
  if (!s) return "";
  if (s.length <= 4) return s;
  return `••••${s.slice(-4)}`;
}

async function handleGET(request) {
  try {
    const auth = await getAuthContext(request);
    if (auth.error) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }
    if (!auth.isGlobalAdmin) {
      return NextResponse.json(
        { success: false, error: "Forbidden: Global Admin privileges required" },
        { status: 403 }
      );
    }

    const admin = createAdminClient();
    const now = new Date();
    const todayKey = toIstDateKey(now);
    const monthPrefix = todayKey.slice(0, 7);
    const todayStartIso = getIstStartOfDayIso(todayKey);
    const monthStartIso = getIstStartOfDayIso(`${monthPrefix}-01`);
    const last24hMs = now.getTime() - 24 * 60 * 60 * 1000;

    // 14-day IST series keys (oldest -> newest)
    const dayKeys = [];
    const todayMidnightUtc = Date.parse(`${todayKey}T00:00:00.000Z`);
    for (let i = 13; i >= 0; i--) {
      const key = new Date(todayMidnightUtc - i * 86400000).toISOString().slice(0, 10);
      dayKeys.push(key);
    }
    const seriesStartIso = getIstStartOfDayIso(dayKeys[0]);
    const fetchSinceIso = seriesStartIso < monthStartIso ? seriesStartIso : monthStartIso;

    const [instRes, jobsRes, broadcastsRes, subsRes, optOutCountRes] = await Promise.all([
      admin
        .from("institutes")
        .select("*, plan_defaults(*)"),
      admin
        .from("message_jobs")
        .select("id, institute_id, template_key, status, success_count, failed_count, estimated_cost_paise, created_at")
        .gte("created_at", fetchSinceIso),
      admin
        .from("broadcasts")
        .select("id, institute_id, sent_count, failed_count, estimated_cost_paise, created_at")
        .gte("created_at", fetchSinceIso),
      admin
        .from("subscriptions")
        .select("institute_id, amount_paise, status, created_at")
        .eq("status", "paid")
        .gte("created_at", monthStartIso),
      admin.from("whatsapp_opt_outs").select("phone_tail", { count: "exact", head: true }),
    ]);

    if (instRes.error) {
      return NextResponse.json({ success: false, error: instRes.error.message }, { status: 500 });
    }

    const institutes = instRes.data || [];
    const instMap = new Map();
    const senderModeMap = new Map();
    for (const inst of institutes) {
      instMap.set(inst.id, inst);
      senderModeMap.set(inst.id, inferSenderMode(inst));
    }

    // Daily buckets
    const dailyMap = new Map();
    for (const key of dayKeys) {
      dailyMap.set(key, {
        date: key,
        label: formatDayLabel(key),
        sent: 0,
        failed: 0,
        costPaise: 0,
      });
    }

    const todayTotals = { sent: 0, failed: 0, costPaise: 0 };
    const monthTotals = { sent: 0, failed: 0, costPaise: 0, revenuePaise: 0, grossMarginPct: null };
    let sharedSentLast24h = 0;

    const instStats = new Map();
    function ensureInstStat(id) {
      if (!instStats.has(id)) {
        instStats.set(id, { todaySent: 0, monthSent: 0, monthFailed: 0, monthCostPaise: 0 });
      }
      return instStats.get(id);
    }

    const templateMap = new Map();
    function addTemplate(key, sent, failed, costPaise) {
      const k = String(key || "other").trim() || "other";
      const cur = templateMap.get(k) || { templateKey: k, sent: 0, failed: 0, costPaise: 0 };
      cur.sent += sent;
      cur.failed += failed;
      cur.costPaise += costPaise;
      templateMap.set(k, cur);
    }

    const processRow = ({ instituteId, templateKey, sent, failed, costPaise, createdAt }) => {
      const tsMs = Date.parse(createdAt);
      const dayKey = toIstDateKey(createdAt);
      const isToday = dayKey === todayKey;
      const isThisMonth = dayKey && dayKey.slice(0, 7) === monthPrefix;
      const mode = senderModeMap.get(instituteId) || "shared";

      if (mode === "shared" && !Number.isNaN(tsMs) && tsMs >= last24hMs) {
        sharedSentLast24h += sent;
      }

      if (dayKey && dailyMap.has(dayKey)) {
        const bucket = dailyMap.get(dayKey);
        bucket.sent += sent;
        bucket.failed += failed;
        bucket.costPaise += costPaise;
      }

      if (isToday) {
        todayTotals.sent += sent;
        todayTotals.failed += failed;
        todayTotals.costPaise += costPaise;
        if (instituteId) {
          ensureInstStat(instituteId).todaySent += sent;
        }
      }

      if (isThisMonth) {
        monthTotals.sent += sent;
        monthTotals.failed += failed;
        monthTotals.costPaise += costPaise;
        if (instituteId) {
          const st = ensureInstStat(instituteId);
          st.monthSent += sent;
          st.monthFailed += failed;
          st.monthCostPaise += costPaise;
        }
        addTemplate(templateKey, sent, failed, costPaise);
      }
    };

    for (const j of jobsRes.data || []) {
      const sent = Math.max(0, Number(j.success_count) || 0);
      const failed = Math.max(0, Number(j.failed_count) || 0);
      const storedCost = Number(j.estimated_cost_paise);
      const costPaise =
        storedCost > 0 ? storedCost : estimateMessageCostPaise(j.template_key, sent);
      processRow({
        instituteId: j.institute_id,
        templateKey: j.template_key || "notification",
        sent,
        failed,
        costPaise,
        createdAt: j.created_at,
      });
    }

    for (const b of broadcastsRes.data || []) {
      const sent = Math.max(0, Number(b.sent_count) || 0);
      const failed = Math.max(0, Number(b.failed_count) || 0);
      const storedCost = Number(b.estimated_cost_paise);
      const costPaise =
        storedCost > 0 ? storedCost : estimateMessageCostPaise("broadcast", sent);
      processRow({
        instituteId: b.institute_id,
        templateKey: "broadcast",
        sent,
        failed,
        costPaise,
        createdAt: b.created_at,
      });
    }

    for (const s of subsRes.data || []) {
      monthTotals.revenuePaise += Number(s.amount_paise) || 0;
    }

    if (monthTotals.revenuePaise > 0) {
      monthTotals.grossMarginPct = Math.round(
        ((monthTotals.revenuePaise - monthTotals.costPaise) / monthTotals.revenuePaise) * 1000
      ) / 10;
    }

    const totalAttemptedMonth = monthTotals.sent + monthTotals.failed;
    const deliveryRatePct =
      totalAttemptedMonth > 0
        ? Math.round((monthTotals.sent / totalAttemptedMonth) * 1000) / 10
        : null;

    const sharedDailyTierLimit = Math.max(
      1,
      Number(process.env.META_SHARED_DAILY_TIER_LIMIT || 1000) || 1000
    );
    const sharedDailyRemaining = Math.max(0, sharedDailyTierLimit - sharedSentLast24h);

    const sharedCfg = getSharedSenderConfig();
    const sharedSender = {
      configured: sharedCfg.configured,
      label: sharedCfg.label,
      phoneNumberIdMasked: maskId(sharedCfg.phoneNumberId),
      language: (process.env.META_TEMPLATE_LANGUAGE || "en").trim(),
      hasToken: Boolean(sharedCfg.accessToken),
      hasPhoneNumberId: Boolean(sharedCfg.phoneNumberId),
    };

    const topInstitutes = institutes
      .map((inst) => {
        const st = instStats.get(inst.id) || {
          todaySent: 0,
          monthSent: 0,
          monthFailed: 0,
          monthCostPaise: 0,
        };
        const snap = computeQuotaSnapshot(inst, now);
        return {
          id: inst.id,
          name: inst.name,
          slug: inst.slug,
          plan_tier: inst.plan_tier || "starter",
          senderMode: senderModeMap.get(inst.id) || "shared",
          todaySent: st.todaySent,
          monthSent: st.monthSent,
          monthFailed: st.monthFailed,
          monthCostPaise: st.monthCostPaise,
          used: snap.used,
          limit: snap.limit,
          usedPct: snap.usagePct,
        };
      })
      .sort((a, b) => b.monthCostPaise - a.monthCostPaise || b.monthSent - a.monthSent)
      .slice(0, 8);

    const templateMix = Array.from(templateMap.values()).sort(
      (a, b) => b.sent - a.sent || b.costPaise - a.costPaise
    );

    const sharedInstitutesCount = institutes.filter(
      (i) => (senderModeMap.get(i.id) || "shared") === "shared"
    ).length;

    const [pending,held,worker] = await Promise.all([
      admin.from("message_recipients").select("available_at",{count:"exact"}).in("status",["pending","leased","sending"]).order("available_at").limit(1),
      admin.from("message_recipients").select("id",{count:"exact",head:true}).eq("status","held"),
      admin.from("cron_runs").select("last_run_at").eq("key","dispatch").maybeSingle(),
    ]);
    return NextResponse.json({
      success: true,
      metrics: {
        dispatch:{institutes:(instRes.data || []).map(i=>({id:i.id,name:i.name,paused:i.dispatch_paused,scan:i.fee_scan_completed_at})),pending:pending.count,held:held.count,oldest:pending.data?.[0]?.available_at,heartbeat:worker.data?.last_run_at},
        asOfIstDate: todayKey,
        todayStartIso,
        sharedSentLast24h,
        sharedDailyTierLimit,
        sharedDailyRemaining,
        sharedInstitutesCount,
        sharedSender,
        today: todayTotals,
        month: monthTotals,
        deliveryHealth: {
          sent: monthTotals.sent,
          failed: monthTotals.failed,
          deliveryRatePct,
        },
        dailySeries: dayKeys.map((k) => dailyMap.get(k)),
        topInstitutes,
        templateMix,
        optOutCount: optOutCountRes.count || 0,
      },
    });
  } catch (err) {
    reportFailure("admin.messaging_metrics.get", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export const GET = guardRoute("GET /api/admin/messaging-metrics", handleGET);
