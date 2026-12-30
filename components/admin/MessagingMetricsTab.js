"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import {
  Activity,
  RefreshCw,
  Send,
  Search,
  ShieldCheck,
  ShieldOff,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  RotateCcw,
  Radio,
  IndianRupee,
} from "lucide-react";
import { toast } from "@/components/Toast";
import { formatCurrency } from "@/lib/money.mjs";
import { formatDate } from "@/lib/utils";

const TIER_OPTIONS = [250, 1000, 10000, 100000];
const TIER_STORAGE_KEY = "helion_shared_daily_tier_limit";

const TEMPLATE_LABELS = {
  attendance_absent: "Absent alerts",
  attendance_present: "Present alerts",
  attendance_summary: "Attendance summary",
  fee_reminder: "Fee reminders",
  fee_receipt: "Fee receipts",
  fee_invoice: "Fee invoices",
  marks_update: "Marks updates",
  broadcast: "Broadcasts",
  notification: "Notifications",
};

const TEMPLATE_COLORS = [
  "#21CF44",
  "#4AD991",
  "#8BE0A4",
  "#D4DF9E",
  "#E6B86A",
  "#899288",
];

function formatCompact(n) {
  const num = Number(n) || 0;
  if (num >= 100000) return `${(num / 100000).toFixed(1)}L`;
  if (num >= 1000) return `${(num / 1000).toFixed(1)}k`;
  return String(num);
}

function formatPaiseShort(paise) {
  const rupees = (Number(paise) || 0) / 100;
  if (rupees >= 1000) return `₹${(rupees / 1000).toFixed(1)}k`;
  if (rupees >= 10) return `₹${Math.round(rupees)}`;
  return `₹${rupees.toFixed(2)}`;
}

function RadialGauge({ used, limit }) {
  const safeLimit = Math.max(1, Number(limit) || 1000);
  const safeUsed = Math.max(0, Number(used) || 0);
  const pct = Math.min(100, Math.round((safeUsed / safeLimit) * 1000) / 10);
  const radius = 56;
  const stroke = 10;
  const circumference = Math.PI * radius; // semicircle
  const dashOffset = circumference - (circumference * Math.min(100, pct)) / 100;
  const color = pct >= 90 ? "#EF4444" : pct >= 70 ? "#F59E0B" : "#21CF44";

  return (
    <div className="relative flex flex-col items-center">
      <svg
        viewBox="0 0 144 82"
        className="w-full max-w-[172px] h-auto overflow-visible"
        role="img"
        aria-label={`Shared daily limit ${pct}% used`}
      >
        <path
          d="M 16 70 A 56 56 0 0 1 128 70"
          fill="none"
          stroke="rgba(249,249,239,0.12)"
          strokeWidth={stroke}
          strokeLinecap="round"
        />
        <path
          d="M 16 70 A 56 56 0 0 1 128 70"
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: "stroke-dashoffset 450ms ease, stroke 300ms ease" }}
        />
        <text
          x="72"
          y="58"
          textAnchor="middle"
          fill="#F9F9EF"
          fontSize="22"
          fontWeight="600"
          style={{ fontVariantNumeric: "tabular-nums" }}
        >
          {pct.toFixed(pct >= 10 || pct === 0 ? 0 : 1)}%
        </text>
        <text
          x="72"
          y="74"
          textAnchor="middle"
          fill="#ADB3A9"
          fontSize="9.5"
          letterSpacing="0.06em"
        >
          {safeUsed.toLocaleString("en-IN")} / {formatCompact(safeLimit)}
        </text>
      </svg>
    </div>
  );
}

function DeliveryDonut({ sent, failed, rate }) {
  const total = Math.max(0, (Number(sent) || 0) + (Number(failed) || 0));
  const r = 42;
  const c = 2 * Math.PI * r;
  const sentRatio = total > 0 ? sent / total : 1;
  const sentLen = c * sentRatio;
  const failedLen = c - sentLen;

  return (
    <div className="relative flex items-center justify-center w-[124px] h-[124px] shrink-0">
      <svg viewBox="0 0 112 112" className="w-full h-full -rotate-90" role="img" aria-label="Delivery health donut">
        <circle cx="56" cy="56" r={r} fill="none" stroke="rgba(249,249,239,0.08)" strokeWidth="11" />
        {total > 0 && (
          <>
            <circle
              cx="56"
              cy="56"
              r={r}
              fill="none"
              stroke="#21CF44"
              strokeWidth="11"
              strokeDasharray={`${sentLen} ${c}`}
              strokeLinecap="butt"
            />
            {failed > 0 && (
              <circle
                cx="56"
                cy="56"
                r={r}
                fill="none"
                stroke="#EF4444"
                strokeWidth="11"
                strokeDasharray={`${failedLen} ${c}`}
                strokeDashoffset={-sentLen}
                strokeLinecap="butt"
              />
            )}
          </>
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-lg font-semibold text-light tabular-nums">
          {rate === null ? "N/A" : `${rate.toFixed(1)}%`}
        </span>
        <span className="text-[10px] uppercase tracking-wider text-light-muted">Delivered</span>
      </div>
    </div>
  );
}

export default function MessagingMetricsTab() {
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [chartMode, setChartMode] = useState("messages"); // "messages" | "cost"
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const [tierLimit, setTierLimit] = useState(1000);

  // Test shared sender state
  const [testPhone, setTestPhone] = useState("");
  const [testTemplate, setTestTemplate] = useState("attendance_absent");
  const [sendingTest, setSendingTest] = useState(false);
  const [testResult, setTestResult] = useState(null);

  // Opt-out lookup state
  const [optOuts, setOptOuts] = useState([]);
  const [optOutQuery, setOptOutQuery] = useState("");
  const [loadingOptOuts, setLoadingOptOuts] = useState(false);
  const [clearingKey, setClearingKey] = useState(null);

  // Template Health & Send-All-to-Verified-Admin state
  const [tplHealth, setTplHealth] = useState(null);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [selectedAdminNumId, setSelectedAdminNumId] = useState("");
  const [includeBroadcastTpl, setIncludeBroadcastTpl] = useState(false);
  const [sendingAllTemplates, setSendingAllTemplates] = useState(false);
  const [sendAllResult, setSendAllResult] = useState(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(TIER_STORAGE_KEY);
      if (saved) {
        const parsed = Number(saved);
        if (TIER_OPTIONS.includes(parsed)) setTierLimit(parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const fetchMetrics = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/messaging-metrics");
      const json = await res.json();
      if (!json.success) {
        setError(json.error || "Failed to load messaging metrics");
      } else {
        setMetrics(json.metrics);
        try {
          if (!window.localStorage.getItem(TIER_STORAGE_KEY) && json.metrics?.sharedDailyTierLimit) {
            setTierLimit(json.metrics.sharedDailyTierLimit);
          }
        } catch {
          // ignore
        }
      }
    } catch (err) {
      setError(err.message || "Network error loading metrics");
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchOptOuts = useCallback(async (q = "") => {
    setLoadingOptOuts(true);
    try {
      const params = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : "";
      const res = await fetch(`/api/admin/opt-outs${params}`);
      const json = await res.json();
      if (json.success) {
        setOptOuts(json.optOuts || []);
      } else {
        toast.error(json.error || "Could not load opt-out list");
      }
    } catch (err) {
      toast.error(err.message || "Could not load opt-out list");
    } finally {
      setLoadingOptOuts(false);
    }
  }, []);

  const fetchTemplateHealth = useCallback(async () => {
    setCheckingHealth(true);
    try {
      const res = await fetch("/api/admin/template-health");
      const json = await res.json();
      if (json.success) {
        setTplHealth(json);
        const list = json.verifiedAdminNumbers || [];
        if (list.length > 0) {
          setSelectedAdminNumId((prev) => (prev && list.some((n) => n.id === prev) ? prev : list[0].id));
        }
      } else {
        toast.error(json.error || "Could not check templates");
      }
    } catch (err) {
      toast.error(err.message || "Could not check templates");
    } finally {
      setCheckingHealth(false);
    }
  }, []);

  async function handleSendAllTemplates() {
    setSendingAllTemplates(true);
    setSendAllResult(null);
    try {
      const res = await fetch("/api/admin/template-health", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          admin_number_id: selectedAdminNumId || undefined,
          include_broadcast: includeBroadcastTpl,
        }),
      });
      const json = await res.json();
      setSendAllResult(json);
      if (json.success) {
        toast.success(`Sent ${json.sentCount} template(s), ${json.failedCount} failed`);
      } else {
        toast.error(json.error || "Failed to send template health check");
      }
    } catch (err) {
      const fallback = { success: false, error: err.message || "Network error" };
      setSendAllResult(fallback);
      toast.error(fallback.error);
    } finally {
      setSendingAllTemplates(false);
    }
  }

  useEffect(() => {
    fetchMetrics();
    fetchOptOuts("");
    fetchTemplateHealth();
  }, [fetchMetrics, fetchOptOuts, fetchTemplateHealth]);

  function handleTierChange(nextTier) {
    setTierLimit(nextTier);
    try {
      window.localStorage.setItem(TIER_STORAGE_KEY, String(nextTier));
    } catch {
      // ignore
    }
  }

  async function handleSendSharedTest(e) {
    e.preventDefault();
    if (!testPhone.trim()) {
      toast.error("Enter a recipient phone number");
      return;
    }
    setSendingTest(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/admin/whatsapp-test-shared", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          test_to_phone: testPhone.trim(),
          template_name: testTemplate,
        }),
      });
      const json = await res.json();
      setTestResult(json);
      if (json.success) {
        toast.success(`Test sent via shared sender (${json.recipient})`);
      } else {
        toast.error(json.error || "Shared sender test failed");
      }
    } catch (err) {
      const fallback = { success: false, error: err.message || "Network error" };
      setTestResult(fallback);
      toast.error(fallback.error);
    } finally {
      setSendingTest(false);
    }
  }

  async function handleClearOptOut(row) {
    const key = `${row.scope_key}:${row.phone_tail}`;
    setClearingKey(key);
    try {
      const res = await fetch("/api/admin/opt-outs", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope_key: row.scope_key,
          phone_tail: row.phone_tail,
        }),
      });
      const json = await res.json();
      if (json.success) {
        toast.success(`Re-enabled WhatsApp for ***${row.phone_tail.slice(-4)}`);
        setOptOuts((prev) => prev.filter((item) => `${item.scope_key}:${item.phone_tail}` !== key));
        setMetrics((prev) =>
          prev ? { ...prev, optOutCount: Math.max(0, (prev.optOutCount || 0) - 1) } : prev
        );
      } else {
        toast.error(json.error || "Could not re-enable number");
      }
    } catch (err) {
      toast.error(err.message || "Could not re-enable number");
    } finally {
      setClearingKey(null);
    }
  }

  const dailySeries = useMemo(() => metrics?.dailySeries || [], [metrics]);
  const chartMax = useMemo(() => {
    if (dailySeries.length === 0) return 1;
    if (chartMode === "cost") {
      return Math.max(100, ...dailySeries.map((d) => d.costPaise));
    }
    return Math.max(10, ...dailySeries.map((d) => d.sent + d.failed));
  }, [dailySeries, chartMode]);

  const totalTemplateSent = useMemo(() => {
    const list = metrics?.templateMix || [];
    return list.reduce((sum, t) => sum + (Number(t.sent) || 0), 0);
  }, [metrics]);

  const sharedSent24h = metrics?.sharedSentLast24h || 0;
  const sharedRemaining = Math.max(0, tierLimit - sharedSent24h);
  const activeBar = hoveredIdx !== null ? dailySeries[hoveredIdx] : dailySeries[dailySeries.length - 1];

  const todaySent = metrics?.today?.sent || 0;
  const todayFailed = metrics?.today?.failed || 0;
  const todayCostPaise = metrics?.today?.costPaise || 0;
  const monthSent = metrics?.month?.sent || 0;
  const monthCostPaise = metrics?.month?.costPaise || 0;
  const monthRevPaise = metrics?.month?.revenuePaise || 0;
  const grossMarginPct = metrics?.month?.grossMarginPct;
  const maxInstCost = Math.max(
    1,
    ...(metrics?.topInstitutes || []).map((i) => Math.max(i.monthCostPaise || 0, i.monthSent || 0))
  );

  return (
    <div className="space-y-6">
      {metrics?.dispatch && <div className="panel p-4 text-sm">
        {metrics.dispatch.pending ?? "Unknown"} pending · {metrics.dispatch.held ?? "Unknown"} held for provider review
        {metrics.dispatch.oldest && <p>Earliest scheduled attempt {new Date(metrics.dispatch.oldest).toLocaleString()}</p>}
        <details className="my-2"><summary>Institute dispatch controls</summary>
          {metrics.dispatch.institutes?.map(org=><div className="flex justify-between gap-3 py-2" key={org.id}>
            <span>{org.name} · Last completed fee scan {org.scan ? new Date(org.scan).toLocaleString() : "unavailable"}</span>
            <button className="btn-secondary" onClick={async ()=>{
              try {
                const response=await fetch("/api/admin/institutes",{method:"PATCH",headers:{"Content-Type":"application/json"},
                  body:JSON.stringify({id:org.id,dispatch_paused:!org.paused})});
                if (!response.ok) throw new Error("Could not change dispatch state");
                await fetchMetrics();
              } catch(error) {toast.error(error.message);}
            }}>{org.paused?"Resume":"Pause"}</button>
          </div>)}
        </details>
        <p>Worker last seen {metrics.dispatch.heartbeat ? new Date(metrics.dispatch.heartbeat).toLocaleString() : "No heartbeat"}</p>
      </div>}
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-light flex items-center gap-2">
            <Activity className="w-5 h-5 text-accent" />
            <span>Messaging &amp; Cost Telemetry</span>
          </h2>
          <p className="text-xs text-light-muted mt-0.5">
            Live shared-sender daily limit, IST spend, 14-day traffic, and opt-out controls
            {metrics?.asOfIstDate ? ` (as of ${metrics.asOfIstDate} IST)` : ""}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            fetchMetrics();
            fetchOptOuts(optOutQuery);
          }}
          disabled={loading}
          className="min-h-[44px] px-4 rounded-xl bg-surface-1 border border-light/10 hover:border-light/25 text-sm font-medium text-light inline-flex items-center justify-center gap-2 shrink-0 disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh data</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-4 flex items-center gap-3 text-sm text-red-200">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
          <span>{error}</span>
        </div>
      )}

      {/* Row 1: 4 Hero KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Shared Daily Tier Gauge */}
        <div className="rounded-2xl bg-surface-1 border border-light/10 p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-light-muted">
                Shared Daily Limit (24h)
              </p>
              <p className="text-xs text-light-subtle mt-1">
                {sharedRemaining.toLocaleString("en-IN")} left of {tierLimit.toLocaleString("en-IN")}
              </p>
            </div>
            <Radio className="w-4 h-4 text-accent shrink-0" />
          </div>

          <div className="my-2">
            <RadialGauge used={sharedSent24h} limit={tierLimit} />
          </div>

          <div className="flex items-center justify-between gap-1 pt-2 border-t border-light/10">
            <span className="text-[10px] uppercase tracking-wider text-light-subtle">Tier</span>
            <div className="flex items-center gap-1">
              {TIER_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => handleTierChange(opt)}
                  className={`min-h-[30px] px-2 rounded-lg text-[11px] font-medium tabular-nums border ${
                    tierLimit === opt
                      ? "bg-accent/15 border-accent/50 text-accent"
                      : "bg-surface-2 border-light/10 text-light-muted hover:text-light"
                  }`}
                >
                  {formatCompact(opt)}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Card 2: Cost Today (IST) */}
        <div className="rounded-2xl bg-surface-1 border border-light/10 p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-light-muted">
              Cost Incurred Today (IST)
            </p>
            <IndianRupee className="w-4 h-4 text-accent shrink-0" />
          </div>
          <div className="my-3">
            <p className="text-3xl font-semibold text-light tabular-nums tracking-tight">
              {loading && !metrics ? "..." : formatCurrency(todayCostPaise)}
            </p>
            <p className="text-xs text-light-muted mt-1.5 tabular-nums">
              {todaySent.toLocaleString("en-IN")} sent
              {todayFailed > 0 ? (
                <span className="text-red-400"> · {todayFailed.toLocaleString("en-IN")} failed</span>
              ) : (
                " · 0 failed"
              )}
            </p>
          </div>
          <div className="pt-2 border-t border-light/10 flex items-center justify-between text-xs text-light-subtle">
            <span>Avg / sent msg</span>
            <span className="text-light tabular-nums font-medium">
              {todaySent > 0 ? formatCurrency(Math.round(todayCostPaise / todaySent)) : "₹0.00"}
            </span>
          </div>
        </div>

        {/* Card 3: Cost This Month */}
        <div className="rounded-2xl bg-surface-1 border border-light/10 p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-light-muted">
              Cost This Month
            </p>
            <Activity className="w-4 h-4 text-light-muted shrink-0" />
          </div>
          <div className="my-3">
            <p className="text-3xl font-semibold text-light tabular-nums tracking-tight">
              {loading && !metrics ? "..." : formatCurrency(monthCostPaise)}
            </p>
            <p className="text-xs text-light-muted mt-1.5 tabular-nums">
              {monthSent.toLocaleString("en-IN")} delivered messages
            </p>
          </div>
          <div className="pt-2 border-t border-light/10 flex items-center justify-between text-xs text-light-subtle">
            <span>Shared institutes</span>
            <span className="text-light tabular-nums font-medium">
              {metrics?.sharedInstitutesCount ?? 0} active
            </span>
          </div>
        </div>

        {/* Card 4: Gross Margin & Delivery Rate */}
        <div className="rounded-2xl bg-surface-1 border border-light/10 p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-light-muted">
              Gross Margin &amp; Health
            </p>
            <TrendingUp className="w-4 h-4 text-accent shrink-0" />
          </div>
          <div className="my-3">
            <p className="text-3xl font-semibold text-accent tabular-nums tracking-tight">
              {grossMarginPct === null || grossMarginPct === undefined
                ? "N/A"
                : `${grossMarginPct.toFixed(1)}%`}
            </p>
            <p className="text-xs text-light-muted mt-1.5 tabular-nums">
              Revenue {formatCurrency(monthRevPaise)} vs spend {formatCurrency(monthCostPaise)}
            </p>
          </div>
          <div className="pt-2 border-t border-light/10 flex items-center justify-between text-xs text-light-subtle">
            <span>Opted-out numbers</span>
            <span className="text-amber-300 tabular-nums font-medium">
              {metrics?.optOutCount ?? 0} paused
            </span>
          </div>
        </div>
      </div>

      {/* Row 2: 14-Day Interactive SVG Bar Chart */}
      <div className="rounded-2xl bg-surface-1 border border-light/10 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
          <div>
            <h3 className="text-sm font-semibold text-light">14-Day Messaging Traffic</h3>
            <p className="text-xs text-light-muted mt-0.5 tabular-nums">
              {activeBar ? (
                <>
                  <span className="text-light font-medium">{activeBar.label}</span>
                  {`: ${activeBar.sent.toLocaleString("en-IN")} sent`}
                  {activeBar.failed > 0 ? `, ${activeBar.failed.toLocaleString("en-IN")} failed` : ""}
                  {` (${formatCurrency(activeBar.costPaise)})`}
                </>
              ) : (
                "Hover or focus a day to inspect exact volume and spend."
              )}
            </p>
          </div>
          <div className="inline-flex rounded-xl bg-surface-2 border border-light/10 p-1 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setChartMode("messages")}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-medium ${
                chartMode === "messages" ? "bg-accent text-deep" : "text-light-muted hover:text-light"
              }`}
            >
              Messages
            </button>
            <button
              type="button"
              onClick={() => setChartMode("cost")}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-medium ${
                chartMode === "cost" ? "bg-accent text-deep" : "text-light-muted hover:text-light"
              }`}
            >
              Cost (₹)
            </button>
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox="0 0 700 220"
            className="w-full min-w-[540px] h-[220px]"
            role="img"
            aria-label="14-day messaging bar chart"
          >
            {/* Horizontal grid lines */}
            {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
              const y = 180 - ratio * 150;
              const labelVal = chartMax * ratio;
              return (
                <g key={ratio}>
                  <line
                    x1="48"
                    x2="690"
                    y1={y}
                    y2={y}
                    stroke="rgba(249,249,239,0.08)"
                    strokeDasharray={ratio === 0 ? "none" : "3 4"}
                  />
                  <text
                    x="42"
                    y={y + 3}
                    textAnchor="end"
                    fill="#899288"
                    fontSize="10"
                    style={{ fontVariantNumeric: "tabular-nums" }}
                  >
                    {chartMode === "cost"
                      ? formatPaiseShort(labelVal)
                      : formatCompact(Math.round(labelVal))}
                  </text>
                </g>
              );
            })}

            {/* Bars */}
            {dailySeries.map((day, idx) => {
              const slotW = (690 - 56) / Math.max(1, dailySeries.length);
              const barW = Math.min(28, slotW * 0.62);
              const x = 56 + idx * slotW + (slotW - barW) / 2;
              const isActive = hoveredIdx === idx;

              if (chartMode === "cost") {
                const h = Math.max(day.costPaise > 0 ? 3 : 0, (day.costPaise / chartMax) * 150);
                const y = 180 - h;
                return (
                  <g
                    key={day.date}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-pointer"
                  >
                    <rect x={x - 6} y={24} width={barW + 12} height={170} fill="transparent" />
                    <rect
                      x={x}
                      y={y}
                      width={barW}
                      height={h}
                      rx="5"
                      fill={isActive ? "#38E65B" : "#21CF44"}
                      fillOpacity={hoveredIdx === null || isActive ? 0.92 : 0.45}
                    />
                    <text
                      x={x + barW / 2}
                      y={198}
                      textAnchor="middle"
                      fill={isActive ? "#F9F9EF" : "#899288"}
                      fontSize="9.5"
                    >
                      {idx % 2 === 0 || isActive ? day.label.split(" ")[0] : ""}
                    </text>
                  </g>
                );
              }

              const sentH = Math.max(day.sent > 0 ? 3 : 0, (day.sent / chartMax) * 150);
              const failH = Math.max(day.failed > 0 ? 2 : 0, (day.failed / chartMax) * 150);
              const sentY = 180 - sentH;
              const failY = sentY - failH;

              return (
                <g
                  key={day.date}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className="cursor-pointer"
                >
                  <rect x={x - 6} y={24} width={barW + 12} height={170} fill="transparent" />
                  {day.sent > 0 && (
                    <rect
                      x={x}
                      y={sentY}
                      width={barW}
                      height={sentH}
                      rx={day.failed > 0 ? "2" : "5"}
                      fill={isActive ? "#38E65B" : "#21CF44"}
                      fillOpacity={hoveredIdx === null || isActive ? 0.92 : 0.45}
                    />
                  )}
                  {day.failed > 0 && (
                    <rect
                      x={x}
                      y={failY}
                      width={barW}
                      height={failH}
                      rx="2"
                      fill="#EF4444"
                      fillOpacity={hoveredIdx === null || isActive ? 0.9 : 0.45}
                    />
                  )}
                  {day.sent === 0 && day.failed === 0 && (
                    <rect x={x} y={178} width={barW} height={2} rx="1" fill="rgba(249,249,239,0.12)" />
                  )}
                  <text
                    x={x + barW / 2}
                    y={198}
                    textAnchor="middle"
                    fill={isActive ? "#F9F9EF" : "#899288"}
                    fontSize="9.5"
                  >
                    {idx % 2 === 0 || isActive ? day.label.split(" ")[0] : ""}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
        <div className="flex items-center gap-4 mt-2 text-[11px] text-light-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-accent inline-block" />
            {chartMode === "cost" ? "Estimated spend (₹)" : "Sent"}
          </span>
          {chartMode === "messages" && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-red-500 inline-block" />
              Failed
            </span>
          )}
        </div>
      </div>

      {/* Row 3: Top Institutes + Delivery Health & Template Mix */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Top Institutes */}
        <div className="rounded-2xl bg-surface-1 border border-light/10 p-5">
          <h3 className="text-sm font-semibold text-light mb-1">Top Institutes (This Month)</h3>
          <p className="text-xs text-light-muted mb-4">Ranked by WhatsApp spend and sent volume.</p>

          {(metrics?.topInstitutes || []).length === 0 ? (
            <p className="text-xs text-light-subtle py-8 text-center">No institutes found.</p>
          ) : (
            <div className="space-y-3">
              {(metrics?.topInstitutes || []).map((inst) => {
                const metricBasis = inst.monthCostPaise || inst.monthSent || 0;
                const widthPct = Math.max(metricBasis > 0 ? 4 : 0, Math.round((metricBasis / maxInstCost) * 100));
                return (
                  <div key={inst.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-light font-medium truncate">{inst.name}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-medium border shrink-0 ${
                            inst.senderMode === "shared"
                              ? "bg-accent/10 border-accent/25 text-accent"
                              : "bg-surface-2 border-light/15 text-light-muted"
                          }`}
                        >
                          {inst.senderMode === "shared" ? "Shared" : "Own"}
                        </span>
                      </div>
                      <span className="text-light tabular-nums shrink-0 font-medium">
                        {formatCurrency(inst.monthCostPaise)}
                        <span className="text-light-subtle font-normal">
                          {" "}
                          ({inst.monthSent.toLocaleString("en-IN")} msg)
                        </span>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-surface-2 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-accent"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-light-subtle tabular-nums">
                      <span>Today: {inst.todaySent} sent</span>
                      <span>
                        Plan quota: {inst.used.toLocaleString("en-IN")} / {inst.limit.toLocaleString("en-IN")} ({inst.usedPct}%)
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Delivery Health & Template Mix */}
        <div className="rounded-2xl bg-surface-1 border border-light/10 p-5 flex flex-col">
          <h3 className="text-sm font-semibold text-light mb-1">Delivery Health &amp; Template Mix</h3>
          <p className="text-xs text-light-muted mb-4">Month-to-date delivery rate and message categories.</p>

          <div className="flex flex-col sm:flex-row items-center gap-5 flex-1">
            <DeliveryDonut
              sent={metrics?.deliveryHealth?.sent || 0}
              failed={metrics?.deliveryHealth?.failed || 0}
              rate={metrics?.deliveryHealth?.deliveryRatePct ?? null}
            />

            <div className="flex-1 w-full space-y-2.5">
              {(metrics?.templateMix || []).length === 0 ? (
                <p className="text-xs text-light-subtle text-center sm:text-left py-4">
                  No template traffic recorded this month yet.
                </p>
              ) : (
                (metrics?.templateMix || []).slice(0, 6).map((t, idx) => {
                  const pct =
                    totalTemplateSent > 0
                      ? Math.round((t.sent / totalTemplateSent) * 100)
                      : 0;
                  const barColor = TEMPLATE_COLORS[idx % TEMPLATE_COLORS.length];
                  return (
                    <div key={t.templateKey} className="space-y-1">
                      <div className="flex items-center justify-between text-xs gap-2">
                        <span className="text-light truncate flex items-center gap-2">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: barColor }}
                          />
                          {TEMPLATE_LABELS[t.templateKey] || t.templateKey}
                        </span>
                        <span className="text-light-muted tabular-nums shrink-0">
                          {t.sent.toLocaleString("en-IN")} ({pct}%) · {formatCurrency(t.costPaise)}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-surface-2 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${Math.max(pct > 0 ? 3 : 0, pct)}%`, backgroundColor: barColor }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Row 4: Test Shared Sender + Opt-Out Lookup */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Test Shared Sender */}
        <div className="rounded-2xl bg-surface-1 border border-light/10 p-5">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-light flex items-center gap-2">
                <Send className="w-4 h-4 text-accent" />
                <span>Test Shared Sender</span>
              </h3>
              <p className="text-xs text-light-muted mt-0.5">
                Tests platform Meta env credentials directly without charging any institute quota.
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-medium border shrink-0 ${
                metrics?.sharedSender?.configured
                  ? "bg-accent/10 border-accent/30 text-accent"
                  : "bg-amber-500/10 border-amber-500/30 text-amber-300"
              }`}
            >
              {metrics?.sharedSender?.configured ? "Configured" : "Not configured"}
            </span>
          </div>

          <div className="rounded-xl bg-surface-2 border border-light/10 px-3.5 py-2.5 mb-4 text-xs text-light-muted flex flex-wrap items-center justify-between gap-2">
            <span>
              Sender: <strong className="text-light">{metrics?.sharedSender?.label || "Shared Number"}</strong>
            </span>
            <span className="tabular-nums">
              Lang:{" "}
              <strong className="text-light">
                {metrics?.sharedSender?.language || "en"}
              </strong>
            </span>
            <span className="tabular-nums">
              Phone ID:{" "}
              <strong className="text-light">
                {metrics?.sharedSender?.phoneNumberIdMasked || "missing"}
              </strong>
            </span>
          </div>

          <form onSubmit={handleSendSharedTest} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-light-muted mb-1">
                  Test Recipient Phone
                </label>
                <input
                  type="tel"
                  value={testPhone}
                  onChange={(e) => setTestPhone(e.target.value)}
                  placeholder="9876543210"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-deep border border-light/15 text-sm text-light placeholder:text-light-subtle focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-light-muted mb-1">
                  Template
                </label>
                <select
                  value={testTemplate}
                  onChange={(e) => setTestTemplate(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-deep border border-light/15 text-sm text-light focus:outline-none focus:border-accent"
                >
                  <option value="attendance_absent">attendance_absent</option>
                  <option value="attendance_present">attendance_present</option>
                  <option value="fee_reminder">fee_reminder</option>
                  <option value="marks_update">marks_update</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={sendingTest}
              className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-accent text-deep text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>{sendingTest ? "Sending test..." : "Send Test Message"}</span>
            </button>
          </form>

          {testResult && (
            <div
              className={`mt-4 rounded-xl border p-3.5 text-xs ${
                testResult.success
                  ? "bg-accent/10 border-accent/30 text-light"
                  : "bg-red-500/10 border-red-500/30 text-red-200"
              }`}
            >
              <div className="flex items-start gap-2">
                {testResult.success ? (
                  <CheckCircle2 className="w-4 h-4 text-accent shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1 min-w-0 break-all">
                  <p className="font-medium">
                    {testResult.success ? "Accepted by Meta Cloud API" : "Send failed"}
                  </p>
                  {testResult.success ? (
                    <p className="text-light-muted tabular-nums">
                      Message ID: {testResult.messageId || "none"} · To: {testResult.recipient}
                    </p>
                  ) : (
                    <p>{testResult.error}</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Opt-Out Lookup */}
        <div className="rounded-2xl bg-surface-1 border border-light/10 p-5 flex flex-col">
          <div className="flex items-start justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-light flex items-center gap-2">
                <ShieldOff className="w-4 h-4 text-amber-300" />
                <span>Opt-Out Lookup (STOP)</span>
              </h3>
              <p className="text-xs text-light-muted mt-0.5">
                Parents who replied STOP are paused automatically. Re-enable only after consent.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-surface-2 border border-light/10 text-light tabular-nums shrink-0">
              {optOuts.length} shown
            </span>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              fetchOptOuts(optOutQuery);
            }}
            className="flex gap-2 mb-4"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-light-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={optOutQuery}
                onChange={(e) => setOptOutQuery(e.target.value)}
                placeholder="Search last digits of phone..."
                className="w-full min-h-[44px] pl-9 pr-3 rounded-xl bg-deep border border-light/15 text-sm text-light placeholder:text-light-subtle focus:outline-none focus:border-accent"
              />
            </div>
            <button
              type="submit"
              disabled={loadingOptOuts}
              className="min-h-[44px] px-4 rounded-xl bg-surface-2 border border-light/15 text-xs font-medium text-light hover:border-light/30 shrink-0 disabled:opacity-50"
            >
              Search
            </button>
          </form>

          <div className="flex-1 max-h-[260px] overflow-y-auto space-y-2 pr-1">
            {loadingOptOuts ? (
              <p className="text-xs text-light-subtle py-8 text-center">Loading opt-out list...</p>
            ) : optOuts.length === 0 ? (
              <div className="py-8 text-center space-y-1">
                <ShieldCheck className="w-6 h-6 text-accent mx-auto opacity-75" />
                <p className="text-xs text-light-muted">No opted-out numbers found.</p>
              </div>
            ) : (
              optOuts.map((row) => {
                const key = `${row.scope_key}:${row.phone_tail}`;
                const busy = clearingKey === key;
                return (
                  <div
                    key={key}
                    className="rounded-xl bg-surface-2 border border-light/10 px-3.5 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-light tabular-nums">
                        +91 {row.phone_tail}
                      </p>
                      <p className="text-[11px] text-light-muted truncate">
                        {row.scope_label} · {row.reason || "STOP"} ·{" "}
                        {row.opted_out_at ? formatDate(row.opted_out_at) : "unknown date"}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleClearOptOut(row)}
                      className="min-h-[38px] px-3 rounded-lg bg-accent/15 border border-accent/35 text-xs font-medium text-accent inline-flex items-center gap-1.5 shrink-0 hover:bg-accent/25 disabled:opacity-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{busy ? "Enabling..." : "Re-enable"}</span>
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Row 5: Template Health Check & Send All Templates to Verified Global Admin */}
      <div className="rounded-2xl bg-surface-1 border border-light/10 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-light flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-accent" />
              <span>Template Health &amp; Language Check</span>
            </h3>
            <p className="text-xs text-light-muted mt-0.5">
              Compares required templates against Meta WABA using{" "}
              <strong className="text-light">
                META_TEMPLATE_LANGUAGE={tplHealth?.configuredLanguage || metrics?.sharedSender?.language || "en"}
              </strong>
              , and lets you send every template to your verified Global Admin number.
            </p>
          </div>
          <button
            type="button"
            onClick={fetchTemplateHealth}
            disabled={checkingHealth}
            className="min-h-[44px] px-4 rounded-xl bg-surface-2 border border-light/15 text-xs font-semibold text-light inline-flex items-center justify-center gap-2 hover:border-light/30 shrink-0 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingHealth ? "animate-spin" : ""}`} />
            <span>{checkingHealth ? "Checking..." : "Check Templates"}</span>
          </button>
        </div>

        {tplHealth?.metaError && (
          <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 text-xs text-amber-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
            <span>Meta check note: {tplHealth.metaError}</span>
          </div>
        )}

        {tplHealth?.summary?.mismatches > 0 && (
          <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-xs text-red-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
            <span>
              Language mismatch detected on {tplHealth.summary.mismatches} template(s). Meta rejects sends with error 132001 when the template language differs from META_TEMPLATE_LANGUAGE ({tplHealth.configuredLanguage}).
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
          {(tplHealth?.templates || []).map((tpl) => {
            const badgeMap = {
              healthy: "bg-accent/15 border-accent/35 text-accent",
              language_mismatch: "bg-red-500/15 border-red-500/35 text-red-300",
              pending_or_rejected: "bg-amber-500/15 border-amber-500/35 text-amber-300",
              missing: "bg-red-500/10 border-red-500/25 text-red-300",
              unknown: "bg-surface-2 border-light/15 text-light-muted",
            };
            const labelMap = {
              healthy: "Ready",
              language_mismatch: "Lang mismatch",
              pending_or_rejected: tpl.metaStatus || "Pending",
              missing: "Missing",
              unknown: "Unchecked",
            };
            return (
              <div
                key={tpl.name}
                className="rounded-xl bg-surface-2 border border-light/10 p-3 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-light truncate">{tpl.name}</p>
                    <p className="text-[11px] text-light-subtle truncate">
                      {tpl.label}
                      {tpl.optional ? " (optional)" : ""}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${
                      badgeMap[tpl.health] || badgeMap.unknown
                    }`}
                  >
                    {labelMap[tpl.health] || "Unchecked"}
                  </span>
                </div>
                {tpl.metaLanguage && (
                  <p className="text-[11px] text-light-muted tabular-nums">
                    Meta: {tpl.metaStatus} ({tpl.metaLanguage})
                  </p>
                )}
                {tpl.fixHint && (
                  <p className="text-[11px] leading-snug text-amber-200">{tpl.fixHint}</p>
                )}
              </div>
            );
          })}
        </div>

        <div className="border-t border-light/10 pt-4 flex flex-col lg:flex-row lg:items-end gap-3 justify-between">
          <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl">
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-light-muted mb-1">
                Verified Global Admin Number
              </label>
              {(tplHealth?.verifiedAdminNumbers || []).length === 0 ? (
                <p className="text-xs text-amber-200 min-h-[44px] flex items-center rounded-xl bg-amber-500/10 border border-amber-500/25 px-3">
                  Add a verified number in the Operator Bot tab first.
                </p>
              ) : (
                <select
                  value={selectedAdminNumId}
                  onChange={(e) => setSelectedAdminNumId(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-deep border border-light/15 text-sm text-light focus:outline-none focus:border-accent"
                >
                  {(tplHealth?.verifiedAdminNumbers || []).map((num) => (
                    <option key={num.id} value={num.id}>
                      {num.label ? `${num.label} (+91 ${num.phone})` : `+91 ${num.phone}`}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <label className="flex items-center gap-2.5 min-h-[44px] sm:mt-5 px-3 rounded-xl bg-surface-2 border border-light/10 cursor-pointer text-xs text-light">
              <input
                type="checkbox"
                checked={includeBroadcastTpl}
                onChange={(e) => setIncludeBroadcastTpl(e.target.checked)}
                className="w-4 h-4 accent-[#21CF44]"
              />
              <span>Include broadcast (test_message)</span>
            </label>
          </div>

          <button
            type="button"
            disabled={
              sendingAllTemplates ||
              (tplHealth?.verifiedAdminNumbers || []).length === 0
            }
            onClick={handleSendAllTemplates}
            className="min-h-[44px] px-5 rounded-xl bg-accent text-deep text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-50 shrink-0"
          >
            <Send className="w-4 h-4" />
            <span>
              {sendingAllTemplates
                ? "Sending all templates..."
                : `Send All Templates (${includeBroadcastTpl ? 7 : 6})`}
            </span>
          </button>
        </div>

        {sendAllResult && (
          <div className="rounded-xl bg-deep border border-light/10 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-light">
                {sendAllResult.success
                  ? `Dispatched to ${sendAllResult.recipientLabel ? `${sendAllResult.recipientLabel} ` : ""}(${sendAllResult.recipient})`
                  : "Template test failed"}
              </span>
              {sendAllResult.success && (
                <span className="tabular-nums text-light-muted">
                  <strong className="text-accent">{sendAllResult.sentCount} sent</strong>
                  {sendAllResult.failedCount > 0 ? (
                    <span className="text-red-400"> · {sendAllResult.failedCount} failed</span>
                  ) : null}
                  {` · lang ${sendAllResult.configuredLanguage}`}
                </span>
              )}
            </div>

            {!sendAllResult.success && (
              <p className="text-xs text-red-300">{sendAllResult.error}</p>
            )}

            {Array.isArray(sendAllResult.results) && sendAllResult.results.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {sendAllResult.results.map((r) => (
                  <div
                    key={r.name}
                    className={`rounded-lg border px-3 py-2 text-xs flex items-start justify-between gap-2 ${
                      r.status === "sent"
                        ? "bg-accent/10 border-accent/25 text-light"
                        : "bg-red-500/10 border-red-500/25 text-red-200"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-semibold truncate">{r.name}</p>
                      <p className="text-[11px] opacity-80 break-all">
                        {r.status === "sent"
                          ? `ID: ${r.messageId || "accepted"}`
                          : `${r.metaCode ? `[${r.metaCode}] ` : ""}${r.error || "Failed"}`}
                      </p>
                    </div>
                    <span className="uppercase text-[10px] font-bold shrink-0">
                      {r.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
