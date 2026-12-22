"use client";
import { useState } from "react";
import { X, CheckCircle2, AlertCircle, Send, ShieldCheck } from "lucide-react";
import { toast } from "@/components/Toast";
import useDialogKeys from "@/components/ui/useDialogKeys";

const PRESET_TOP_UPS = [500, 1000, 2500, 5000];

/**
 * Managed allowance-increase request modal.
 * Keeps provider details and subscription pricing completely hidden from client institutes.
 */
export default function PlanUpgradeModal({
  isOpen,
  onClose,
  quotaRemaining = 0,
  effectiveLimit = 12000,
}) {
  const [requestedMessages, setRequestedMessages] = useState(1000);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  function handleClose() {
    setSubmitted(false);
    setErrorMsg("");
    setNotes("");
    onClose();
  }

  useDialogKeys(isOpen, handleClose);

  if (!isOpen) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg("");

    try {
      const res = await fetch("/api/quota/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requested_messages: requestedMessages,
          notes,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Unable to submit request");
      }

      setSubmitted(true);
      toast.success("Allowance request sent to your account manager.");
    } catch (err) {
      setErrorMsg(err.message || "Failed to submit allowance request");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-deep/80 flex items-center justify-center p-4 modal-fade"
      role="dialog"
      aria-modal="true"
      aria-label="Request Yearly Credit Allowance Increase"
    >
      <div className="w-full rounded-[10px] border border-light/15 bg-surface-1 max-w-md overflow-hidden shadow-modal">
        <div className="flex items-center justify-between px-5 py-4 border-b border-light/10 bg-deep">
          <div>
            <h3 className="text-[22px] font-extrabold tracking-[-0.02em] text-light">
              Request Extra Credit Allowance
            </h3>
            <p className="text-xs text-light-muted">
              Current yearly credit limit: <strong className="tnum">{effectiveLimit.toLocaleString("en-IN")}</strong> · Leftover:{" "}
              <strong className="tnum">{Math.max(0, quotaRemaining).toLocaleString("en-IN")}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close allowance request modal"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-md text-light-muted hover:text-light hover:bg-surface-2"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6">
          {submitted ? (
            <div className="text-center py-4 space-y-4">
              <div className="w-11 h-11 rounded-full bg-accent-soft text-light flex items-center justify-center mx-auto border border-accent/20">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h4 className="text-[22px] font-extrabold tracking-[-0.02em] text-light">Request Received</h4>
                <p className="text-xs text-light-muted leading-relaxed">
                  Your account manager has been notified and will raise your institute&apos;s yearly
                  WhatsApp credit limit shortly.
                </p>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="px-6 min-h-[44px] btn-solid rounded-md text-xs font-semibold"
              >
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-light mb-2">
                  Additional Credits Needed This Year
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-2.5">
                  {PRESET_TOP_UPS.map((amt) => (
                    <button
                      type="button"
                      key={amt}
                      onClick={() => setRequestedMessages(amt)}
                      className={`min-h-[44px] rounded-md text-xs tnum font-semibold border tnum ${
                        requestedMessages === amt
                          ? "bg-accent text-deep border-accent"
                          : "bg-deep text-light border-light/20 hover:bg-surface-2"
                      }`}
                    >
                      +{amt.toLocaleString("en-IN")}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={100}
                  step={50}
                  value={requestedMessages}
                  onChange={(e) => setRequestedMessages(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full panel px-3 min-h-[44px] tnum text-sm text-light focus:outline-none focus:border-accent tnum"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-light mb-1">
                  Note for Account Manager (Optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={350}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Need extra credits for unit test result notices this year"
                  className="w-full panel p-3 text-xs text-light placeholder:text-light-subtle focus:outline-none focus:border-accent resize-none"
                />
              </div>

              {errorMsg && (
                <div className="flex items-center gap-2 p-3 bg-danger-soft border border-danger/25 rounded-md text-danger text-xs">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-light/10">
                <div className="flex items-center gap-1.5 text-[11px] text-light-muted">
                  <ShieldCheck className="w-3.5 h-3.5 text-light shrink-0" />
                  <span>Handled by platform support</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleClose}
                    disabled={submitting}
                    className="px-4 min-h-[44px] text-xs font-semibold text-light-muted hover:text-light rounded-md border border-light/10 bg-deep"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || requestedMessages <= 0}
                    className="px-4 min-h-[44px] btn-solid rounded-md text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{submitting ? "Sending..." : "Send Request"}</span>
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
