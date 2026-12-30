"use client";
import UsageBanners from "@/components/UsageBanners";
import PageHeader from "@/components/ui/PageHeader";
import OriginMenu from "@/components/ui/OriginMenu";
import TablePager from "@/components/ui/TablePager";
import { formatCurrency, formatDate } from "@/lib/utils";
import { formatPaymentModeLabel } from "@/lib/feeReceipt.mjs";
import { SELECT_CLASS } from "@/lib/uiClasses.mjs";
import { Layers, Plus, FileText, Send, Lock, FileSpreadsheet, Filter, RefreshCw, Download, MoreHorizontal } from "lucide-react";

export default function FeeLedger({
  openBulkInvoiceModal, triggerDownload, feeFilterBatchId, openNewInvoiceModal,
  trialState, isQuotaReached, usagePercentage, effectiveLimit,
  messagesUsedThisMonth, setShowPlanUpgradeModal, feePackages, packageForm,
  setPackageForm, handleCreatePackage, handleTogglePackage, savingPackage,
  packageError, gstActive, gstRate, overdueInvoices,
  studentOptions, batches, feeFilterStatus, setFeeFilterStatus,
  setInvoicePage, handleRemindAllOverdue, remindingAllOverdue, remindOverdueProgress,
  setFeeFilterBatchId, filteredInvoices, invoices, filteredFeeDuePaise,
  filteredFeePaidPaise, safeInvoicePage, INVOICES_PER_PAGE, paginatedInvoices,
  feeDeliveryStatus, handleSendFeeReminder, sendingReminderId, openCollectModal,
  openEditInvoice, handleCancelInvoice, cancellingInvoiceId, setModalDocData,
  setModalDocType, setReceiptModalOpen, fetchRecentPayments, paymentsPage,
  loadingPayments, PAYMENTS_PER_PAGE, paymentsTotal, setPaymentsPage,
  recentPayments, handleSendReceiptWhatsApp, sendingReceiptId, handleReversePayment,
  reversingPaymentId, FeePackagesPanel,
}) {
  return (
    <div className="space-y-6 fade-in">
      <PageHeader
        eyebrow="Fees"
        title="Fees"
        sentence="Issue tuition invoices, record cash or online payments, and print branded receipts."
        actions={
          <>
            <button
              type="button"
              onClick={openBulkInvoiceModal}
              className="btn-secondary"
            >
              <FileSpreadsheet className="h-4 w-4 text-light-muted" aria-hidden="true" />
              <span>Bulk issue by batch</span>
            </button>
            <OriginMenu
              label="Export fee records"
              align="end"
              items={[
                {
                  label: "Unpaid defaulters (CSV)",
                  icon: Download,
                  onSelect: () => triggerDownload(`/api/fees/export?format=csv${feeFilterBatchId ? `&batch_id=${feeFilterBatchId}` : ""}`),
                },
                {
                  label: "Unpaid defaulters (Excel)",
                  icon: Download,
                  onSelect: () => triggerDownload(`/api/fees/export?format=xlsx${feeFilterBatchId ? `&batch_id=${feeFilterBatchId}` : ""}`),
                },
                {
                  label: "All invoices (CSV)",
                  icon: Download,
                  separatorBefore: true,
                  onSelect: () => triggerDownload(`/api/fees/export?scope=invoices&format=csv${feeFilterBatchId ? `&batch_id=${feeFilterBatchId}` : ""}`),
                },
                {
                  label: "Recorded payments (CSV)",
                  icon: Download,
                  onSelect: () => triggerDownload(`/api/fees/export?scope=payments&format=csv${feeFilterBatchId ? `&batch_id=${feeFilterBatchId}` : ""}`),
                },
                {
                  label: "GST summary (CSV)",
                  icon: Download,
                  separatorBefore: true,
                  onSelect: () => triggerDownload("/api/fees/gst-summary?format=csv"),
                },
              ]}
              trigger={
                <button
                  type="button"
                  className="btn-secondary"
                >
                  <Download className="h-4 w-4 text-light-muted" aria-hidden="true" />
                  <span>Export</span>
                </button>
              }
            />
            <button
              type="button"
              onClick={openNewInvoiceModal}
              className="btn-primary"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Issue fee invoice</span>
            </button>
          </>
        }
      />

      <UsageBanners
        trialState={trialState}
        isQuotaReached={isQuotaReached}
        usagePercentage={usagePercentage}
        effectiveLimit={effectiveLimit}
        messagesUsedThisMonth={messagesUsedThisMonth}
        onUpgrade={() => setShowPlanUpgradeModal(true)}
      />

      <FeePackagesPanel
        packages={feePackages}
        form={packageForm}
        onFormChange={setPackageForm}
        onSubmit={handleCreatePackage}
        onToggle={handleTogglePackage}
        saving={savingPackage}
        error={packageError}
        gstActive={gstActive}
        gstRate={gstRate}
      />

      {/* Dedicated Fee Defaulters Action Queue */}
      {overdueInvoices.length > 0 && (() => {
        const scopedOverdue = feeFilterBatchId
          ? overdueInvoices.filter((inv) => {
              const opt = studentOptions.find((o) => String(o.id) === String(inv.student_id));
              if (opt && Array.isArray(opt.batch_ids) && opt.batch_ids.length > 0) {
                return opt.batch_ids.map(String).includes(String(feeFilterBatchId));
              }
              if (inv.student?.batch_id) return String(inv.student.batch_id) === String(feeFilterBatchId);
              const bName = batches.find((b) => String(b.id) === String(feeFilterBatchId))?.name;
              return Boolean(bName && inv.student?.batches?.name === bName);
            })
          : overdueInvoices;
        const scopedBalance = scopedOverdue.reduce(
          (sum, inv) => sum + Math.max(0, Number(inv.amount_due) - Number(inv.amount_paid)),
          0
        );
        if (scopedOverdue.length === 0) return null;
        const showingDefaulters = feeFilterStatus === "overdue";
        return (
          <div className="rounded-lg border border-danger/30 bg-danger-soft/60 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-danger">
                Fee Defaulters Queue
              </p>
              <p className="text-sm text-light mt-0.5 tnum">
                <strong>{scopedOverdue.length}</strong> overdue invoice{scopedOverdue.length === 1 ? "" : "s"} totaling{" "}
                <strong>{formatCurrency(scopedBalance)}</strong>
                {feeFilterBatchId ? " in selected batch" : ""}.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setFeeFilterStatus(showingDefaulters ? "" : "overdue");
                  setInvoicePage(1);
                }}
                className="min-h-[44px] px-4 rounded-md border border-light/20 bg-deep text-xs font-semibold text-light hover:bg-surface-2"
              >
                {showingDefaulters ? "Show All Invoices" : "View Defaulters"}
              </button>
              <button
                type="button"
                onClick={handleRemindAllOverdue}
                disabled={remindingAllOverdue || isQuotaReached}
                className="min-h-[44px] px-4 rounded-md bg-light text-deep text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-light/90 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {remindingAllOverdue
                    ? `Sending ${remindOverdueProgress}`
                    : isQuotaReached
                    ? "Quota Reached"
                    : "Remind All Overdue"}
                </span>
              </button>
            </div>
          </div>
        );
      })()}

      {/* Filter Bar: Batch & Status */}
      <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 bg-surface-1 p-3.5 rounded-lg border border-light/10">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-light-subtle" />
            <label htmlFor="fee-filter-batch" className="text-xs text-light-muted font-medium">
              Batch:
            </label>
            <select
              id="fee-filter-batch"
              value={feeFilterBatchId}
              onChange={e => setFeeFilterBatchId(e.target.value)}
              className={SELECT_CLASS}
            >
              <option value="">All Batches</option>
              {batches.map(b => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="fee-filter-status" className="text-xs text-light-muted font-medium">
              Status:
            </label>
            <select
              id="fee-filter-status"
              value={feeFilterStatus}
              onChange={e => setFeeFilterStatus(e.target.value)}
              className={SELECT_CLASS}
            >
              <option value="">All Statuses</option>
              <option value="overdue">Overdue Only</option>
              <option value="unpaid">Unpaid Only</option>
              <option value="partial">Partially Paid</option>
              <option value="paid">Fully Paid</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
        </div>

        <div className="text-xs text-light-muted tnum self-end sm:self-auto">
          Showing <span className="text-light font-semibold">{filteredInvoices.length}</span> of {invoices.length} invoices
        </div>
      </div>

      {/* Cohort Financial Summary Banner (if batch filter active) */}
      {feeFilterBatchId && (
        <div className="p-4 bg-surface-2/70 border border-light/10 rounded-lg flex flex-wrap items-center justify-between text-xs gap-3">
          <span className="font-semibold text-light flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5" />
            <span>Batch Ledger: {batches.find(b => b.id === feeFilterBatchId)?.name}</span>
          </span>
          <div className="flex flex-wrap items-center gap-5 tnum">
            <span>
              Due: <strong className="text-light">{formatCurrency(filteredFeeDuePaise)}</strong>
            </span>
            <span>
              Paid: <strong className="text-light">{formatCurrency(filteredFeePaidPaise)}</strong>
            </span>
            <span>
              Outstanding:{" "}
              <strong className="text-light-muted">
                {formatCurrency(Math.max(0, filteredFeeDuePaise - filteredFeePaidPaise))}
              </strong>
            </span>
          </div>
        </div>
      )}

      <TablePager
        page={safeInvoicePage}
        pageSize={INVOICES_PER_PAGE}
        total={filteredInvoices.length}
        onChange={setInvoicePage}
        noun="invoices"
      />

      {/* Mobile Stacked Fee Cards (Attio 3px semantic left accent) */}
      <div className="md:hidden space-y-3">
        {filteredInvoices.length === 0 ? (
          <div className="panel py-8 text-center text-light-muted text-xs">
            No fee invoices found matching your filter criteria.
          </div>
        ) : (
          paginatedInvoices.map(inv => {
            const balancePaise = Number(inv.amount_due) - Number(inv.amount_paid);
            const isPaid = inv.status === "paid";
            const leftBorder = isPaid
              ? "border-l-accent"
              : inv.status === "partial"
              ? "border-l-light-muted"
              : "border-l-danger";
            return (
              <div
                key={inv.id}
                className={`bg-surface-1 border border-light/10 border-l-[3px] ${leftBorder} rounded-[12px] p-4 space-y-3`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="tnum text-xs font-semibold text-light-muted tnum">
                      #{inv.invoice_no}
                    </div>
                    <div className="text-base font-medium text-light mt-0.5">
                      {inv.student?.full_name}
                    </div>
                    <div className="text-[11px] text-light-muted">
                      {inv.student?.batches?.name || "General"} · {inv.title}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase shrink-0 ${
                      isPaid
                        ? "bg-accent-soft text-light"
                        : inv.status === "cancelled"
                        ? "bg-surface-2 text-light-subtle"
                        : inv.status === "partial"
                        ? "bg-surface-2 text-light-muted"
                        : "bg-danger-soft text-danger"
                    }`}
                  >
                    {inv.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-light/10 text-xs">
                  <div>
                    <span className="text-light-subtle block text-[11px] uppercase">Amount Due</span>
                    <span className="tnum font-semibold text-light tnum">
                      {formatCurrency(inv.amount_due)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-light-subtle block text-[11px] uppercase">Paid</span>
                    <span className="tnum font-semibold text-light tnum">
                      {formatCurrency(inv.amount_paid)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-light-subtle uppercase tracking-wider">Fee status</span>
                  <span className={`font-semibold ${feeDeliveryStatus(inv).tone}`}>
                    {feeDeliveryStatus(inv).label}
                  </span>
                </div>

                <div className="pt-2 border-t border-light/10 flex flex-wrap items-center gap-2">
                  {inv.status !== "paid" && inv.status !== "cancelled" && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleSendFeeReminder(inv)}
                        disabled={sendingReminderId === inv.id || isQuotaReached}
                        className="inline-flex items-center gap-1 px-3 min-h-[44px] bg-accent-soft text-light border border-accent/20 disabled:opacity-40 text-xs font-medium rounded-md"
                      >
                        {isQuotaReached ? <Lock className="w-3 h-3" /> : <Send className="w-3 h-3" />}
                        <span>{sendingReminderId === inv.id ? "Sending..." : "Reminder"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openCollectModal(inv)}
                        className="px-3 min-h-[44px] btn-solid text-xs font-semibold rounded-lg"
                        title={
                          inv.student?.guardian_phone && !isQuotaReached
                            ? "Record payment and send WhatsApp receipt"
                            : "Record payment"
                        }
                      >
                        {inv.student?.guardian_phone && !isQuotaReached
                          ? "Collect & Send"
                          : "Collect"}
                      </button>
                    </>
                  )}
                  {inv.status !== "cancelled" && Number(inv.amount_paid) === 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => openEditInvoice(inv)}
                        className="px-3 min-h-[44px] bg-deep hover:bg-surface-2 text-light border border-light/20 text-xs font-medium rounded-md"
                        title="Edit the title, amount or due date"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCancelInvoice(inv)}
                        disabled={cancellingInvoiceId === inv.id}
                        className="px-3 min-h-[44px] bg-deep hover:bg-danger-soft text-danger border border-light/20 text-xs font-medium rounded-md disabled:opacity-50"
                        title="Cancel this invoice"
                      >
                        {cancellingInvoiceId === inv.id ? "Cancelling..." : "Cancel"}
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setModalDocData(inv);
                      setModalDocType("invoice");
                      setReceiptModalOpen(true);
                    }}
                    className="ml-auto px-3 min-h-[44px] bg-deep hover:bg-surface-2 text-light border border-light/20 text-xs font-medium rounded-md"
                  >
                    Print Invoice
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Ledger Table */}
      <div className="panel hidden overflow-hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1080px] border-collapse text-left text-sm">
            <thead className="border-b border-light/10 bg-surface-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
              <tr>
                <th className="whitespace-nowrap px-4 py-3">Invoice #</th>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Description</th>
                <th className="whitespace-nowrap px-4 py-3 text-right">Amount due</th>
                <th className="whitespace-nowrap px-4 py-3 text-right">Paid</th>
                <th className="whitespace-nowrap px-4 py-3 text-center">Status</th>
                <th className="whitespace-nowrap px-4 py-3">Fee status</th>
                <th className="whitespace-nowrap px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light/10">
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-[13px] text-light-muted">
                    No fee invoices found matching your filter criteria.
                  </td>
                </tr>
              ) : (
                paginatedInvoices.map((inv) => {
                  const balancePaise = Number(inv.amount_due) - Number(inv.amount_paid);
                  const isPaid = inv.status === "paid";
                  const printInvoice = () => {
                    setModalDocData(inv);
                    setModalDocType("invoice");
                    setReceiptModalOpen(true);
                  };
                  const moreItems = [];
                  if (inv.status !== "cancelled" && Number(inv.amount_paid) === 0) {
                    moreItems.push({
                      label: "Edit invoice",
                      onSelect: () => openEditInvoice(inv),
                    });
                    moreItems.push({
                      label: cancellingInvoiceId === inv.id ? "Cancelling..." : "Cancel invoice",
                      danger: true,
                      disabled: cancellingInvoiceId === inv.id,
                      onSelect: () => handleCancelInvoice(inv),
                    });
                  }
                  moreItems.push({
                    label: "Print invoice",
                    icon: FileText,
                    separatorBefore: moreItems.length > 0,
                    onSelect: printInvoice,
                  });
                  return (
                    <tr key={inv.id} className="align-middle hover:bg-surface-2/70">
                      <td className="tnum whitespace-nowrap px-4 py-4 text-[13px] font-semibold text-light">
                        {inv.invoice_no}
                      </td>
                      <td className="px-4 py-4">
                        <div className="text-[15px] font-semibold leading-snug text-light">
                          {inv.student?.full_name}
                        </div>
                        <div className="mt-0.5 text-xs text-light-muted">
                          {inv.student?.batches?.name || "General"}
                        </div>
                      </td>
                      <td className="max-w-[220px] px-4 py-4 text-[13px] leading-snug text-light-muted">
                        {inv.title}
                      </td>
                      <td className="tnum whitespace-nowrap px-4 py-4 text-right font-semibold text-light">
                        {formatCurrency(inv.amount_due)}
                      </td>
                      <td className="tnum whitespace-nowrap px-4 py-4 text-right font-semibold text-light">
                        {formatCurrency(inv.amount_paid)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 text-center">
                        <span
                          className={`inline-block rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase ${
                            isPaid
                              ? "bg-accent-soft text-accent"
                              : inv.status === "cancelled"
                              ? "bg-surface-2 text-light-subtle"
                              : inv.status === "partial"
                              ? "bg-surface-2 text-light-muted"
                              : "bg-danger-soft text-danger"
                          }`}
                        >
                          {inv.status}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 text-xs font-medium">
                        <span className={feeDeliveryStatus(inv).tone}>
                          {feeDeliveryStatus(inv).label}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {inv.status !== "paid" && inv.status !== "cancelled" && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleSendFeeReminder(inv)}
                                disabled={sendingReminderId === inv.id || isQuotaReached}
                                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-light/15 bg-surface-1 px-3 text-[13px] font-medium text-light hover:bg-surface-2 disabled:opacity-40"
                                title={isQuotaReached ? "WhatsApp quota reached" : "WhatsApp fee reminder to parent"}
                              >
                                {isQuotaReached ? <Lock className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5 text-light-muted" />}
                                <span>{sendingReminderId === inv.id ? "Sending..." : "Reminder"}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openCollectModal(inv)}
                                className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-transparent bg-light px-3.5 text-[13px] font-semibold text-deep hover:bg-light/90"
                                title={
                                  inv.student?.guardian_phone && !isQuotaReached
                                    ? "Record payment and send WhatsApp receipt"
                                    : "Record payment"
                                }
                              >
                                {inv.student?.guardian_phone && !isQuotaReached
                                  ? "Collect & Send"
                                  : "Collect"}
                              </button>
                            </>
                          )}
                          <OriginMenu
                            label={`Invoice ${inv.invoice_no} actions`}
                            align="end"
                            items={moreItems}
                            trigger={
                              <button
                                type="button"
                                aria-label={`More actions for invoice ${inv.invoice_no}`}
                                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-light/15 bg-surface-1 px-2.5 text-light hover:bg-surface-2"
                              >
                                <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                              </button>
                            }
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent receipts, with reversal for a mistyped collection */}
      <div className="panel overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 border-b border-light/10">
          <div>
            <h3 className="text-xs font-semibold text-light uppercase tracking-wider">
              Recorded Receipts
            </h3>
            <p className="text-[11px] text-light-muted mt-0.5">
              Reverse a receipt to correct a wrong amount or a wrong student
            </p>
          </div>
          <button
            type="button"
            onClick={() => fetchRecentPayments(paymentsPage)}
            disabled={loadingPayments}
            className="inline-flex items-center gap-1.5 px-3 min-h-[44px] rounded-md bg-deep hover:bg-surface-2 text-light text-xs font-medium border border-light/20 disabled:opacity-50 self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingPayments ? "animate-spin text-light" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>

        <TablePager
          page={paymentsPage}
          pageSize={PAYMENTS_PER_PAGE}
          total={paymentsTotal}
          onChange={setPaymentsPage}
          noun="receipts"
        />

        {recentPayments.length === 0 ? (
          <div className="py-8 text-center text-light-muted text-xs">
            {loadingPayments ? "Loading receipts..." : "No payments recorded yet."}
          </div>
        ) : (
          <div className="divide-y divide-light/10">
            {recentPayments.map(payment => (
              <div
                key={payment.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setModalDocData(payment);
                        setModalDocType("receipt");
                        setReceiptModalOpen(true);
                      }}
                      className="tnum text-xs font-semibold text-light underline-offset-4 hover:underline"
                    >
                      {payment.receipt_no}
                    </button>
                    <span className="text-[11px] font-semibold uppercase text-light-muted">
                      {formatPaymentModeLabel(payment.payment_mode)}
                    </span>
                  </div>
                  <div className="text-xs text-light mt-0.5 truncate">
                    {payment.student?.full_name || "Student"}
                    {payment.invoice?.invoice_no ? (
                      <span className="text-light-subtle"> · {payment.invoice.invoice_no}</span>
                    ) : null}
                  </div>
                  <div className="text-[11px] text-light-subtle tnum">{formatDate(payment.payment_date)}</div>
                </div>
                <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 shrink-0">
                  <span className="tnum font-semibold text-light mr-1">
                    {formatCurrency(payment.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSendReceiptWhatsApp(payment)}
                    disabled={
                      sendingReceiptId === payment.id ||
                      !payment.student?.guardian_phone ||
                      isQuotaReached
                    }
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-accent/25 bg-accent-soft px-3 text-xs font-semibold text-light hover:bg-accent hover:text-deep disabled:opacity-40"
                    title={
                      !payment.student?.guardian_phone
                        ? "No guardian phone saved"
                        : isQuotaReached
                        ? "Yearly credit allowance reached"
                        : "Send payment receipt on WhatsApp"
                    }
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{sendingReceiptId === payment.id ? "Sending..." : "Send Receipt"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReversePayment(payment)}
                    disabled={reversingPaymentId === payment.id}
                    className="px-3 min-h-[44px] bg-deep hover:bg-danger-soft text-danger border border-light/20 text-xs font-medium rounded-md disabled:opacity-50"
                    title="Delete this receipt and recompute the invoice balance"
                  >
                    {reversingPaymentId === payment.id ? "Reversing..." : "Reverse"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
