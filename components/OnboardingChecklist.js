"use client";
import { useState } from "react";
import {
  CheckCircle2,
  Circle,
  ArrowRight,
  X,
  Palette,
  KeyRound,
  Layers,
  UserPlus,
  Receipt,
  CheckCheck,
  AlertCircle,
} from "lucide-react";
import PhoneInputIN, { isValidIndianMobile } from "@/components/ui/PhoneInputIN";

export default function OnboardingChecklist({
  institute,
  students = [],
  studentCount = null,
  batches = [],
  invoices = [],
  onNavigate,
  onInstituteUpdate,
}) {
  const [dismissing, setDismissing] = useState(false);
  const [error, setError] = useState("");
  const [sendingTest, setSendingTest] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [testPhone, setTestPhone] = useState(() =>
    String(institute?.contact_whatsapp || institute?.contact_phone || "")
      .replace(/\D/g, "")
      .slice(-10)
  );

  if (!institute) return null;

  const dismissed = Boolean(institute.onboarding_dismissed_at);
  if (dismissed) return null;

  const waVerified = Boolean(institute.whatsapp_verified_at);

  const hasLogo = Boolean(institute.logo_url);
  const hasBatches = batches.filter((b) => !b.deleted_at).length > 0;
  const hasStudents =
    studentCount !== null
      ? studentCount > 0
      : students.filter((s) => !s.deleted_at).length > 0;
  const hasInvoices = invoices.length > 0;

  async function handleDismiss() {
    setDismissing(true);
    setError("");
    try {
      const res = await fetch("/api/institutes/onboarding", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dismissed: true }),
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.data?.onboarding_dismissed_at) {
        setError(json.error || "The dismissal was not saved. Please try again.");
        return;
      }
      onInstituteUpdate?.(json.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setDismissing(false);
    }
  }

  async function handleSendTest() {
    if (!isValidIndianMobile(testPhone)) {
      setTestResult({ success: false, error: "Enter a valid 10-digit Indian mobile number." });
      return;
    }
    setSendingTest(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/whatsapp/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ test_to_phone: `91${testPhone}` }),
      });
      const json = await res.json();
      if (json.success && json.whatsapp_verified_at) {
        setTestResult(json);
        onInstituteUpdate?.({ whatsapp_verified_at: json.whatsapp_verified_at });
      } else if (json.success) {
        // Provider accepted the message but the stamp did not persist, so the
        // step must not look complete.
        setTestResult({
          success: false,
          error:
            "Message sent, but the verification was not saved. Apply the latest database migration and try again.",
        });
      } else {
        setTestResult(json);
      }
    } catch (err) {
      setTestResult({ success: false, error: err.message });
    } finally {
      setSendingTest(false);
    }
  }

  const steps = [
    {
      id: "branding",
      title: "Set Institute Branding",
      desc: "Upload logo and accent colour for receipts and report cards",
      isDone: hasLogo,
      tab: "settings",
      icon: Palette,
    },
    {
      id: "whatsapp",
      title: "Verify WhatsApp Dispatch",
      desc: "Send a real test alert to confirm parent delivery",
      isDone: waVerified,
      tab: "settings",
      icon: KeyRound,
      isTest: true,
    },
    {
      id: "batches",
      title: "Create First Batch",
      desc: "Define academic cohorts such as Class 10 Morning",
      isDone: hasBatches,
      tab: "batches",
      icon: Layers,
    },
    {
      id: "students",
      title: "Enroll Students",
      desc: "Add students manually or import a roster from Excel or CSV",
      isDone: hasStudents,
      tab: "students",
      icon: UserPlus,
    },
    {
      id: "invoices",
      title: "Issue First Fee Invoice",
      desc: "Create tuition dues and preview the printable A4 receipt",
      isDone: hasInvoices,
      tab: "fees",
      icon: Receipt,
    },
  ];

  const completedCount = steps.filter((s) => s.isDone).length;
  const progressFraction = completedCount / steps.length;

  if (completedCount === steps.length) {
    return (
      <div className="p-5 bg-stamp-soft border border-stamp/25 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4 fade-in">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-md bg-stamp text-white flex items-center justify-center shrink-0">
            <CheckCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
              <span>Institute Setup Complete</span>
              <span className="px-2 py-0.5 rounded-md text-[11px] bg-sheet text-stamp-ink font-mono font-semibold border border-stamp/20 tnum">
                5 / 5
              </span>
            </h3>
            <p className="text-xs text-ink-muted mt-0.5">
              Branding, verified dispatch, batch rosters, and billing stationery are configured.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          disabled={dismissing}
          className="text-xs font-medium text-ink px-3 min-h-[44px] sm:min-h-[38px] rounded-md bg-sheet border border-rule disabled:opacity-50"
        >
          {dismissing ? "Dismissing..." : "Dismiss"}
        </button>
      </div>
    );
  }

  return (
    <div className="p-5 sm:p-6 panel space-y-4 fade-in">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-serif text-lg font-medium text-ink">
              Institute Setup Checklist
            </h3>
            <span className="text-xs font-mono text-stamp-ink bg-stamp-soft border border-stamp/20 px-2 py-0.5 rounded-md tnum">
              {completedCount} of {steps.length} done
            </span>
          </div>
          <p className="text-xs text-ink-muted">
            Five steps to prepare attendance roll-call, WhatsApp notices, and printable stationery.
            Progress is saved for the whole institute, not just this browser.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          disabled={dismissing}
          title="Dismiss Checklist"
          aria-label="Dismiss setup checklist"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-md text-ink-subtle hover:text-ink hover:bg-well disabled:opacity-50"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="w-full bg-well rounded-full h-1.5 overflow-hidden">
        <div
          className="h-full bg-stamp origin-left transition-transform duration-300 ease-out"
          style={{ transform: `scaleX(${progressFraction})` }}
        />
      </div>

      {error && (
        <div className="p-3 bg-terracotta-soft border border-terracotta/25 rounded-md text-xs text-terracotta-ink flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 pt-1">
        {steps.map((step) => {
          const showTestForm = step.isTest && !step.isDone;
          return (
            <div
              key={step.id}
              className={`p-3.5 rounded-md border flex flex-col justify-between ${
                showTestForm ? "sm:col-span-2" : ""
              } ${step.isDone ? "bg-paper border-rule opacity-75" : "bg-sheet border-rule"}`}
            >
              <div className="flex items-start gap-2.5">
                {step.isDone ? (
                  <CheckCircle2 className="w-4 h-4 text-stamp-ink shrink-0 mt-0.5" />
                ) : (
                  <Circle className="w-4 h-4 text-rule-strong shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 flex-1">
                  <div
                    className={`text-xs font-semibold ${
                      step.isDone ? "text-ink-muted line-through" : "text-ink"
                    }`}
                  >
                    {step.title}
                  </div>
                  <div className="text-[11px] text-ink-muted mt-1 leading-snug">{step.desc}</div>
                </div>
              </div>

              {showTestForm && (
                <div className="mt-3 space-y-2">
                  <PhoneInputIN
                    id="onboarding-wa-phone"
                    label="Test recipient (guardian or your own number)"
                    value={testPhone}
                    onChange={setTestPhone}
                    required
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSendTest}
                      disabled={sendingTest}
                      className="inline-flex items-center gap-1.5 px-3 min-h-[44px] bg-ink text-white rounded-md text-[11px] font-semibold disabled:opacity-50"
                    >
                      {sendingTest ? "Sending test..." : "Send test message"}
                    </button>
                    {testResult?.success && (
                      <span className="text-[11px] font-semibold text-stamp-ink">
                        Delivered to {testPhone}. Step complete.
                      </span>
                    )}
                  </div>
                  {testResult && !testResult.success && (
                    <p className="text-[11px] text-terracotta-ink leading-snug">
                      {testResult.error || "Test message failed."}
                    </p>
                  )}
                </div>
              )}

              <div className="mt-3 pt-2 border-t border-rule flex items-center justify-between text-xs">
                <span className="text-[11px] font-mono text-ink-subtle uppercase tracking-wider">
                  {step.isDone ? "Complete" : "Pending"}
                </span>

                {!step.isDone && onNavigate && !step.isTest && (
                  <button
                    type="button"
                    onClick={() => onNavigate(step.tab)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-stamp-ink hover:text-stamp-hover"
                  >
                    <span>Open</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
