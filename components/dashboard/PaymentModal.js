"use client";
import { X } from "lucide-react";
import ToggleSquash from "@/components/ui/ToggleSquash";
import { PAYMENT_MODE_OPTIONS, formatPaymentModeLabel } from "@/lib/feeReceipt.mjs";
import { INPUT_CLASS } from "@/lib/uiClasses.mjs";
import { formatCurrency } from "@/lib/utils";

export default function PaymentModal({
  selectedInvoiceForPayment, setShowPaymentModal, paymentForm, setPaymentForm,
  recordingPayment, handleRecordPayment, isQuotaReached, hideMessaging=false,
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-payment-modal-title"
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-deep/80 p-4 modal-fade sm:items-center"
    >
      <div className="my-auto max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto rounded-[10px] border border-light/15 bg-surface-1 p-6 shadow-modal">
        <div className="flex items-center justify-between border-b border-light/10 pb-3">
          <h3 id="record-payment-modal-title" className="text-[22px] sm:text-[26px] font-extrabold tracking-[-0.02em] text-light">
            Record Fee Payment
          </h3>
          <button
            type="button"
            onClick={() => setShowPaymentModal(false)}
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-light-muted hover:text-light hover:bg-surface-2 rounded-md"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3.5 bg-deep rounded-md border border-light/10 text-xs space-y-1">
          <div>
            <span className="text-light-muted">Invoice:</span>{" "}
            <span className="tnum font-semibold text-light tnum">{selectedInvoiceForPayment.invoice_no}</span>
          </div>
          <div>
            <span className="text-light-muted">Student:</span>{" "}
            <span className="font-semibold text-light">{selectedInvoiceForPayment.student?.full_name}</span>
          </div>
          <div>
            <span className="text-light-muted">Remaining Balance:</span>{" "}
            <span className="font-semibold text-light-muted tnum">
              {formatCurrency(Number(selectedInvoiceForPayment.amount_due) - Number(selectedInvoiceForPayment.amount_paid))}
            </span>
          </div>
        </div>

        <form onSubmit={handleRecordPayment} className="space-y-3">
          <div>
            <label htmlFor="payment-amount" className="block text-xs font-medium text-light-muted mb-1">
              Payment Amount (₹)
            </label>
            <input
              id="payment-amount"
              type="number"
              step="0.01"
              min="0.01"
              required
              value={paymentForm.amount}
              onChange={e => setPaymentForm({ ...paymentForm, amount: e.target.value })}
              className={`${INPUT_CLASS} tnum`}
            />
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-light-muted">
              Payment Type
            </span>
            <div
              role="group"
              aria-label="Payment type"
              className="grid grid-cols-2 gap-2 sm:grid-cols-3"
            >
              {PAYMENT_MODE_OPTIONS.map((mode) => {
                const selected = paymentForm.payment_mode === mode.value;
                return (
                  <button
                    key={mode.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setPaymentForm({ ...paymentForm, payment_mode: mode.value })}
                    className={`min-h-[44px] rounded-md border px-3 text-xs font-semibold ${
                      selected
                        ? "border-accent/50 bg-accent-soft text-light"
                        : "border-light/15 bg-deep text-light-muted hover:border-light/30 hover:text-light"
                    }`}
                  >
                    {mode.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="payment-reference" className="block text-xs font-medium text-light-muted mb-1">
              Reference / Transaction # (Optional)
            </label>
            <input
              id="payment-reference"
              type="text"
              placeholder="UPI Txn ID, Cheque #, or Receipt Ref"
              value={paymentForm.reference_no}
              onChange={e => setPaymentForm({ ...paymentForm, reference_no: e.target.value })}
              className={INPUT_CLASS}
            />
          </div>

          {!hideMessaging && <div className="rounded-md border border-light/10 bg-deep p-3.5">
            <ToggleSquash
              checked={Boolean(paymentForm.send_whatsapp)}
              disabled={!selectedInvoiceForPayment?.student?.guardian_phone || isQuotaReached}
              onChange={() =>
                setPaymentForm((prev) => ({ ...prev, send_whatsapp: !prev.send_whatsapp }))
              }
              label="Send WhatsApp receipt to parent"
            />
            <p className="tnum mt-1 text-[11px] text-light-muted">
              {!selectedInvoiceForPayment?.student?.guardian_phone
                ? "No guardian phone number saved for this student."
                : isQuotaReached
                ? "Yearly credit allowance reached. Receipt will still be saved for printing."
                : `Sends amount, ${formatPaymentModeLabel(paymentForm.payment_mode)}, and receipt number to ${selectedInvoiceForPayment.student.guardian_phone}.`}
            </p>
          </div>}

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowPaymentModal(false)}
              className="btn-secondary flex-1"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={recordingPayment}
              className="btn-primary flex-1"
            >
              {recordingPayment
                ? paymentForm.send_whatsapp
                  ? "Saving & sending..."
                  : "Saving..."
                : paymentForm.send_whatsapp
                ? "Save & Send Receipt"
                : "Save Payment"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
