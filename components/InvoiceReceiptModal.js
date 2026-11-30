"use client";
import { formatCurrency, formatDate, getContrastInk } from "@/lib/utils";
import { Printer, X, CheckCircle2 } from "lucide-react";
import useDialogKeys from "@/components/ui/useDialogKeys";

export default function InvoiceReceiptModal({
  isOpen,
  onClose,
  data,
  institute,
  type = "receipt",
}) {

  useDialogKeys(isOpen, onClose);

  if (!isOpen || !data) return null;

  const isReceipt = type === "receipt";
  const student = data.student || {};
  const invoice = data.invoice || data;
  const accentColor = institute?.banner_color || "#4F46E5";
  const crestInk = getContrastInk(accentColor);

  // GST is printed only when the invoice actually carries tax. An institute
  // without a GSTIN never sees a blank tax line or a placeholder here.
  const gstPaise = Number(invoice.gst_paise) || 0;
  const gstRate = Number(invoice.gst_rate_percent) || 0;
  const hasGst = gstPaise > 0 && gstRate > 0;
  const taxablePaise = hasGst
    ? Number(invoice.subtotal_paise) || Math.max(0, Number(invoice.amount_due) - gstPaise)
    : Number(invoice.amount_due) || 0;
  const gstin = invoice.gstin || institute?.gstin || null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4 overflow-y-auto modal-fade print-wrapper"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
    >
      <div className="panel-strong w-full max-w-2xl overflow-hidden shadow-sheet-lg relative print-wrapper">
        {/* Modal Controls */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-rule bg-paper no-print">
          <div className="flex items-center gap-2.5">
            <h2 id="receipt-modal-title" className="text-sm font-semibold text-ink">
              {isReceipt ? "Official Payment Receipt" : "Fee Invoice"}
            </h2>
            <span className="text-xs px-2 py-0.5 rounded-md bg-well border border-rule text-ink-muted font-mono">
              {isReceipt ? data.receipt_no : invoice.invoice_no}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[44px] sm:min-h-[38px] rounded-lg btn-solid text-xs font-semibold"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save PDF</span>
            </button>
            <button
              onClick={onClose}
              aria-label="Close receipt modal"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-md text-ink-muted hover:text-ink hover:bg-well border border-transparent hover:border-rule"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div className="p-6 sm:p-8 bg-sheet text-ink printable-area">
          <div
            className="flex flex-col sm:flex-row justify-between items-start gap-4 border-b-2 pb-5 mb-6"
            style={{ borderColor: accentColor }}
          >
            <div className="flex items-center gap-4">
              {institute?.logo_url ? (
                <img
                  src={institute.logo_url}
                  alt={institute.name || "Institute"}
                  className="h-14 w-auto max-w-[100px] object-contain rounded border border-rule p-1 bg-paper"
                />
              ) : (
                <div
                  className="h-14 w-14 rounded-md flex items-center justify-center font-serif font-medium text-2xl shrink-0"
                  style={{ backgroundColor: accentColor, color: crestInk }}
                >
                  {institute?.name?.[0]?.toUpperCase() || "I"}
                </div>
              )}
              <div>
                <h3 className="font-serif text-2xl font-medium text-ink tracking-tight">
                  {institute?.name || "Educational Institute"}
                </h3>
                <p className="text-xs text-ink-muted mt-0.5 max-w-sm">
                  {institute?.address || "Institute Campus"}
                </p>
                {institute?.contact_phone && (
                  <p className="text-xs text-ink-muted tnum mt-0.5">
                    Contact: {institute.contact_phone}
                  </p>
                )}
                {hasGst && gstin && (
                  <p className="text-xs text-ink-muted font-mono mt-0.5">GSTIN: {gstin}</p>
                )}
              </div>
            </div>

            <div className="sm:text-right shrink-0">
              <span
                className="inline-block px-2.5 py-1 border text-[11px] font-mono font-semibold uppercase tracking-wider rounded"
                style={{ borderColor: accentColor, color: accentColor }}
              >
                {isReceipt ? "Payment Receipt" : "Fee Invoice"}
              </span>
              <div className="text-xs font-mono font-semibold text-ink mt-2">
                #{isReceipt ? data.receipt_no : invoice.invoice_no}
              </div>
              <div className="text-xs text-ink-muted tnum mt-0.5">
                Date: {formatDate(isReceipt ? data.payment_date : invoice.due_date)}
              </div>
            </div>
          </div>

          <div className="bg-paper border border-rule rounded-md p-4 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 print-keep">
            <div>
              <div className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider">
                Student Ledger Account
              </div>
              <div className="text-base font-serif font-medium text-ink mt-0.5">
                {student.full_name || "Student"}
              </div>
              <div className="text-xs text-ink-muted mt-0.5">
                Batch: {student.batches?.name || "General Batch"}
                {student.roll_no ? ` · Roll ${student.roll_no}` : ""}
              </div>
              {student.guardian_name && (
                <div className="text-xs text-ink-muted mt-0.5">
                  Guardian: {student.guardian_name}
                </div>
              )}
            </div>

            <div className="sm:text-right border-t sm:border-t-0 pt-3 sm:pt-0 border-rule">
              <div className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider">
                {isReceipt ? "Amount Received" : "Amount Due"}
              </div>
              <div className="text-2xl font-bold text-ink tnum mt-0.5">
                {formatCurrency(isReceipt ? data.amount : invoice.amount_due)}
              </div>
              <div className="mt-1">
                {isReceipt ? (
                  <span className="inline-flex items-center gap-1 text-stamp-ink bg-stamp-soft px-2 py-0.5 rounded-md text-[11px] font-semibold">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Paid via {String(data.payment_mode || "Cash").toUpperCase()}</span>
                  </span>
                ) : (
                  <span
                    className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase ${
                      invoice.status === "paid"
                        ? "bg-stamp-soft text-stamp-ink"
                        : "bg-ochre-soft text-ochre-ink"
                    }`}
                  >
                    {invoice.status}
                  </span>
                )}
              </div>
              {isReceipt && data.reference_no && (
                <div className="text-[11px] font-mono text-ink-muted mt-1">
                  Ref: {data.reference_no}
                </div>
              )}
            </div>
          </div>

          <table className="w-full text-xs text-left mb-6 border-y border-rule print-keep">
            <thead>
              <tr className="border-b border-rule text-ink-muted uppercase tracking-wider bg-well">
                <th className="py-2.5 px-3 font-semibold">Fee Particulars</th>
                <th className="py-2.5 px-3 text-right font-semibold">Amount (INR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              <tr>
                <td className="py-3 px-3 font-medium text-ink">
                  {invoice.title || "Tuition & Coaching Fee"}
                </td>
                <td className="py-3 px-3 text-right tnum font-semibold text-ink">
                  {formatCurrency(isReceipt ? data.amount : taxablePaise)}
                </td>
              </tr>
              {hasGst && (
                <tr>
                  <td className="py-3 px-3 text-ink">
                    GST @ {gstRate}%
                    {gstin ? <span className="text-ink-muted"> ({gstin})</span> : null}
                  </td>
                  <td className="py-3 px-3 text-right tnum font-semibold text-ink">
                    {formatCurrency(gstPaise)}
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          <div className="flex flex-col sm:flex-row justify-between items-start gap-4 pb-6 border-b border-rule print-keep">
            <div className="text-xs text-ink-muted max-w-xs leading-relaxed">
              {data.notes
                ? `Note: ${data.notes}`
                : "Issued as an official digital fee correspondence receipt by the institute administration."}
            </div>
            <div className="w-full sm:w-auto sm:min-w-[240px] space-y-1.5 text-xs">
              {hasGst && (
                <div className="flex justify-between gap-8 text-ink-muted">
                  <span>Taxable amount:</span>
                  <span className="tnum text-ink">{formatCurrency(taxablePaise)}</span>
                </div>
              )}
              {hasGst && (
                <div className="flex justify-between gap-8 text-ink-muted">
                  <span>GST @ {gstRate}%:</span>
                  <span className="tnum text-ink">{formatCurrency(gstPaise)}</span>
                </div>
              )}
              <div className="flex justify-between gap-8 text-ink-muted border-t border-rule pt-1.5">
                <span>{isReceipt ? "Total Credited:" : "Invoice Total:"}</span>
                <span className="tnum font-bold text-ink text-sm">
                  {formatCurrency(isReceipt ? data.amount : invoice.amount_due)}
                </span>
              </div>
              {isReceipt && invoice.amount_due && (
                <div className="flex justify-between gap-8 text-ink-muted">
                  <span>Remaining Balance:</span>
                  <span className="tnum font-semibold text-ink">
                    {formatCurrency(
                      Math.max(0, Number(invoice.amount_due) - Number(invoice.amount_paid))
                    )}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="mt-10 flex justify-between items-end text-xs text-ink-muted print-keep">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-ink-subtle">
                Document ID: {isReceipt ? data.receipt_no : invoice.invoice_no}
              </div>
              <div className="text-[11px] text-ink-subtle mt-0.5">Institute Office Seal</div>
            </div>
            <div className="text-right border-t border-rule-strong pt-2 min-w-[160px] text-ink font-medium">
              Authorized Signatory
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
