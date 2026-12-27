"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertCircle,
  Eye,
  Layers,
  MessageCircle,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import useDialogKeys from "@/components/ui/useDialogKeys";
import { formatCurrency } from "@/lib/money.mjs";
import { formatDate } from "@/lib/utils";

export default function InspectInstituteDrawer({ institute, onClose }) {
  const [snapshot, setSnapshot] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useDialogKeys(Boolean(institute), onClose);

  const loadSnapshot = useCallback(async () => {
    if (!institute?.id) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/institutes/${institute.id}/inspect`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setError(json.error || "Could not load institute snapshot");
      } else {
        setSnapshot(json.snapshot);
      }
    } catch (err) {
      setError(err.message || "Network error loading snapshot");
    } finally {
      setLoading(false);
    }
  }, [institute?.id]);

  useEffect(() => {
    if (institute?.id) {
      setSnapshot(null);
      loadSnapshot();
    }
  }, [institute?.id, loadSnapshot]);

  if (!institute || typeof document === "undefined") return null;

  const inst = snapshot?.institute || institute;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="inspect-drawer-title"
      className="fixed inset-0 z-[150] flex justify-end bg-deep/80 modal-fade"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="flex h-full w-full max-w-2xl flex-col border-l border-light/15 bg-surface-1 shadow-modal">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-light/10 bg-deep px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Eye className="h-4 w-4 text-accent shrink-0" aria-hidden="true" />
              <h2 id="inspect-drawer-title" className="truncate text-lg font-extrabold text-light">
                {inst.name}
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-light-muted tnum">
              {inst.slug} · {inst.plan_tier || "starter"} ·{" "}
              {inst.provider || (inst.senderMode === "shared" ? "shared" : "custom")}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={loadSnapshot}
              disabled={loading}
              aria-label="Refresh snapshot"
              className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-light/15 bg-surface-1 text-light hover:bg-surface-2 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close inspect drawer"
              className="inline-flex h-11 w-11 items-center justify-center rounded-md text-light-muted hover:bg-surface-2 hover:text-light"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Read-only notice */}
        <div className="flex items-center gap-2 border-b border-accent/20 bg-accent-soft px-5 py-2 text-xs text-light">
          <ShieldCheck className="h-4 w-4 text-accent shrink-0" aria-hidden="true" />
          <span>Read-only support view. No tenant data or secrets can be modified here.</span>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {error && (
            <div className="rounded-lg border border-danger/30 bg-danger-soft p-3.5 text-xs text-danger flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading && !snapshot ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="skeleton h-20 rounded-lg" />
                ))}
              </div>
              <div className="skeleton h-36 rounded-lg" />
              <div className="skeleton h-36 rounded-lg" />
            </div>
          ) : snapshot ? (
            <>
              {/* KPI Summary */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-light/10 bg-deep p-3.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-light-subtle">
                    Active Students
                  </p>
                  <p className="mt-1 text-xl font-extrabold text-light tnum">
                    {snapshot.counts.activeStudents.toLocaleString("en-IN")}
                  </p>
                  <p className="text-[11px] text-light-muted tnum">
                    {snapshot.counts.archivedStudents} archived
                  </p>
                </div>

                <div className="rounded-lg border border-light/10 bg-deep p-3.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-light-subtle">
                    Batches &amp; Staff
                  </p>
                  <p className="mt-1 text-xl font-extrabold text-light tnum">
                    {snapshot.counts.activeBatches}
                  </p>
                  <p className="text-[11px] text-light-muted tnum">
                    {snapshot.counts.teachers} teachers
                  </p>
                </div>

                <div className="rounded-lg border border-danger/25 bg-deep p-3.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-light-subtle">
                    Unpaid Balance
                  </p>
                  <p className="mt-1 text-xl font-extrabold text-light tnum">
                    {formatCurrency(snapshot.financials.balancePaise)}
                  </p>
                  <p className="text-[11px] text-danger tnum">
                    {snapshot.financials.overdueCount} overdue
                  </p>
                </div>

                <div className="rounded-lg border border-light/10 bg-deep p-3.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-light-subtle">
                    Credits Used
                  </p>
                  <p className="mt-1 text-xl font-extrabold text-accent tnum">
                    {snapshot.quota.usagePct}%
                  </p>
                  <p className="text-[11px] text-light-muted tnum">
                    {snapshot.quota.used.toLocaleString("en-IN")} /{" "}
                    {snapshot.quota.limit.toLocaleString("en-IN")} · {snapshot.optOutCount} STOP
                  </p>
                </div>
              </div>

              {/* Financial Totals */}
              <div className="rounded-lg border border-light/10 bg-deep p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-light">
                  <Receipt className="h-4 w-4 text-accent" />
                  <span>Fee Totals ({snapshot.financials.invoiceSampledCount} invoices{snapshot.financials.invoiceCapped ? "+" : ""})</span>
                </span>
                <div className="flex flex-wrap gap-4 tnum">
                  <span className="text-light-muted">
                    Billed: <strong className="text-light">{formatCurrency(snapshot.financials.totalDuePaise)}</strong>
                  </span>
                  <span className="text-light-muted">
                    Collected: <strong className="text-accent">{formatCurrency(snapshot.financials.totalPaidPaise)}</strong>
                  </span>
                  <span className="text-light-muted">
                    Overdue: <strong className="text-danger">{formatCurrency(snapshot.financials.overdueBalancePaise)}</strong>
                  </span>
                </div>
              </div>

              {/* Unpaid & Overdue Invoices */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-light-muted flex items-center gap-1.5">
                  <Receipt className="h-3.5 w-3.5" />
                  <span>Top Unpaid &amp; Overdue Invoices ({snapshot.unpaidInvoices.length})</span>
                </h3>
                {snapshot.unpaidInvoices.length === 0 ? (
                  <p className="rounded-lg border border-light/10 bg-deep p-4 text-xs text-light-subtle">
                    No unpaid invoices found.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-light/10">
                    <table className="w-full min-w-[460px] text-left text-xs">
                      <thead className="border-b border-light/10 bg-surface-2 text-[10px] uppercase tracking-wider text-light-muted">
                        <tr>
                          <th className="px-3 py-2">Student / Invoice</th>
                          <th className="px-3 py-2">Due Date</th>
                          <th className="px-3 py-2 text-right">Balance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-light/10 bg-deep">
                        {snapshot.unpaidInvoices.map((inv) => (
                          <tr key={inv.id}>
                            <td className="px-3 py-2">
                              <div className="font-semibold text-light">{inv.student_name}</div>
                              <div className="text-[11px] text-light-muted tnum">
                                {inv.invoice_no} · {inv.title}
                              </div>
                            </td>
                            <td className="px-3 py-2 tnum">
                              <span className={inv.is_overdue ? "font-semibold text-danger" : "text-light-muted"}>
                                {formatDate(inv.due_date)}
                                {inv.is_overdue ? " (Overdue)" : ""}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-right font-semibold text-light tnum">
                              {formatCurrency(inv.balance)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Recent Message Jobs */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-light-muted flex items-center gap-1.5">
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>Recent Message Jobs ({snapshot.recentJobs.length})</span>
                </h3>
                {snapshot.recentJobs.length === 0 ? (
                  <p className="rounded-lg border border-light/10 bg-deep p-4 text-xs text-light-subtle">
                    No message jobs sent yet.
                  </p>
                ) : (
                  <div className="divide-y divide-light/10 rounded-lg border border-light/10 bg-deep text-xs">
                    {snapshot.recentJobs.map((j) => (
                      <div key={j.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                        <div className="min-w-0">
                          <p className="font-semibold text-light truncate">{j.template_key}</p>
                          <p className="text-[11px] text-light-muted tnum">
                            {formatDate(j.created_at)} · status: {j.status}
                          </p>
                        </div>
                        <span className="shrink-0 tnum">
                          <strong className="text-accent">{j.success_count || 0} sent</strong>
                          {(j.failed_count || 0) > 0 && (
                            <span className="text-danger"> · {j.failed_count} failed</span>
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Recent Failed Deliveries */}
              {snapshot.failedRecipients.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-danger flex items-center gap-1.5">
                    <AlertCircle className="h-3.5 w-3.5" />
                    <span>Recent Failed Deliveries ({snapshot.failedRecipients.length})</span>
                  </h3>
                  <div className="divide-y divide-light/10 rounded-lg border border-danger/25 bg-deep text-xs">
                    {snapshot.failedRecipients.map((r) => (
                      <div key={r.id} className="px-3.5 py-2.5 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-light">
                            {r.template_key} · ***{r.phone_tail || "----"}
                          </span>
                          <span className="text-[11px] text-light-subtle tnum">
                            {r.sent_at ? formatDate(r.sent_at) : ""}
                          </span>
                        </div>
                        <p className="text-[11px] text-danger break-words">{r.error_message}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Active Batches */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-light-muted flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5" />
                  <span>Active Batches ({snapshot.batches.length})</span>
                </h3>
                {snapshot.batches.length === 0 ? (
                  <p className="rounded-lg border border-light/10 bg-deep p-4 text-xs text-light-subtle">
                    No active batches created yet.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {snapshot.batches.map((b) => (
                      <span
                        key={b.id}
                        className="inline-flex items-center gap-1.5 rounded-md border border-light/10 bg-deep px-2.5 py-1.5 text-xs font-medium text-light"
                      >
                        <Users className="h-3 w-3 text-light-muted" />
                        <span>{b.name}</span>
                        {b.academic_year && (
                          <span className="text-[10px] text-light-subtle tnum">({b.academic_year})</span>
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>,
    document.body
  );
}
