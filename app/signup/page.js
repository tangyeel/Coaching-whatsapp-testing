"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  ShieldCheck,
} from "lucide-react";
import { PLANS, PLAN_LIST, getPlanDetails } from "@/lib/plans";
import { BRAND_FACTS } from "@/lib/content";
import PhoneInputIN, { isValidIndianMobile } from "@/components/ui/PhoneInputIN";
import AuthShell from "@/components/auth/AuthShell";
import PillGlide from "@/components/ui/PillGlide";
import IconSwap from "@/components/ui/IconSwap";
import ProgressButton from "@/components/ui/ProgressButton";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const STEPS = [
  { value: 0, label: "Institute" },
  { value: 1, label: "Admin" },
  { value: 2, label: "Sign-in" },
  { value: 3, label: "Plan" },
];

const FIELDS_BY_STEP = [
  ["institute_name"],
  ["admin_name", "phone"],
  ["email", "password"],
];

function FieldError({ id, children }) {
  if (!children) return null;
  return (
    <p id={id} className="text-xs font-medium text-danger" role="alert">
      {children}
    </p>
  );
}

function SignupFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const planParam = (searchParams.get("plan") || "").toLowerCase();

  const [step, setStep] = useState(0);
  const [formData, setFormData] = useState({
    institute_name: "",
    admin_name: "",
    email: "",
    password: "",
    phone: "",
    plan_tier: PLANS[planParam] ? planParam : "growth",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [errorMsg, setErrorMsg] = useState("");
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (planParam && PLANS[planParam]) {
      setFormData((prev) => ({ ...prev, plan_tier: planParam }));
    }
  }, [planParam]);

  useEffect(() => {
    if (!success) return undefined;
    const timer = setTimeout(() => {
      const query = new URLSearchParams({ welcome: "1", email: formData.email.trim() });
      router.push(`/login?${query.toString()}`);
    }, 2500);
    return () => clearTimeout(timer);
  }, [success, router, formData.email]);

  const selectedPlan = getPlanDetails(formData.plan_tier);
  const passwordHasMinLength = formData.password.length >= 8;

  function validateField(name, val) {
    if (name === "institute_name") {
      return val.trim().length >= 2 ? "" : "Enter your institute or coaching centre name.";
    }
    if (name === "admin_name") {
      return val.trim().length >= 2 ? "" : "Enter your full name.";
    }
    if (name === "phone") {
      return isValidIndianMobile(val)
        ? ""
        : "Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.";
    }
    if (name === "email") {
      return EMAIL_RE.test(val.trim()) ? "" : "Enter a valid work email address.";
    }
    if (name === "password") {
      return val.length >= 8 ? "" : "Password must be at least 8 characters long.";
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

  function validateStepsBefore(target) {
    const nextErrors = {};
    for (let i = 0; i < target; i += 1) {
      (FIELDS_BY_STEP[i] || []).forEach((name) => {
        nextErrors[name] = validateField(name, formData[name]);
      });
    }
    setFieldErrors((prev) => ({ ...prev, ...nextErrors }));
    return !Object.values(nextErrors).some(Boolean);
  }

  function goNext() {
    const nextErrors = {};
    (FIELDS_BY_STEP[step] || []).forEach((name) => {
      nextErrors[name] = validateField(name, formData[name]);
    });
    setFieldErrors((prev) => ({ ...prev, ...nextErrors }));
    if (Object.values(nextErrors).some(Boolean)) return;
    setStep((prev) => Math.min(prev + 1, STEPS.length - 1));
  }

  function goToStep(target) {
    if (target === step) return;
    if (target < step) {
      setErrorMsg("");
      setStep(target);
      return;
    }
    if (!validateStepsBefore(target)) {
      setStep(Math.max(step, 0));
      setErrorMsg("Check the highlighted fields before moving ahead.");
      return;
    }
    setErrorMsg("");
    setStep(target);
  }

  function goBack() {
    setErrorMsg("");
    setStep((prev) => Math.max(prev - 1, 0));
  }

  async function handleSubmit() {
    const nextErrors = {
      institute_name: validateField("institute_name", formData.institute_name),
      admin_name: validateField("admin_name", formData.admin_name),
      phone: validateField("phone", formData.phone),
      email: validateField("email", formData.email),
      password: validateField("password", formData.password),
    };
    setFieldErrors(nextErrors);

    if (Object.values(nextErrors).some(Boolean)) {
      throw new Error("Check the highlighted fields and try again.");
    }

    if (!agreed) {
      throw new Error("Please accept the Terms of Service and Privacy Policy.");
    }

    setErrorMsg("");

    const payload = {
      ...formData,
      phone: `+91${formData.phone}`,
    };

    const res = await fetch("/api/auth/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      throw new Error(data.error || "Failed to create account.");
    }

    setSuccess(true);
  }

  return (
    <AuthShell
      backHref="/pricing"
      backLabel="Compare plans"
      maxWidth="max-w-[26rem]"
      footerNote="No credit card required to start. 18% GST applies per plan."
    >
      {success ? (
        <div className="fade-in relative rounded-[10px] border border-light/10 bg-surface-1 p-6 sm:p-8">
          <div className="flex h-11 w-11 items-center justify-center rounded-md border border-accent/30 bg-accent-soft text-accent">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-[28px] font-extrabold leading-[1.08] tracking-[-0.02em] text-light sm:text-[32px]">
            Workspace created for {formData.institute_name}.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-light-muted">
            Your workspace on the{" "}
            <strong className="font-extrabold text-light">{selectedPlan.name}</strong> plan is
            ready. Continue to sign in with{" "}
            <span className="font-extrabold tracking-tight text-light">{formData.email.trim()}</span>.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-light/10 pt-5">
            <Link
              href="/login?welcome=1"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-md bg-light px-5 text-sm font-semibold text-deep hover:bg-light/90"
            >
              <span>Continue to sign in</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <span className="text-xs text-light-subtle">Redirecting automatically</span>
          </div>
        </div>
      ) : (
        <>
          <div className="mb-6">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
              Free workspace setup
            </span>
            <h1 className="mt-2 text-[34px] font-extrabold leading-[1.02] tracking-[-0.03em] text-light sm:text-[40px]">
              Create your institute workspace.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-light-muted sm:text-base">
              Set up roll-call, WhatsApp fee reminders and print-ready stationery for your
              batches. No credit card required.
            </p>
          </div>

          <PillGlide
            items={STEPS}
            value={step}
            onChange={goToStep}
            ariaLabel="Setup steps"
            className="mb-5"
          />

          <div className="rounded-[10px] border border-light/10 bg-surface-1 p-5 sm:p-7">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (step < STEPS.length - 1) {
                  goNext();
                  return;
                }
                const createButton = e.currentTarget.querySelector("#signup-create");
                createButton?.click();
              }}
              noValidate
            >
              {step === 0 && (
                <div key="step-0" className="faq-panel space-y-4" aria-live="polite">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                      Step 01
                    </span>
                    <h2 className="mt-1 text-xl font-extrabold tracking-[-0.01em] text-light">
                      Institute
                    </h2>
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="signup-institute" className="block text-xs font-semibold text-light">
                      Institute or coaching name
                    </label>
                    <input
                      id="signup-institute"
                      name="institute_name"
                      type="text"
                      autoComplete="organization"
                      autoFocus
                      required
                      value={formData.institute_name}
                      onChange={(e) => updateField("institute_name", e.target.value)}
                      onBlur={() => blurField("institute_name")}
                      placeholder="e.g. Sankalp Science Academy"
                      aria-invalid={Boolean(fieldErrors.institute_name)}
                      aria-describedby={fieldErrors.institute_name ? "signup-institute-error" : undefined}
                      className="field"
                    />
                    <FieldError id="signup-institute-error">{fieldErrors.institute_name}</FieldError>
                  </div>
                </div>
              )}

              {step === 1 && (
                <div key="step-1" className="faq-panel space-y-4" aria-live="polite">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                      Step 02
                    </span>
                    <h2 className="mt-1 text-xl font-extrabold tracking-[-0.01em] text-light">
                      Administrator
                    </h2>
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="signup-admin-name" className="block text-xs font-semibold text-light">
                      Your full name
                    </label>
                    <input
                      id="signup-admin-name"
                      name="admin_name"
                      type="text"
                      autoComplete="name"
                      autoFocus
                      required
                      value={formData.admin_name}
                      onChange={(e) => updateField("admin_name", e.target.value)}
                      onBlur={() => blurField("admin_name")}
                      placeholder="e.g. Rajesh Sharma"
                      aria-invalid={Boolean(fieldErrors.admin_name)}
                      aria-describedby={fieldErrors.admin_name ? "signup-admin-name-error" : undefined}
                      className="field"
                    />
                    <FieldError id="signup-admin-name-error">{fieldErrors.admin_name}</FieldError>
                  </div>

                  <PhoneInputIN
                    id="signup-phone"
                    name="phone"
                    label="WhatsApp mobile number"
                    required
                    value={formData.phone}
                    onChange={(digits) => updateField("phone", digits)}
                    onBlurValidate={(digits) =>
                      setFieldErrors((prev) => ({
                        ...prev,
                        phone: validateField("phone", digits),
                      }))
                    }
                    error={fieldErrors.phone}
                  />
                </div>
              )}

              {step === 2 && (
                <div key="step-2" className="faq-panel space-y-4" aria-live="polite">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                      Step 03
                    </span>
                    <h2 className="mt-1 text-xl font-extrabold tracking-[-0.01em] text-light">
                      Sign-in credentials
                    </h2>
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="signup-email" className="block text-xs font-semibold text-light">
                      Work email
                    </label>
                    <input
                      id="signup-email"
                      name="email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      autoFocus
                      required
                      value={formData.email}
                      onChange={(e) => updateField("email", e.target.value)}
                      onBlur={() => blurField("email")}
                      placeholder="director@institute.in"
                      aria-invalid={Boolean(fieldErrors.email)}
                      aria-describedby={fieldErrors.email ? "signup-email-error" : undefined}
                      className="field"
                    />
                    <FieldError id="signup-email-error">{fieldErrors.email}</FieldError>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="signup-password" className="block text-xs font-semibold text-light">
                        Password
                      </label>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                          passwordHasMinLength
                            ? "border-accent/30 bg-accent-soft text-accent"
                            : "border-light/15 bg-surface-2 text-light-muted"
                        }`}
                      >
                        {passwordHasMinLength && <Check className="h-3 w-3" aria-hidden="true" />}
                        <span>8+ characters</span>
                      </span>
                    </div>
                    <div className="relative flex items-center">
                      <input
                        id="signup-password"
                        name="password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="new-password"
                        required
                        minLength={8}
                        value={formData.password}
                        onChange={(e) => updateField("password", e.target.value)}
                        onBlur={() => blurField("password")}
                        placeholder="Minimum 8 characters"
                        aria-invalid={Boolean(fieldErrors.password)}
                        aria-describedby={fieldErrors.password ? "signup-password-error" : undefined}
                        className="field pr-12"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute right-1 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-light-muted hover:text-light"
                      >
                        <IconSwap first={Eye} second={EyeOff} active={showPassword} size={18} />
                      </button>
                    </div>
                    <FieldError id="signup-password-error">{fieldErrors.password}</FieldError>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div key="step-3" className="faq-panel space-y-4" aria-live="polite">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                      Step 04
                    </span>
                    <h2 className="mt-1 text-xl font-extrabold tracking-[-0.01em] text-light">
                      Starting plan
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {PLAN_LIST.map((p) => {
                      const isSelected = formData.plan_tier === p.tier;
                      return (
                        <button
                          key={p.tier}
                          type="button"
                          onClick={() => updateField("plan_tier", p.tier)}
                          aria-pressed={isSelected}
                          className={`min-h-[76px] rounded-[10px] border p-3 text-left tnum ${
                            isSelected
                              ? "border-accent bg-accent-soft"
                              : "border-light/10 bg-surface-2 hover:border-light/25"
                          }`}
                        >
                          <div className="text-xs font-semibold text-light">{p.label}</div>
                          <div className="mt-1 text-base font-extrabold text-accent">
                            ₹{p.price_inr.toLocaleString("en-IN")}
                          </div>
                          <div className="mt-0.5 text-[11px] text-light-muted">
                            {p.credits.toLocaleString("en-IN")} credits/yr
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="rounded-[10px] border border-light/10 bg-surface-2 p-3.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-base font-extrabold text-light">
                        {selectedPlan.name}
                      </span>
                      <span className="tnum text-sm font-semibold text-light">
                        ₹{selectedPlan.price_inr.toLocaleString("en-IN")}
                        <span className="ml-1 text-xs font-medium text-light-muted">/ year</span>
                      </span>
                    </div>
                    <ul className="mt-2.5 grid grid-cols-1 gap-1.5 text-xs text-light sm:grid-cols-2">
                      {selectedPlan.features.slice(0, 4).map((feat, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <Check className="mt-0.5 h-3 w-3 shrink-0 text-accent" aria-hidden="true" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-2.5 flex items-start gap-1.5 border-t border-light/10 pt-2.5 text-[11px] leading-relaxed text-light-muted">
                      <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                      <span>{BRAND_FACTS.gstNote}</span>
                    </p>
                  </div>

                  <p className="text-xs text-light-muted">
                    Need more than 100,000 credits/year or a custom setup?{" "}
                    <Link
                      href="/?plan=pro#demo"
                      className="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover"
                    >
                      Book a walkthrough
                    </Link>
                    .
                  </p>

                  <label
                    htmlFor="agree"
                    className="flex min-h-[44px] cursor-pointer items-start gap-2.5 py-1 text-xs leading-relaxed text-light-muted"
                  >
                    <input
                      type="checkbox"
                      id="agree"
                      checked={agreed}
                      onChange={(e) => {
                        setAgreed(e.target.checked);
                        if (errorMsg) setErrorMsg("");
                      }}
                      className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-light/25 accent-accent"
                    />
                    <span>
                      I agree to the{" "}
                      <Link
                        href="/terms"
                        target="_blank"
                        className="font-medium text-accent underline underline-offset-4 hover:text-accent-hover"
                      >
                        Terms of Service
                      </Link>{" "}
                      and{" "}
                      <Link
                        href="/privacy"
                        target="_blank"
                        className="font-medium text-accent underline underline-offset-4 hover:text-accent-hover"
                      >
                        Privacy Policy
                      </Link>
                      .
                    </span>
                  </label>
                </div>
              )}

              {errorMsg && (
                <div
                  className="mt-4 flex items-start gap-2 rounded-[10px] border border-danger/30 bg-danger-soft p-3 text-xs leading-relaxed text-danger"
                  role="alert"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="mt-4 border-t border-light/10 pt-4">
                {step < STEPS.length - 1 ? (
                  <div className="flex items-center justify-between gap-3">
                    {step > 0 ? (
                      <button
                        type="button"
                        onClick={goBack}
                        className="inline-flex min-h-[48px] items-center gap-1.5 px-2 text-sm font-semibold text-light-muted hover:text-light"
                      >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        <span>Back</span>
                      </button>
                    ) : (
                      <span />
                    )}
                    <button
                      type="submit"
                      className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-md bg-light px-5 text-sm font-semibold text-deep hover:bg-light/90"
                    >
                      <span>Continue</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <ProgressButton
                      id="signup-create"
                      type="button"
                      onClick={handleSubmit}
                      onError={(err) => setErrorMsg(err.message || "An error occurred during registration.")}
                      loadingLabel="Creating workspace"
                      successLabel="Created"
                      progressMs={700}
                      className="w-full"
                    >
                      Create workspace
                    </ProgressButton>
                    <button
                      type="button"
                      onClick={goBack}
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 text-sm font-semibold text-light-muted hover:text-light"
                    >
                      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                      <span>Back</span>
                    </button>
                  </div>
                )}
              </div>
            </form>
          </div>

          <div className="mt-5 rounded-[10px] border border-light/10 bg-surface-1 px-4 py-3.5 text-center text-xs text-light-muted">
            Already have an institute account?{" "}
            <Link
              href="/login"
              className="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover"
            >
              Sign in
            </Link>
          </div>
        </>
      )}
    </AuthShell>
  );
}

export default function SignupPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-deep p-8">
          <div className="rounded-[10px] border border-light/10 bg-surface-1 p-8 text-center text-sm text-light-muted">
            Loading institute registration
          </div>
        </div>
      }
    >
      <SignupFormContent />
    </Suspense>
  );
}
