"use client";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { formatCurrency, formatDate, getContrastInk } from "@/lib/utils";
import { splitTotalWithGst } from "@/lib/feePackages.mjs";
import { Printer, Send, X, CheckCircle2 } from "lucide-react";
import useDialogKeys from "@/components/ui/useDialogKeys";

export default function InvoiceReceiptModal({
  isOpen,
  onClose,
  data,
  institute,
  type = "receipt",
  onSendWhatsApp = null,
  sendingWhatsApp = false,
}) {
  useDialogKeys(isOpen, onClose);

  useEffect(() => {
    if (!isOpen || typeof document === "undefined") return undefined;
    document.body.dataset.printModal = "true";
    return () => {
      delete document.body.dataset.printModal;
    };
  }, [isOpen]);

  if (!isOpen || !data || typeof document === "undefined") return null;

  const isReceipt = type === "receipt";
  const student = data.student || {};
  const invoice = data.invoice || data;
  const accentColor = institute?.banner_color || "#21CF44";
  const crestInk = getContrastInk(accentColor);

  // GST is printed only when the invoice actually carries tax. An institute
  // without a GSTIN never sees a blank tax line or a placeholder here.
  const gstPaise = Number(invoice.gst_paise) || 0;
  const gstRate = Number(invoice.gst_rate_percent) || 0;
  const hasGst = gstPaise > 0 && gstRate > 0;
  const gstin = invoice.gstin || institute?.gstin || null;

  // For receipts, back-calculate taxable & GST portions from the actual amount
  // received so full and partial payments never double-count or overstate tax.
  const receiptSplit =
    isReceipt && hasGst
      ? splitTotalWithGst(Number(data.amount) || 0, gstRate)
      : null;

  const lineTaxablePaise = isReceipt
    ? receiptSplit
      ? receiptSplit.subtotal_paise
      : Number(data.amount) || 0
    : hasGst
    ? Number(invoice.subtotal_paise) || Math.max(0, Number(invoice.amount_due) - gstPaise)
    : Number(invoice.amount_due) || 0;

  const lineGstPaise = isReceipt
    ? receiptSplit
      ? receiptSplit.gst_paise
      : 0
    : gstPaise;

  const handlePrint = () => {
    window.print();
  };

  const batchLabel =
    Array.isArray(student.batch_names) && student.batch_names.length > 0
      ? student.batch_names.join(", ")
      : student.batches?.name || "General Batch";

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-deep/80 p-4 modal-fade print-wrapper sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="relative my-auto flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-[10px] border border-light/15 bg-surface-1 shadow-modal print-wrapper">
        {/* Modal Controls */}
        <div className="no-print flex shrink-0 items-center justify-between border-b border-light/10 bg-surface-1 px-5 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <h2 id="receipt-modal-title" className="truncate text-sm font-semibold text-light">
              {isReceipt ? "Official Payment Receipt" : "Fee Invoice"}
            </h2>
            <span className="tnum shrink-0 rounded-full border border-light/10 bg-surface-2 px-2 py-0.5 text-xs text-light-muted">
              {isReceipt ? data.receipt_no : invoice.invoice_no}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {isReceipt && typeof onSendWhatsApp === "function" && (
              <button
                type="button"
                onClick={onSendWhatsApp}
                disabled={sendingWhatsApp}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-accent/30 bg-accent-soft px-3.5 text-xs font-semibold text-light hover:bg-accent hover:text-deep disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{sendingWhatsApp ? "Sending..." : "Send Receipt"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handlePrint}
              className="btn-solid inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Print / Save PDF</span>
              <span className="sm:hidden">Print</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close receipt modal"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-transparent text-light-muted hover:border-light/10 hover:bg-surface-2 hover:text-light"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div className="sheet-scope overflow-y-auto bg-surface-1 p-6 text-light sm:p-8 printable-area">
          <div
            className="mb-6 flex flex-col items-start justify-between gap-4 border-b-2 pb-5 sm:flex-row"
            style={{ borderColor: accentColor }}
          >
            <div className="flex items-center gap-4">
              {institute?.logo_url ? (
                <img
                  src={institute.logo_url}
                  alt={`${institute.name || "Institute"} logo`}
                  className="h-14 w-auto max-w-[100px] rounded border border-light/10 bg-surface-2 object-contain p-1"
                />
              ) : (
                <div
                  className="flex h-14 w-14 shrink-0 items-center justify-center rounded-md text-2xl font-extrabold tracking-[-0.02em]"
                  style={{ backgroundColor: accentColor, color: crestInk }}
                >
                  {institute?.name?.[0]?.toUpperCase() || "I"}
                </div>
              )}
              <div>
                <h3 className="text-2xl font-extrabold tracking-[-0.02em] text-light">
                  {institute?.name || "Educational Institute"}
                </h3>
                <p className="mt-0.5 max-w-sm text-xs text-light-muted">
                  {institute?.address || "Institute Campus"}
                </p>
                {institute?.contact_phone && (
                  <p className="tnum mt-0.5 text-xs text-light-muted">
                    Contact: {institute.contact_phone}
                  </p>
                )}
                {hasGst && gstin && (
                  <p className="tnum mt-0.5 text-xs text-light-muted">GSTIN: {gstin}</p>
                )}
              </div>
            </div>

            <div className="shrink-0 sm:text-right">
              <span
                className="tnum inline-block rounded border border-l-[3px] bg-surface-2 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-light"
                style={{ borderColor: accentColor }}
              >
                {isReceipt ? "Payment Receipt" : "Fee Invoice"}
              </span>
              <div className="tnum mt-2 text-xs font-semibold text-light">
                #{isReceipt ? data.receipt_no : invoice.invoice_no}
              </div>
              <div className="tnum mt-0.5 text-xs text-light-muted">
                Date: {formatDate(isReceipt ? data.payment_date : invoice.due_date)}
              </div>
            </div>
          </div>

          <div className="mb-6 flex flex-col justify-between gap-4 rounded-md border border-light/10 bg-surface-2 p-4 print-keep sm:flex-row sm:items-center">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-light-muted">
                Student Ledger Account
              </div>
              <div className="mt-0.5 text-base font-extrabold tracking-[-0.02em] text-light">
                {student.full_name || "Student"}
              </div>
              <div className="mt-0.5 text-xs text-light-muted">
                Batch: {batchLabel}
                {student.roll_no ? ` · Roll ${student.roll_no}` : ""}
              </div>
              {student.guardian_name && (
                <div className="mt-0.5 text-xs text-light-muted">
                  Guardian: {student.guardian_name}
                </div>
              )}
            </div>

            <div className="border-t border-light/10 pt-3 sm:border-t-0 sm:pt-0 sm:text-right">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-light-muted">
                {isReceipt ? "Amount Received" : "Amount Due"}
              </div>
              <div className="tnum mt-0.5 text-2xl font-bold text-light">
                {formatCurrency(isReceipt ? data.amount : invoice.amount_due)}
              </div>
              <div className="mt-1">
                {isReceipt ? (
                  <span className="inline-flex items-center gap-1 rounded-md bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-light">
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    <span>Paid via {String(data.payment_mode || "Cash").toUpperCase()}</span>
                  </span>
                ) : (
                  <span
                    className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase ${
                      invoice.status === "paid"
                        ? "bg-accent-soft text-light"
                        : "bg-surface-3 text-light-muted"
                    }`}
                  >
                    {invoice.status}
                  </span>
                )}
              </div>
              {isReceipt && data.reference_no && (
                <div className="tnum mt-1 text-[11px] text-light-muted">
                  Ref: {data.reference_no}
                </div>
              )}
            </div>
          </div>

          <div className="mb-6 overflow-x-auto print-keep">
            <table className="w-full border-y border-light/10 text-left text-xs">
              <thead>
                <tr className="border-b border-light/10 bg-surface-2 uppercase tracking-wider text-light-muted">
                  <th className="px-3 py-2.5 font-semibold">Fee Particulars</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Amount (INR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light/10">
                <tr>
                  <td className="px-3 py-3 font-medium text-light">
                    {invoice.title || "Tuition & Coaching Fee"}
                  </td>
                  <td className="tnum px-3 py-3 text-right font-semibold text-light">
                    {formatCurrency(lineTaxablePaise)}
                  </td>
                </tr>
                {hasGst && (
                  <tr>
                    <td className="px-3 py-3 text-light">
                      GST @ {gstRate}%
                      {gstin ? <span className="text-light-muted"> ({gstin})</span> : null}
                    </td>
                    <td className="tnum px-3 py-3 text-right font-semibold text-light">
                      {formatCurrency(lineGstPaise)}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col items-start justify-between gap-4 border-b border-light/10 pb-6 print-keep sm:flex-row">
            <div className="max-w-xs text-xs leading-relaxed text-light-muted">
              {data.notes
                ? `Note: ${data.notes}`
                : "Issued as an official digital fee correspondence receipt by the institute administration."}
            </div>
            <div className="w-full space-y-1.5 text-xs sm:w-auto sm:min-w-[240px]">
              {hasGst && (
                <div className="flex justify-between gap-8 text-light-muted">
                  <span>Taxable amount:</span>
                  <span className="tnum text-light">{formatCurrency(lineTaxablePaise)}</span>
                </div>
              )}
              {hasGst && (
                <div className="flex justify-between gap-8 text-light-muted">
                  <span>GST @ {gstRate}%:</span>
                  <span className="tnum text-light">{formatCurrency(lineGstPaise)}</span>
                </div>
              )}
              <div className="flex justify-between gap-8 border-t border-light/10 pt-1.5 text-light-muted">
                <span>{isReceipt ? "Total Credited:" : "Invoice Total:"}</span>
                <span className="tnum text-sm font-bold text-light">
                  {formatCurrency(isReceipt ? data.amount : invoice.amount_due)}
                </span>
              </div>
              {isReceipt && invoice.amount_due && (
                <div className="flex justify-between gap-8 text-light-muted">
                  <span>Remaining Balance:</span>
                  <span className="tnum font-semibold text-light">
                    {formatCurrency(
                      Math.max(0, Number(invoice.amount_due) - Number(invoice.amount_paid || 0))
                    )}
                  </span>
                </div>
              )}
            </div>
          </div>

          {isReceipt && (
            <div className="mt-5 rounded-md border border-light/15 bg-surface-2 px-4 py-2.5 text-center text-[11px] leading-relaxed text-light-muted print-keep">
              <strong className="text-light">WhatsApp Self-Service:</strong> Reply{" "}
              <strong className="text-light">FEES</strong>,{" "}
              <strong className="text-light">ATTENDANCE</strong>,{" "}
              <strong className="text-light">PAID</strong>, or{" "}
              <strong className="text-light">REPORT</strong> on WhatsApp anytime for instant
              updates. Reply <strong className="text-light">STOP</strong> to opt out.
            </div>
          )}

          <div className="mt-8 flex items-end justify-between text-xs text-light-muted print-keep">
            <div>
              <div className="tnum text-[11px] uppercase tracking-wider text-light-subtle">
                Document ID: {isReceipt ? data.receipt_no : invoice.invoice_no}
              </div>
              <div className="mt-0.5 text-[11px] text-light-subtle">Institute Office Seal</div>
            </div>
            <div className="min-w-[160px] border-t border-light/20 pt-2 text-right font-medium text-light">
              Authorized Signatory
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
