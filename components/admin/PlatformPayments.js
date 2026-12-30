"use client";
import { formatDate } from "@/lib/utils";
import { formatCurrency } from "@/lib/money.mjs";
import { Plus } from "lucide-react";
import LedgerStrip from "@/components/portal/LedgerStrip";
import PageHeader from "@/components/ui/PageHeader";

export default function PlatformPayments({
  paymentInstituteFilter, setPaymentInstituteFilter, fetchPayments, institutes,
  openPaymentModal, paymentSummary, loadingPayments, payments,
  instituteNameById, markingPaymentId, handleUpdatePaymentStatus,
}) {
  return (
    <section
      id="admin-tabpanel-payments"
      className="space-y-4"
    >
      <PageHeader
        eyebrow="Payments"
        title="Subscription payments"
        sentence="Record UPI, bank transfer, cash, or cheque payments and renew yearly billing cycles."
        actions={
          <>
            <select
              aria-label="Filter payments by institute"
              value={paymentInstituteFilter}
              onChange={(e) => {
                const val = e.target.value;
                setPaymentInstituteFilter(val);
                fetchPayments(val);
              }}
              className="field sm:w-52"
            >
              <option value="">All Institutes</option>
              {institutes.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  {inst.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => openPaymentModal(null)}
              className="btn-primary shrink-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Record payment</span>
            </button>
          </>
        }
      />

      <LedgerStrip
        items={[
          {
            label: "Collected this month",
            value: formatCurrency(paymentSummary.monthCollectedPaise),
          },
          {
            label: "Total collected",
            value: formatCurrency(paymentSummary.totalCollectedPaise),
            hint: "Ledger total",
          },
          {
            label: "Pending entries",
            value: (paymentSummary.pendingCount || 0).toLocaleString("en-IN"),
            tone: (paymentSummary.pendingCount || 0) > 0 ? "danger" : "muted",
          },
        ]}
      />

      {/* Mobile stacked payment cards */}
      <div className="space-y-2.5 md:hidden">
        {loadingPayments && payments.length === 0 ? (
          <div className="panel p-6 text-center text-xs text-light-muted">
            Loading payment ledger...
          </div>
        ) : payments.length === 0 ? (
          <div className="panel p-6 text-center text-xs text-light-muted">
            No payment records yet. Tap &quot;Record payment&quot; to log one.
          </div>
        ) : (
          payments.map((pay) => (
            <div
              key={pay.id}
              className={`rounded-[10px] border border-light/10 border-l-[3px] bg-surface-1 p-4 space-y-2.5 ${
                pay.status === "paid"
                  ? "border-l-accent"
                  : pay.status === "pending"
                  ? "border-l-light-muted"
                  : "border-l-danger"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-light">
                    {pay.institute?.name || instituteNameById[pay.institute_id] || "-"}
                  </div>
                  <div className="tnum mt-0.5 text-[11px] text-light-muted">
                    {formatDate(pay.created_at)} · <span className="capitalize">{pay.plan_tier}</span>
                  </div>
                </div>
                <span className="tnum shrink-0 text-base font-extrabold text-light">
                  {formatCurrency(pay.amount_paise, pay.currency || "INR")}
                </span>
              </div>
              <div className="tnum text-[11px] text-light-muted">
                {pay.billing_period_start
                  ? `${formatDate(pay.billing_period_start)} → ${formatDate(pay.billing_period_end)}`
                  : `${formatDate(pay.valid_from)} → ${formatDate(pay.valid_until)}`}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-light/10 pt-2.5">
                <div className="tnum text-[11px] text-light-muted">
                  <span className="uppercase text-light">{pay.payment_method || "upi"}</span>
                  {pay.reference_no ? ` · ${pay.reference_no}` : ""}
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold uppercase ${
                      pay.status === "paid"
                        ? "border-accent/20 bg-accent-soft text-light"
                        : pay.status === "pending"
                        ? "border-light-muted/20 bg-surface-2 text-light-muted"
                        : "border-danger/20 bg-danger-soft text-danger"
                    }`}
                  >
                    {pay.status}
                  </span>
                  {pay.status === "pending" && (
                    <button
                      type="button"
                      disabled={markingPaymentId === pay.id}
                      onClick={() => handleUpdatePaymentStatus(pay, "paid")}
                      className="min-h-[36px] rounded border border-accent/30 bg-accent-soft px-3 text-[11px] font-semibold text-light hover:bg-accent hover:text-deep disabled:opacity-50"
                    >
                      {markingPaymentId === pay.id ? "Updating..." : "Mark Paid"}
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="hidden panel overflow-hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="border-b border-light/10 text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
              <tr>
                <th className="py-2.5 px-4">Date</th>
                <th className="py-2.5 px-4">Institute</th>
                <th className="py-2.5 px-4">Plan &amp; Cycle</th>
                <th className="py-2.5 px-4">Method &amp; Ref</th>
                <th className="py-2.5 px-4 text-right">Amount</th>
                <th className="py-2.5 px-4 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light/10 text-[13px]">
              {loadingPayments && payments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-light-muted">
                    Loading payment ledger...
                  </td>
                </tr>
              ) : payments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-light-muted">
                    No payment records yet. Click &quot;Record Payment&quot; to log one.
                  </td>
                </tr>
              ) : (
                payments.map((pay) => (
                  <tr key={pay.id} className="hover:bg-surface-2/80">
                    <td className="py-2.5 px-4 tnum text-[11px] text-light-muted tnum whitespace-nowrap">
                      {formatDate(pay.created_at)}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-light">
                        {pay.institute?.name || instituteNameById[pay.institute_id] || "-"}
                      </div>
                      {pay.notes && (
                        <div className="text-[11px] text-light-muted truncate max-w-[220px]">
                          {pay.notes}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="capitalize font-medium text-light">{pay.plan_tier}</div>
                      <div className="text-[11px] text-light-muted tnum">
                        {pay.billing_period_start
                          ? `${formatDate(pay.billing_period_start)} → ${formatDate(pay.billing_period_end)}`
                          : `${formatDate(pay.valid_from)} → ${formatDate(pay.valid_until)}`}
                      </div>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="uppercase tnum text-[11px] text-light">
                        {pay.payment_method || "upi"}
                      </div>
                      <div className="tnum text-[11px] text-light-subtle truncate max-w-[160px]">
                        {pay.reference_no || "-"}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-right tnum font-semibold text-light tnum">
                      {formatCurrency(pay.amount_paise, pay.currency || "INR")}
                    </td>
                    <td className="py-2.5 px-4 text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase border ${
                            pay.status === "paid"
                              ? "bg-accent-soft text-light border-accent/20"
                              : pay.status === "pending"
                              ? "bg-surface-2 text-light-muted border-light-muted/20"
                              : "bg-danger-soft text-danger border-danger/20"
                          }`}
                        >
                          {pay.status}
                        </span>
                        {pay.status === "pending" && (
                          <button
                            type="button"
                            disabled={markingPaymentId === pay.id}
                            onClick={() => handleUpdatePaymentStatus(pay, "paid")}
                            className="min-h-[36px] px-3 text-[11px] font-medium rounded border border-accent/30 bg-accent-soft text-light hover:bg-accent hover:text-deep disabled:opacity-50"
                          >
                            {markingPaymentId === pay.id ? "Updating..." : "Mark Paid"}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
