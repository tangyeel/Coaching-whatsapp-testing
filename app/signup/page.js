"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Phone,
  ShieldCheck,
} from "lucide-react";
import { PLANS, PLAN_LIST, getPlanDetails } from "@/lib/plans";
import { BRAND_FACTS } from "@/lib/content";
import PhoneInputIN, { isValidIndianMobile } from "@/components/ui/PhoneInputIN";
import AuthShell from "@/components/auth/AuthShell";
import ProgressButton from "@/components/ui/ProgressButton";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function FieldError({ id, children }) {
  if (!children) return null;
  return (
    <p id={id} className="text-xs font-medium text-danger" role="alert">
      {children}
    </p>
  );
}

function OnboardingRequestForm() {
  const searchParams = useSearchParams();
  const planParam = (searchParams.get("plan") || "").toLowerCase();

  const [formData, setFormData] = useState({
    institute_name: "",
    contact_name: "",
    contact_phone: "",
    contact_email: "",
    student_count_estimate: "",
    plan_tier: PLANS[planParam] ? planParam : "growth",
    notes: "",
    website: "",
  });

  const [agreed, setAgreed] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [errorMsg, setErrorMsg] = useState("");
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (planParam && PLANS[planParam]) {
      setFormData((prev) => ({ ...prev, plan_tier: planParam }));
    }
  }, [planParam]);

  const selectedPlan = getPlanDetails(formData.plan_tier);

  function validateField(name, val) {
    if (name === "institute_name") {
      return val.trim().length >= 2 ? "" : "Enter your institute or coaching centre name.";
    }
    if (name === "contact_name") {
      return val.trim().length >= 2 ? "" : "Enter your full name.";
    }
    if (name === "contact_phone") {
      return isValidIndianMobile(val)
        ? ""
        : "Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.";
    }
    if (name === "contact_email") {
      return EMAIL_RE.test(val.trim()) ? "" : "Enter a valid email address so we can send your setup link.";
    }
    return "";
  }

  function updateField(name, value) {
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => ({ ...prev, [name]: "" }));
    }
    if (errorMsg) setErrorMsg("");
  }

  function blurField(name) {
    setFieldErrors((prev) => ({
      ...prev,
      [name]: validateField(name, formData[name]),
    }));
  }

  async function handleSubmit() {
    const nextErrors = {
      institute_name: validateField("institute_name", formData.institute_name),
      contact_name: validateField("contact_name", formData.contact_name),
      contact_phone: validateField("contact_phone", formData.contact_phone),
      contact_email: validateField("contact_email", formData.contact_email),
    };
    setFieldErrors(nextErrors);

    if (Object.values(nextErrors).some(Boolean)) {
      throw new Error("Check the highlighted fields and try again.");
    }

    if (!agreed) {
      throw new Error("Please accept the Terms of Service and Privacy Policy.");
    }

    setErrorMsg("");

    const res = await fetch("/api/demo-requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        institute_name: formData.institute_name.trim(),
        contact_name: formData.contact_name.trim(),
        contact_phone: `+91${formData.contact_phone}`,
        contact_email: formData.contact_email.trim(),
        student_count_estimate: formData.student_count_estimate.trim(),
        plan_tier: formData.plan_tier,
        notes: formData.notes.trim(),
        website: formData.website,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      throw new Error(data.error || "Could not submit your inquiry. Please try again.");
    }

    setSuccess(true);
  }

  return (
    <AuthShell
      backHref="/pricing"
      backLabel="Compare plans"
      maxWidth="max-w-[28rem]"
      footerNote="Workspaces are verified and provisioned directly by our team. 18% GST applies per plan."
    >
      {success ? (
        <div className="fade-in relative rounded-[10px] border border-light/10 bg-surface-1 p-6 sm:p-8">
          <div className="flex h-11 w-11 items-center justify-center rounded-md border border-accent/30 bg-accent-soft text-accent">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-[28px] font-extrabold leading-[1.08] tracking-[-0.02em] text-light sm:text-[32px]">
            Request filled for {formData.institute_name}.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-light-muted">
            Your enquiry for the{" "}
            <strong className="font-extrabold text-light">{selectedPlan.name}</strong> plan has been
            sent to our team. We will contact you on{" "}
            <span className="font-extrabold tracking-tight text-light">
              +91 {formData.contact_phone}
            </span>{" "}
            shortly to onboard your institute and share your setup link.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-light/10 pt-5">
            <Link
              href="/"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-md bg-light px-5 text-sm font-semibold text-deep hover:bg-light/90"
            >
              <span>Back to Home</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            {BRAND_FACTS.supportPhone ? (
              <a
                href={`tel:${BRAND_FACTS.supportPhone.replace(/\s+/g, "")}`}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-md border border-light/15 px-4 text-sm font-semibold text-light hover:border-light/30"
              >
                <Phone className="h-4 w-4 text-accent" aria-hidden="true" />
                <span>Call {BRAND_FACTS.supportPhone}</span>
              </a>
            ) : null}
          </div>
        </div>
      ) : (
        <>
          <div className="mb-6">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
              Institute Enquiry
            </span>
            <h1 className="mt-2 text-[32px] font-extrabold leading-[1.04] tracking-[-0.03em] text-light sm:text-[38px]">
              Submit an institute enquiry.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-light-muted sm:text-base">
              Share your coaching centre details below. We will contact you directly and onboard
              your workspace once verified.
            </p>
          </div>

          <div className="rounded-[10px] border border-light/10 bg-surface-1 p-5 sm:p-6">
            {errorMsg ? (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2.5 rounded-md border border-danger/30 bg-danger-soft px-3.5 py-3 text-sm text-danger"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            ) : null}

            <div className="space-y-4">
              {/* Hidden honeypot for bots */}
              <div className="hidden" aria-hidden="true">
                <label htmlFor="req-website">Website</label>
                <input
                  id="req-website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={formData.website}
                  onChange={(e) => updateField("website", e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="req-institute" className="block text-xs font-semibold uppercase tracking-[0.08em] text-light-muted">
                  Institute / Coaching Name
                </label>
                <input
                  id="req-institute"
                  type="text"
                  required
                  placeholder="e.g. Sankalp Science Academy"
                  value={formData.institute_name}
                  onChange={(e) => updateField("institute_name", e.target.value)}
                  onBlur={() => blurField("institute_name")}
                  className="min-h-[46px] w-full rounded-md border border-light/15 bg-deep px-3.5 text-sm text-light placeholder:text-light-subtle focus:border-accent focus:outline-none"
                />
                <FieldError id="req-institute-err">{fieldErrors.institute_name}</FieldError>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="req-contact" className="block text-xs font-semibold uppercase tracking-[0.08em] text-light-muted">
                  Your Full Name
                </label>
                <input
                  id="req-contact"
                  type="text"
                  required
                  placeholder="e.g. Rajesh Sharma"
                  value={formData.contact_name}
                  onChange={(e) => updateField("contact_name", e.target.value)}
                  onBlur={() => blurField("contact_name")}
                  className="min-h-[46px] w-full rounded-md border border-light/15 bg-deep px-3.5 text-sm text-light placeholder:text-light-subtle focus:border-accent focus:outline-none"
                />
                <FieldError id="req-contact-err">{fieldErrors.contact_name}</FieldError>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="req-phone" className="block text-xs font-semibold uppercase tracking-[0.08em] text-light-muted">
                  Phone / WhatsApp Number
                </label>
                <PhoneInputIN
                  id="req-phone"
                  value={formData.contact_phone}
                  onChange={(val) => updateField("contact_phone", val)}
                  onBlur={() => blurField("contact_phone")}
                  placeholder="98765 43210"
                />
                <FieldError id="req-phone-err">{fieldErrors.contact_phone}</FieldError>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="req-email" className="block text-xs font-semibold uppercase tracking-[0.08em] text-light-muted">
                    Work Email
                  </label>
                  <input
                    id="req-email"
                    type="email"
                    required
                    placeholder="director@academy.in"
                    value={formData.contact_email}
                    onChange={(e) => updateField("contact_email", e.target.value)}
                    onBlur={() => blurField("contact_email")}
                    className="min-h-[46px] w-full rounded-md border border-light/15 bg-deep px-3.5 text-sm text-light placeholder:text-light-subtle focus:border-accent focus:outline-none"
                  />
                  <FieldError id="req-email-err">{fieldErrors.contact_email}</FieldError>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="req-students" className="block text-xs font-semibold uppercase tracking-[0.08em] text-light-muted">
                    Approx. Students
                  </label>
                  <input
                    id="req-students"
                    type="text"
                    placeholder="e.g. 250"
                    value={formData.student_count_estimate}
                    onChange={(e) => updateField("student_count_estimate", e.target.value)}
                    className="min-h-[46px] w-full rounded-md border border-light/15 bg-deep px-3.5 text-sm text-light placeholder:text-light-subtle focus:border-accent focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-semibold uppercase tracking-[0.08em] text-light-muted">
                  Preferred Yearly Plan
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {PLAN_LIST.map((plan) => {
                    const active = formData.plan_tier === plan.tier;
                    return (
                      <button
                        key={plan.tier}
                        type="button"
                        onClick={() => updateField("plan_tier", plan.tier)}
                        className={`min-h-[54px] rounded-md border px-2.5 py-2 text-left ${
                          active
                            ? "border-accent bg-accent-soft text-light"
                            : "border-light/15 bg-deep text-light-muted hover:border-light/30"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold text-light">{plan.name}</span>
                          {active ? <Check className="h-3.5 w-3.5 text-accent" /> : null}
                        </div>
                        <div className="tnum mt-0.5 text-[11px] text-light-muted">
                          ₹{plan.price_inr.toLocaleString("en-IN")}/yr
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="req-notes" className="block text-xs font-semibold uppercase tracking-[0.08em] text-light-muted">
                  City or Notes (Optional)
                </label>
                <textarea
                  id="req-notes"
                  rows={2}
                  placeholder="City, boards/exams you teach, or best time to call..."
                  value={formData.notes}
                  onChange={(e) => updateField("notes", e.target.value)}
                  className="w-full rounded-md border border-light/15 bg-deep px-3.5 py-2.5 text-sm text-light placeholder:text-light-subtle focus:border-accent focus:outline-none"
                />
              </div>

              <label className="flex min-h-[44px] cursor-pointer items-start gap-2.5 pt-1 text-xs leading-relaxed text-light-muted">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-light/25 bg-deep accent-accent"
                />
                <span>
                  I agree to the{" "}
                  <Link href="/terms" className="text-accent underline underline-offset-4">
                    Terms of Service
                  </Link>{" "}
                  and{" "}
                  <Link href="/privacy" className="text-accent underline underline-offset-4">
                    Privacy Policy
                  </Link>{" "}
                  and consent to {BRAND_FACTS.name} contacting me regarding onboarding.
                </span>
              </label>

              <ProgressButton
                onClick={handleSubmit}
                onError={(err) => setErrorMsg(err?.message || "Could not submit your enquiry.")}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-accent px-5 text-sm font-bold text-deep hover:bg-accent-hover"
                loadingLabel="Submitting enquiry..."
              >
                <span>Submit Enquiry</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </ProgressButton>

              <div className="flex items-center justify-between border-t border-light/10 pt-4 text-xs text-light-subtle">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  <span>Direct setup by {BRAND_FACTS.legalEntity}</span>
                </span>
                <Link href="/login" className="font-semibold text-light hover:text-accent">
                  Already onboarded? Sign in
                </Link>
              </div>
            </div>
          </div>
        </>
      )}
    </AuthShell>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-deep" />}>
      <OnboardingRequestForm />
    </Suspense>
  );
}
