"use client";
import { useState } from "react";
import {
  CheckCircle2,
  Circle,
  ArrowRight,
  X,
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
      title: "Set branding",
      desc: "Upload a logo and accent colour for receipts and report cards",
      isDone: hasLogo,
      tab: "settings",
    },
    {
      id: "whatsapp",
      title: "Verify WhatsApp dispatch",
      desc: "Send a real test alert to confirm parent delivery",
      isDone: waVerified,
      tab: "settings",
      isTest: true,
    },
    {
      id: "batches",
      title: "Create first batch",
      desc: "Define cohorts such as Class 10 Morning",
      isDone: hasBatches,
      tab: "batches",
    },
    {
      id: "students",
      title: "Enroll students",
      desc: "Add students by hand or import a roster from Excel or CSV",
      isDone: hasStudents,
      tab: "students",
    },
    {
      id: "invoices",
      title: "Issue first fee invoice",
      desc: "Create dues and preview the printable A4 receipt",
      isDone: hasInvoices,
      tab: "fees",
    },
  ];

  const completedCount = steps.filter((s) => s.isDone).length;
  const progressFraction = completedCount / steps.length;

  if (completedCount === steps.length) {
    return (
      <div className="space-y-3 border-y border-light/10 py-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-accent/40 text-accent">
              <CheckCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h3 className="text-base font-extrabold tracking-[-0.02em] text-light">
                Setup complete · 5 of 5
              </h3>
              <p className="text-sm text-light-muted">
                Branding, verified dispatch, batch rosters, and billing stationery are configured.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            disabled={dismissing}
            className="btn-secondary shrink-0"
          >
            {dismissing ? "Dismissing..." : "Dismiss"}
          </button>
        </div>
        {error ? (
          <p className="text-xs font-medium text-danger" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  const verifyStep = steps.find((step) => step.isTest);
  const showVerifyForm = verifyStep && !verifyStep.isDone;
  const gridSteps = showVerifyForm ? steps.filter((step) => !step.isTest) : steps;

  return (
    <section className="border-y border-light/10 py-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
            Setup · {completedCount} of {steps.length} done
          </p>
          <h3 className="mt-1.5 text-[22px] font-extrabold tracking-[-0.02em] text-light sm:text-[26px]">
            Finish setting up the institute
          </h3>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-light-muted">
            Five steps to prepare roll-call, WhatsApp notices, and printable stationery. Progress
            is saved for the whole institute.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          disabled={dismissing}
          title="Dismiss checklist"
          aria-label="Dismiss setup checklist"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-light-muted hover:bg-surface-2 hover:text-light disabled:opacity-50"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
        <div
          className="h-full origin-left rounded-full bg-accent transition-transform duration-300 ease-out"
          style={{ transform: `scaleX(${progressFraction})` }}
        />
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-center gap-2 rounded-lg border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-[13px] font-medium text-danger"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {showVerifyForm && (
        <div className="mt-5 rounded-[10px] border border-light/10 bg-surface-1 p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <Circle className="mt-0.5 h-4 w-4 shrink-0 text-light-subtle" aria-hidden="true" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-light">{verifyStep.title}</div>
              <p className="mt-0.5 text-[13px] leading-relaxed text-light-muted">
                {verifyStep.desc}
              </p>
            </div>
          </div>
          <div className="mt-4 space-y-3 sm:max-w-md">
            <PhoneInputIN
              id="onboarding-wa-phone"
              label="Test recipient (guardian or your own number)"
              value={testPhone}
              onChange={setTestPhone}
              required
            />
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleSendTest}
                disabled={sendingTest}
                className="btn-primary"
              >
                {sendingTest ? "Sending test..." : "Send test message"}
              </button>
              {testResult?.success && (
                <span className="text-[13px] font-semibold text-accent">
                  Delivered to {testPhone}. Step complete.
                </span>
              )}
            </div>
            {testResult && !testResult.success && (
              <p className="text-[13px] leading-snug text-danger">
                {testResult.error || "Test message failed."}
              </p>
            )}
          </div>
        </div>
      )}

      <div className="mt-3 grid grid-cols-1 gap-x-10 md:grid-cols-2">
        {gridSteps.map((step) => (
          <div key={step.id} className="border-b border-light/10 py-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                {step.isDone ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                ) : (
                  <Circle className="mt-0.5 h-4 w-4 shrink-0 text-light-subtle" aria-hidden="true" />
                )}
                <div className="min-w-0">
                  <div
                    className={`text-sm font-semibold ${
                      step.isDone ? "text-light-muted" : "text-light"
                    }`}
                  >
                    {step.title}
                  </div>
                  <div className="mt-1 text-[13px] leading-relaxed text-light-muted">
                    {step.desc}
                  </div>
                </div>
              </div>
              {!step.isDone && onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate(step.tab)}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-md px-2 text-[13px] font-semibold text-light hover:bg-surface-2 hover:text-accent"
                >
                  <span>Open</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
