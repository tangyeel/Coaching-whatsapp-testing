"use client";

import { ArrowUpRight, RefreshCw } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import { getPlanDetails } from "@/lib/plans";
import { formatCurrency } from "@/lib/money.mjs";
import { formatDate } from "@/lib/utils";

export default function AdminAnalyticsTab({
  analytics,
  loadingAnalytics,
  onReload,
  onOpenAudit,
  formatTimestamp,
}) {
  return (
    <section id="admin-tabpanel-analytics" className="space-y-4">
      <PageHeader
        eyebrow="Analytics"
        title="Analytics"
        sentence="Subscription distribution, zero-dispatch watchlist, and estimated unit economics."
        actions={
          <button
            type="button"
            onClick={onReload}
            disabled={loadingAnalytics}
            className="btn-secondary"
          >
            <RefreshCw
              className={`h-4 w-4 ${loadingAnalytics ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>Reload</span>
          </button>
        }
      />

      {loadingAnalytics && !analytics ? (
        <div className="panel p-8 text-center text-xs text-light-muted">
          Loading analytics ledger...
        </div>
      ) : analytics ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Plan Tier Distribution */}
          <div className="panel p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-light/10 pb-3">
              <div>
                <h3 className="text-sm font-medium text-light">Active Plan Distribution</h3>
                <p className="text-xs text-light-muted">
                  Yearly run-rate:{" "}
                  <span className="tnum font-semibold text-light">
                    ₹{(analytics.mrrINR || 0).toLocaleString("en-IN")}
                  </span>
                </p>
              </div>
              <span className="text-xs tnum text-light-muted">
                {analytics.activeInstitutes || 0} active
              </span>
            </div>

            <div className="space-y-3">
              {Object.entries(analytics.planCounts || {}).map(([tier, count]) => {
                const totalActive = Math.max(1, analytics.activeInstitutes || 1);
                const pct = Math.round((count / totalActive) * 100);
                const tierPrice = getPlanDetails(tier).price_inr || 0;
                return (
                  <div key={tier} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="capitalize font-medium text-light">
                        {tier}
                        {tierPrice > 0 && (
                          <span className="text-light-muted font-normal ml-1.5 tnum">
                            (₹{tierPrice.toLocaleString("en-IN")}/yr)
                          </span>
                        )}
                      </span>
                      <span className="tnum text-light-muted">
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full bg-surface-2 border border-light/10 rounded-full h-1.5 overflow-hidden">
                      <div
                        className="h-full w-full origin-left bg-accent transition-transform duration-150"
                        style={{ transform: `scaleX(${Math.max(0, Math.min(1, pct / 100))})` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Zero-Message / Dormant Watchlist */}
          <div className="panel p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-light/10 pb-3">
              <div>
                <h3 className="text-sm font-medium text-light">Zero-Dispatch Watchlist</h3>
                <p className="text-xs text-light-muted">
                  Active institutes with 0 WhatsApp credits used this cycle
                </p>
              </div>
              <span className="px-2 py-0.5 rounded-md bg-surface-2 text-light-muted border border-light-muted/20 text-xs tnum">
                {analytics.dormantCount || 0} flagged
              </span>
            </div>

            {!analytics.dormantInstitutes || analytics.dormantInstitutes.length === 0 ? (
              <div className="py-6 text-center text-xs text-light font-medium">
                Every active institute has used credits this cycle.
              </div>
            ) : (
              <div className="divide-y divide-light/10">
                {analytics.dormantInstitutes.map((inst) => (
                  <div
                    key={inst.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-light truncate">{inst.name}</div>
                      <div className="tnum text-[11px] text-light-muted">
                        {inst.slug} · {inst.tier || "starter"}
                      </div>
                    </div>
                    <span className="text-[11px] text-light-subtle tnum shrink-0">
                      Joined {formatDate(inst.created_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Per-Institute Revenue vs Cost & Net Margin */}
          <div className="panel p-5 space-y-4 lg:col-span-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-light/10 pb-3">
              <div>
                <h3 className="text-sm font-medium text-light">
                  Institute Economics: Revenue vs. Est. WhatsApp Cost
                </h3>
                <p className="text-xs text-light-muted">
                  Monthly collected subscription revenue minus estimated WhatsApp template spend
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs tnum">
                <span>
                  Rev:{" "}
                  <strong className="text-light">
                    {formatCurrency(analytics.totalRevenueThisMonthPaise || 0)}
                  </strong>
                </span>
                <span>
                  Est. Cost:{" "}
                  <strong className="text-danger">
                    {formatCurrency(analytics.totalCostPaise || 0)}
                  </strong>
                </span>
                <span>
                  Net Margin:{" "}
                  <strong className="text-light">
                    {formatCurrency(analytics.netMarginPaise || 0)}
                  </strong>
                </span>
              </div>
            </div>

            {/* Mobile Economics Cards */}
            <div className="space-y-2.5 md:hidden">
              {(analytics.perInstituteEconomics || []).map((row) => (
                <div
                  key={row.id}
                  className="rounded-[10px] border border-light/10 bg-deep p-3.5 space-y-2 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-light">{row.name}</div>
                      <div className="capitalize text-[11px] text-light-muted">
                        {row.plan_tier} · {row.provider}
                      </div>
                    </div>
                    <span
                      className={`tnum shrink-0 font-bold ${
                        row.netMarginPaise >= 0 ? "text-light" : "text-danger"
                      }`}
                    >
                      {formatCurrency(row.netMarginPaise)}
                    </span>
                  </div>
                  <div className="tnum text-[11px] text-light-muted">
                    {row.used.toLocaleString("en-IN")} / {row.limit.toLocaleString("en-IN")} used (
                    {row.remaining.toLocaleString("en-IN")} left)
                  </div>
                  <div className="flex items-center justify-between border-t border-light/10 pt-2 text-[11px] tnum">
                    <span className="text-light-muted">
                      Rev:{" "}
                      <strong className="text-light">
                        {formatCurrency(row.revenueThisMonthPaise)}
                      </strong>
                    </span>
                    <span className="text-light-muted">
                      Cost:{" "}
                      <strong className="text-danger">
                        {formatCurrency(row.estimatedCostPaise)}
                      </strong>
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="border-b border-light/10 text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                  <tr>
                    <th className="py-2 px-3">Institute</th>
                    <th className="py-2 px-3">Plan &amp; Gateway</th>
                    <th className="py-2 px-3 text-right">Used / Limit (Leftover)</th>
                    <th className="py-2 px-3 text-right">Revenue (Mo)</th>
                    <th className="py-2 px-3 text-right">Est. Cost</th>
                    <th className="py-2 px-3 text-right">Net Margin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light/10 text-[13px]">
                  {(analytics.perInstituteEconomics || []).map((row) => (
                    <tr key={row.id} className="hover:bg-surface-2/70">
                      <td className="py-2 px-3 font-medium text-light">{row.name}</td>
                      <td className="py-2 px-3 capitalize text-light-muted">
                        {row.plan_tier} · {row.provider}
                      </td>
                      <td className="py-2 px-3 text-right tnum text-light-muted">
                        {row.used.toLocaleString("en-IN")} / {row.limit.toLocaleString("en-IN")}{" "}
                        <span className="text-light">
                          ({row.remaining.toLocaleString("en-IN")} left)
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right tnum text-light">
                        {formatCurrency(row.revenueThisMonthPaise)}
                      </td>
                      <td className="py-2 px-3 text-right tnum text-danger">
                        {formatCurrency(row.estimatedCostPaise)}
                      </td>
                      <td
                        className={`py-2 px-3 text-right tnum font-semibold ${
                          row.netMarginPaise >= 0 ? "text-light" : "text-danger"
                        }`}
                      >
                        {formatCurrency(row.netMarginPaise)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Recent Audit Events Snapshot */}
          <div className="panel p-5 space-y-3 lg:col-span-2">
            <div className="flex items-center justify-between border-b border-light/10 pb-3">
              <h3 className="text-sm font-medium text-light">Recent Platform Events</h3>
              <button
                type="button"
                onClick={onOpenAudit}
                className="min-h-[44px] px-2 text-xs font-medium text-light hover:underline inline-flex items-center gap-1"
              >
                <span>Open Full Audit Log</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {!analytics.recentAuditEvents || analytics.recentAuditEvents.length === 0 ? (
              <div className="py-4 text-xs text-light-muted">
                No recent audit events logged yet.
              </div>
            ) : (
              <div className="divide-y divide-light/10">
                {analytics.recentAuditEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="tnum text-[11px] px-1.5 py-0.5 rounded-md bg-surface-2 border border-light/10 text-light shrink-0">
                        {ev.action}
                      </span>
                      <span className="text-light truncate">
                        {ev.entity_name || ev.entity_type || "System event"}
                      </span>
                      <span className="text-light-muted tnum text-[11px] truncate">
                        by {ev.actor_email}
                      </span>
                    </div>
                    <span className="text-[11px] tnum text-light-subtle shrink-0">
                      {formatTimestamp(ev.created_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="panel p-6 text-xs text-light-muted">Analytics data unavailable.</div>
      )}
    </section>
  );
}
