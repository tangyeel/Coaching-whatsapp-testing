"use client";
import { useState } from "react";
import { X, CheckCircle2, AlertCircle, Zap, ShieldCheck } from "lucide-react";
import { PLAN_LIST } from "@/lib/plans";
import { toast } from "@/components/Toast";
import useDialogKeys from "@/components/ui/useDialogKeys";

export default function PlanUpgradeModal({
  isOpen,
  onClose,
  currentTier,
  onUpgradeSuccess,
}) {
  const [selectedTier, setSelectedTier] = useState("growth");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useDialogKeys(isOpen, onClose);

  if (!isOpen) return null;

  async function handleProceedPayment() {
    setLoading(true);
    setErrorMsg("");

    try {
      const res = await fetch("/api/payments/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan_tier: selectedTier }),
      });

      const orderData = await res.json();
      if (!res.ok || !orderData.success) {
        throw new Error(orderData.error || "Failed to initialize order");
      }

      if (orderData.mock || !window.Razorpay) {
        if (!window.Razorpay) {
          const script = document.createElement("script");
          script.src = "https://checkout.razorpay.com/v1/checkout.js";
          script.async = true;
          document.body.appendChild(script);
        }

        const verifyRes = await fetch("/api/payments/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            razorpay_order_id: orderData.order_id,
            razorpay_payment_id: `pay_test_${Date.now()}`,
            razorpay_signature: "mock_signature",
            plan_tier: selectedTier,
          }),
        });

        const verifyData = await verifyRes.json();
        if (!verifyRes.ok || !verifyData.success) {
          throw new Error(verifyData.error || "Payment verification failed");
        }

        toast.success(verifyData.message || "Plan upgraded successfully!");
        if (onUpgradeSuccess) onUpgradeSuccess(verifyData.institute);
        onClose();
        return;
      }

      const options = {
        key: orderData.key_id,
        amount: orderData.amount,
        currency: orderData.currency,
        name: "CoachingPulse",
        description: `Upgrade to ${orderData.plan_name}`,
        order_id: orderData.order_id,
        handler: async function (response) {
          try {
            const vRes = await fetch("/api/payments/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                plan_tier: selectedTier,
              }),
            });
            const vData = await vRes.json();
            if (vData.success) {
              toast.success("Subscription upgraded successfully!");
              if (onUpgradeSuccess) onUpgradeSuccess(vData.institute);
              onClose();
            } else {
              toast.error(vData.error || "Verification failed");
            }
          } catch (vErr) {
            toast.error(vErr.message);
          }
        },
        theme: {
          color: "#4F46E5",
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch (err) {
      setErrorMsg(err.message || "Payment initiation failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4 modal-fade"
      role="dialog"
      aria-modal="true"
      aria-label="Upgrade Institute Plan"
    >
      <div className="panel-strong w-full max-w-4xl overflow-hidden shadow-sheet-lg max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-rule bg-paper shrink-0">
          <div>
            <h3 className="font-serif text-lg font-medium text-ink">
              Select Plan &amp; Monthly WhatsApp Allowance
            </h3>
            <p className="text-xs text-ink-muted">
              Applicable taxes (18% GST) apply per plan. Instant Razorpay plan activation.
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close upgrade modal"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-md text-ink-muted hover:text-ink hover:bg-well"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6 overflow-y-auto flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {PLAN_LIST.map((plan) => {
              const isCurrent = currentTier === plan.tier;
              const isSelected = selectedTier === plan.tier;

              return (
                <button
                  type="button"
                  key={plan.tier}
                  disabled={isCurrent}
                  onClick={() => !isCurrent && setSelectedTier(plan.tier)}
                  className={`p-4 rounded-md border text-left flex flex-col justify-between ${
                    isSelected
                      ? "bg-stamp-soft/60 border-stamp ring-1 ring-stamp"
                      : isCurrent
                      ? "bg-well border-rule opacity-60 cursor-not-allowed"
                      : "bg-paper border-rule hover:border-rule-strong"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold text-sm text-ink">{plan.label}</span>
                      {isCurrent && (
                        <span className="text-[11px] px-2 py-0.5 rounded-md bg-sheet border border-rule text-ink-muted font-mono uppercase">
                          Current
                        </span>
                      )}
                    </div>
                    <div className="text-xl font-bold text-ink tnum">
                      ₹{plan.price_inr.toLocaleString("en-IN")}
                      <span className="text-xs text-ink-muted font-normal">/mo</span>
                    </div>
                    <div className="text-xs text-stamp-ink font-medium mt-1 tnum">
                      {plan.quota.toLocaleString("en-IN")} WhatsApp msgs / mo
                    </div>

                    <ul className="mt-4 space-y-1.5 text-[11px] text-ink-muted">
                      {plan.features.slice(0, 4).map((f, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-stamp-ink shrink-0 mt-0.5" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-3 mt-4 border-t border-rule">
                    <span
                      className={`block w-full py-1.5 rounded text-center text-xs font-semibold ${
                        isSelected
                          ? "bg-stamp text-white"
                          : isCurrent
                          ? "text-ink-subtle"
                          : "bg-sheet border border-rule text-ink"
                      }`}
                    >
                      {isCurrent ? "Active Plan" : isSelected ? "Selected" : "Choose Tier"}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {errorMsg && (
            <div className="flex items-center gap-2 p-3 bg-terracotta-soft border border-terracotta/25 rounded-md text-terracotta-ink text-xs">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 px-6 py-4 border-t border-rule bg-paper shrink-0">
          <div className="flex items-center gap-2 text-xs text-ink-muted">
            <ShieldCheck className="w-4 h-4 text-stamp-ink shrink-0" />
            <span>UPI, NetBanking &amp; Cards via Razorpay · Cancel anytime</span>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 min-h-[44px] text-xs font-semibold text-ink-muted hover:text-ink rounded-md border border-rule bg-sheet"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleProceedPayment}
              disabled={loading || selectedTier === currentTier}
              className="flex-1 sm:flex-none px-6 min-h-[44px] bg-stamp hover:bg-stamp-hover disabled:opacity-50 text-white font-semibold text-xs rounded-md flex items-center justify-center gap-2"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>{loading ? "Preparing Checkout..." : "Activate Selected Plan"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
