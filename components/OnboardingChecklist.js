"use client";
import { useState, useEffect } from "react";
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
} from "lucide-react";

export default function OnboardingChecklist({
  institute,
  students = [],
  batches = [],
  invoices = [],
  onNavigate,
}) {
  const [dismissed, setDismissed] = useState(false);
  const [waVerified, setWaVerified] = useState(false);

  useEffect(() => {
    if (!institute?.id) return;
    try {
      const isDismissed = localStorage.getItem(`checklist_dismissed_${institute.id}`) === "true";
      const isWaDone = localStorage.getItem(`checklist_wa_verified_${institute.id}`) === "true";
      if (isDismissed) setDismissed(true);
      if (isWaDone) setWaVerified(true);
    } catch (e) {
      // Ignore storage failures
    }
  }, [institute?.id]);

  if (dismissed || !institute) return null;

  const hasLogo = Boolean(institute.logo_url);
  const hasBatches = batches.filter((b) => !b.deleted_at).length > 0;
  const hasStudents = students.filter((s) => !s.deleted_at).length > 0;
  const hasInvoices = invoices.length > 0;

  const steps = [
    {
      id: "branding",
      title: "Set Institute Branding",
      desc: "Upload logo and accent color for receipts and report cards",
      isDone: hasLogo,
      tab: "settings",
      icon: Palette,
    },
    {
      id: "whatsapp",
      title: "Verify WhatsApp Dispatch",
      desc: "Send a test message to verify cloud API connectivity",
      isDone: waVerified,
      tab: "settings",
      icon: KeyRound,
      customAction: () => {
        const next = !waVerified;
        setWaVerified(next);
        try {
          localStorage.setItem(`checklist_wa_verified_${institute.id}`, next ? "true" : "false");
        } catch (e) {}
      },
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
      desc: "Add students manually or import roster via .xlsx spreadsheet",
      isDone: hasStudents,
      tab: "students",
      icon: UserPlus,
    },
    {
      id: "invoices",
      title: "Issue First Fee Invoice",
      desc: "Create tuition dues and preview printable A4 receipt",
      isDone: hasInvoices,
      tab: "fees",
      icon: Receipt,
    },
  ];

  const completedCount = steps.filter((s) => s.isDone).length;
  const progressFraction = completedCount / steps.length;

  function handleDismiss() {
    setDismissed(true);
    try {
      localStorage.setItem(`checklist_dismissed_${institute.id}`, "true");
    } catch (e) {}
  }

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
              <span className="px-2 py-0.5 rounded text-[11px] bg-sheet text-stamp font-mono font-semibold border border-stamp/20 tnum">
                5 / 5
              </span>
            </h3>
            <p className="text-xs text-ink-muted mt-0.5">
              Branding, batch rosters, and billing stationery are configured for daily operations.
            </p>
          </div>
        </div>
        <button
          onClick={handleDismiss}
          className="text-xs font-medium text-ink hover:text-stamp px-3 min-h-[44px] sm:min-h-[38px] rounded-md bg-sheet border border-rule"
        >
          Dismiss
        </button>
      </div>
    );
  }

  return (
    <div className="p-5 sm:p-6 bg-sheet border border-rule rounded-lg space-y-4 fade-in">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-serif text-lg font-medium text-ink">
              Institute Setup Checklist
            </h3>
            <span className="text-xs font-mono text-stamp bg-stamp-soft border border-stamp/20 px-2 py-0.5 rounded tnum">
              {completedCount} of {steps.length} done
            </span>
          </div>
          <p className="text-xs text-ink-muted">
            Complete these five steps to prepare attendance roll-call, WhatsApp notices, and printable stationery.
          </p>
        </div>

        <button
          onClick={handleDismiss}
          title="Dismiss Checklist"
          aria-label="Dismiss setup checklist"
          className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded-md text-ink-subtle hover:text-ink hover:bg-well"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* GPU-composited Progress Bar (transform scaleX, zero width animation) */}
      <div className="w-full bg-well rounded-full h-1.5 overflow-hidden">
        <div
          className="h-full bg-stamp origin-left transition-transform duration-300 ease-out"
          style={{ transform: `scaleX(${progressFraction})` }}
        />
      </div>

      {/* Steps */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-1">
        {steps.map((step) => {
          return (
            <div
              key={step.id}
              className={`p-3.5 rounded-md border flex flex-col justify-between transition-colors ${
                step.isDone
                  ? "bg-paper border-rule opacity-75"
                  : "bg-sheet border-rule hover:border-rule-strong"
              }`}
            >
              <div className="flex items-start gap-2.5">
                {step.isDone ? (
                  <CheckCircle2 className="w-4 h-4 text-stamp shrink-0 mt-0.5" />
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

              <div className="mt-3 pt-2 border-t border-rule flex items-center justify-between text-xs">
                {step.customAction ? (
                  <button
                    onClick={step.customAction}
                    className="text-[11px] font-medium text-ink-muted hover:text-ink underline"
                  >
                    {step.isDone ? "Mark Unverified" : "Mark Verified"}
                  </button>
                ) : (
                  <span className="text-[10px] font-mono text-ink-subtle uppercase tracking-wider">
                    {step.isDone ? "Complete" : "Pending"}
                  </span>
                )}

                {!step.isDone && onNavigate && (
                  <button
                    onClick={() => onNavigate(step.tab)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-stamp hover:text-stamp-hover"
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
