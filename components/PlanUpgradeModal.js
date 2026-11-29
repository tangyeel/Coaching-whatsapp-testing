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
  effectiveLimit = 500,
}) {
  const [requestedMessages, setRequestedMessages] = useState(1000);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useDialogKeys(isOpen, onClose);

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

  function handleClose() {
    setSubmitted(false);
    setErrorMsg("");
    setNotes("");
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4 modal-fade"
      role="dialog"
      aria-modal="true"
      aria-label="Request Monthly Allowance Increase"
    >
      <div className="panel-strong w-full max-w-md overflow-hidden shadow-sheet-lg">
        <div className="flex items-center justify-between px-5 py-4 border-b border-rule bg-paper">
          <div>
            <h3 className="font-serif text-lg font-medium text-ink">
              Request Extra Message Allowance
            </h3>
            <p className="text-xs text-ink-muted">
              Current cycle limit: <strong className="tnum">{effectiveLimit.toLocaleString("en-IN")}</strong> · Leftover:{" "}
              <strong className="tnum">{Math.max(0, quotaRemaining).toLocaleString("en-IN")}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close allowance request modal"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-md text-ink-muted hover:text-ink hover:bg-well"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6">
          {submitted ? (
            <div className="text-center py-4 space-y-4">
              <div className="w-11 h-11 rounded-full bg-stamp-soft text-stamp-ink flex items-center justify-center mx-auto border border-stamp/20">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h4 className="font-serif text-lg font-medium text-ink">Request Received</h4>
                <p className="text-xs text-ink-muted leading-relaxed">
                  Your account manager has been notified and will raise your institute&apos;s monthly
                  WhatsApp limit shortly.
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
                <label className="block text-xs font-semibold text-ink mb-2">
                  Additional Messages Needed This Cycle
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-2.5">
                  {PRESET_TOP_UPS.map((amt) => (
                    <button
                      type="button"
                      key={amt}
                      onClick={() => setRequestedMessages(amt)}
                      className={`min-h-[40px] rounded-md text-xs font-mono font-semibold border tnum ${
                        requestedMessages === amt
                          ? "bg-stamp text-white border-stamp"
                          : "bg-paper text-ink border-rule-strong hover:bg-well"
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
                  className="w-full panel px-3 min-h-[42px] font-mono text-sm text-ink focus:outline-none focus:border-stamp tnum"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink mb-1">
                  Note for Account Manager (Optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={350}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Need extra messages for unit test result notices this week"
                  className="w-full panel p-3 text-xs text-ink placeholder:text-ink-subtle focus:outline-none focus:border-stamp resize-none"
                />
              </div>

              {errorMsg && (
                <div className="flex items-center gap-2 p-3 bg-terracotta-soft border border-terracotta/25 rounded-md text-terracotta-ink text-xs">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-rule">
                <div className="flex items-center gap-1.5 text-[11px] text-ink-muted">
                  <ShieldCheck className="w-3.5 h-3.5 text-stamp-ink shrink-0" />
                  <span>Handled by platform support</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleClose}
                    disabled={submitting}
                    className="px-4 min-h-[42px] text-xs font-semibold text-ink-muted hover:text-ink rounded-md border border-rule bg-paper"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || requestedMessages <= 0}
                    className="px-4 min-h-[42px] btn-solid rounded-md text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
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
