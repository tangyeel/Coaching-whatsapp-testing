"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from "lucide-react";
import { PLANS, PLAN_LIST, getPlanDetails } from "@/lib/plans";
import { BRAND_FACTS } from "@/lib/content";
import PhoneInputIN, { isValidIndianMobile } from "@/components/ui/PhoneInputIN";
import AuthShell from "@/components/auth/AuthShell";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function SectionLabel({ step, children }) {
  return (
    <div className="flex items-center gap-2.5 border-b border-rule pb-2.5">
      <span className="flex h-5 w-5 items-center justify-center rounded border border-rule-strong bg-well font-mono text-[11px] font-semibold text-ink-muted tnum">
        {step}
      </span>
      <span className="auth-eyebrow font-mono text-ink-muted">{children}</span>
    </div>
  );
}

function SignupFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const planParam = (searchParams.get("plan") || "").toLowerCase();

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
  const [loading, setLoading] = useState(false);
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

  async function handleSubmit(e) {
    e.preventDefault();
    const nextErrors = {
      institute_name: validateField("institute_name", formData.institute_name),
      admin_name: validateField("admin_name", formData.admin_name),
      phone: validateField("phone", formData.phone),
      email: validateField("email", formData.email),
      password: validateField("password", formData.password),
    };
    setFieldErrors(nextErrors);

    if (Object.values(nextErrors).some(Boolean)) {
      return;
    }

    if (!agreed) {
      setErrorMsg("Please accept the Terms of Service and Privacy Policy.");
      return;
    }

    setLoading(true);
    setErrorMsg("");

    try {
      const payload = {
        ...formData,
        phone: `+91${formData.phone}`,
      };

      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to create account.");
      }

      setSuccess(true);
    } catch (err) {
      setErrorMsg(err.message || "An error occurred during registration.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      backHref="/pricing"
      backLabel="Compare Plans"
      maxWidth="max-w-[34rem]"
      footerNote="No credit card required to start · 18% GST applies per plan"
    >
      {success ? (
        <div className="sheet-card p-6 sm:p-8">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-stamp/20 bg-stamp-soft text-stamp-ink">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-5 font-serif text-2xl font-medium leading-snug tracking-tight text-ink">
            Workspace created for {formData.institute_name}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            Your workspace on the{" "}
            <strong className="font-semibold text-ink">{selectedPlan.name}</strong> plan is ready.
            Continue to sign in with{" "}
            <span className="font-mono text-xs text-ink">{formData.email}</span>.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-rule pt-5">
            <Link href="/login?welcome=1" className="btn-folio-primary w-auto">
              <span>Continue to Sign In</span>
              <ArrowRight className="btn-arrow h-4 w-4" aria-hidden="true" />
            </Link>
            <span className="text-xs text-ink-subtle">Redirecting automatically</span>
          </div>
        </div>
      ) : (
        <>
          <div className="mb-6">
            <span className="auth-eyebrow block font-mono text-stamp-ink">
              Free workspace setup
            </span>
            <h1 className="mt-2 font-serif text-[30px] font-medium leading-[1.15] tracking-[-0.02em] text-ink sm:text-[34px]">
              Create your institute workspace
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-ink-muted">
              Set up roll-call, WhatsApp fee reminders and print-ready stationery for your
              batches. No credit card required to get started.
            </p>
          </div>

          <div className="sheet-card p-5 sm:p-7">
            <form onSubmit={handleSubmit} noValidate className="space-y-5">
              {/* ---- Institute ---- */}
              <fieldset className="space-y-3">
                <SectionLabel step="1">Institute</SectionLabel>
                <div className="space-y-1.5">
                  <label
                    htmlFor="signup-institute"
                    className="block text-xs font-semibold text-ink"
                  >
                    Institute or coaching name <span className="text-terracotta-ink">*</span>
                  </label>
                  <div className="relative">
                    <Building2
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle"
                      aria-hidden="true"
                    />
                    <input
                      id="signup-institute"
                      name="institute_name"
                      type="text"
                      autoComplete="organization"
                      required
                      value={formData.institute_name}
                      onChange={(e) => {
                        setFormData((p) => ({ ...p, institute_name: e.target.value }));
                        if (fieldErrors.institute_name) {
                          setFieldErrors((p) => ({ ...p, institute_name: "" }));
                        }
                      }}
                      onBlur={() =>
                        setFieldErrors((p) => ({
                          ...p,
                          institute_name: validateField("institute_name", formData.institute_name),
                        }))
                      }
                      placeholder="e.g. Sankalp Science Academy"
                      aria-invalid={Boolean(fieldErrors.institute_name)}
                      className="field-folio pl-10 pr-3"
                    />
                  </div>
                  {fieldErrors.institute_name && (
                    <p className="text-xs font-medium text-terracotta-ink" role="alert">
                      {fieldErrors.institute_name}
                    </p>
                  )}
                </div>
              </fieldset>

              {/* ---- Administrator ---- */}
              <fieldset className="space-y-3 border-t border-rule pt-5">
                <SectionLabel step="2">Administrator</SectionLabel>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="signup-admin-name"
                      className="block text-xs font-semibold text-ink"
                    >
                      Your full name <span className="text-terracotta-ink">*</span>
                    </label>
                    <div className="relative">
                      <User
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle"
                        aria-hidden="true"
                      />
                      <input
                        id="signup-admin-name"
                        name="admin_name"
                        type="text"
                        autoComplete="name"
                        required
                        value={formData.admin_name}
                        onChange={(e) => {
                          setFormData((p) => ({ ...p, admin_name: e.target.value }));
                          if (fieldErrors.admin_name) {
                            setFieldErrors((p) => ({ ...p, admin_name: "" }));
                          }
                        }}
                        onBlur={() =>
                          setFieldErrors((p) => ({
                            ...p,
                            admin_name: validateField("admin_name", formData.admin_name),
                          }))
                        }
                        placeholder="e.g. Rajesh Sharma"
                        aria-invalid={Boolean(fieldErrors.admin_name)}
                        className="field-folio pl-10 pr-3"
                      />
                    </div>
                    {fieldErrors.admin_name && (
                      <p className="text-xs font-medium text-terracotta-ink" role="alert">
                        {fieldErrors.admin_name}
                      </p>
                    )}
                  </div>

                  <PhoneInputIN
                    id="signup-phone"
                    name="phone"
                    label="WhatsApp mobile number"
                    required
                    value={formData.phone}
                    onChange={(digits) => {
                      setFormData((p) => ({ ...p, phone: digits }));
                      if (fieldErrors.phone) {
                        setFieldErrors((p) => ({ ...p, phone: "" }));
                      }
                    }}
                    onBlurValidate={(digits) =>
                      setFieldErrors((p) => ({
                        ...p,
                        phone: validateField("phone", digits),
                      }))
                    }
                    error={fieldErrors.phone}
                  />
                </div>
              </fieldset>

              {/* ---- Credentials ---- */}
              <fieldset className="space-y-3 border-t border-rule pt-5">
                <SectionLabel step="3">Sign-in credentials</SectionLabel>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label htmlFor="signup-email" className="block text-xs font-semibold text-ink">
                      Work email <span className="text-terracotta-ink">*</span>
                    </label>
                    <div className="relative">
                      <Mail
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle"
                        aria-hidden="true"
                      />
                      <input
                        id="signup-email"
                        name="email"
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        required
                        value={formData.email}
                        onChange={(e) => {
                          setFormData((p) => ({ ...p, email: e.target.value }));
                          if (fieldErrors.email) {
                            setFieldErrors((p) => ({ ...p, email: "" }));
                          }
                        }}
                        onBlur={() =>
                          setFieldErrors((p) => ({
                            ...p,
                            email: validateField("email", formData.email),
                          }))
                        }
                        placeholder="director@institute.in"
                        aria-invalid={Boolean(fieldErrors.email)}
                        className="field-folio pl-10 pr-3"
                      />
                    </div>
                    {fieldErrors.email && (
                      <p className="text-xs font-medium text-terracotta-ink" role="alert">
                        {fieldErrors.email}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="signup-password"
                        className="block text-xs font-semibold text-ink"
                      >
                        Password <span className="text-terracotta-ink">*</span>
                      </label>
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[11px] font-medium ${
                          passwordHasMinLength
                            ? "border-stamp/25 bg-stamp-soft text-stamp-ink"
                            : "border-rule bg-well text-ink-muted"
                        }`}
                      >
                        {passwordHasMinLength && (
                          <Check className="h-3 w-3" aria-hidden="true" />
                        )}
                        <span>8+ characters</span>
                      </span>
                    </div>

                    <div className="relative flex items-center">
                      <Lock
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle"
                        aria-hidden="true"
                      />
                      <input
                        id="signup-password"
                        name="password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="new-password"
                        required
                        minLength={8}
                        value={formData.password}
                        onChange={(e) => {
                          setFormData((p) => ({ ...p, password: e.target.value }));
                          if (fieldErrors.password) {
                            setFieldErrors((p) => ({ ...p, password: "" }));
                          }
                        }}
                        onBlur={() =>
                          setFieldErrors((p) => ({
                            ...p,
                            password: validateField("password", formData.password),
                          }))
                        }
                        placeholder="Minimum 8 characters"
                        aria-invalid={Boolean(fieldErrors.password)}
                        className="field-folio pl-10 pr-12"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute right-1 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-ink-muted hover:text-ink"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                    {fieldErrors.password && (
                      <p className="text-xs font-medium text-terracotta-ink" role="alert">
                        {fieldErrors.password}
                      </p>
                    )}
                  </div>
                </div>
              </fieldset>

              {/* ---- Plan ---- */}
              <fieldset className="space-y-3 border-t border-rule pt-5">
                <SectionLabel step="4">Starting plan</SectionLabel>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {PLAN_LIST.map((p) => {
                    const isSelected = formData.plan_tier === p.tier;
                    return (
                      <button
                        key={p.tier}
                        type="button"
                        onClick={() => setFormData((prev) => ({ ...prev, plan_tier: p.tier }))}
                        aria-pressed={isSelected}
                        className={`min-h-[62px] rounded-lg border p-2.5 text-left tnum ${
                          isSelected
                            ? "border-stamp bg-stamp-soft ring-1 ring-stamp/40"
                            : "border-rule bg-paper hover:border-rule-strong hover:bg-well"
                        }`}
                      >
                        <div className="text-xs font-semibold text-ink">{p.label}</div>
                        <div className="mt-1 font-mono text-[11px] font-semibold text-stamp-ink">
                          ₹{p.price_inr.toLocaleString("en-IN")}
                        </div>
                        <div className="mt-0.5 text-[11px] text-ink-subtle">
                          {p.quota.toLocaleString("en-IN")} msgs/mo
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="rounded-lg border border-rule bg-well/60 p-3.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-serif text-base font-medium text-ink">
                      {selectedPlan.name}
                    </span>
                    <span className="tnum text-sm font-semibold text-ink">
                      ₹{selectedPlan.price_inr.toLocaleString("en-IN")}
                      <span className="ml-1 text-xs font-normal text-ink-muted">/ month</span>
                    </span>
                  </div>
                  <ul className="mt-2.5 grid grid-cols-1 gap-1.5 text-[11.5px] text-ink sm:grid-cols-2">
                    {selectedPlan.features.slice(0, 4).map((feat, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <Check className="mt-0.5 h-3 w-3 shrink-0 text-stamp-ink" aria-hidden="true" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2.5 flex items-start gap-1.5 border-t border-rule pt-2.5 text-[11px] leading-relaxed text-ink-muted">
                    <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-stamp-ink" aria-hidden="true" />
                    <span>{BRAND_FACTS.gstNote}</span>
                  </p>
                </div>
              </fieldset>

              {/* ---- Terms ---- */}
              <label
                htmlFor="agree"
                className="flex min-h-[44px] cursor-pointer items-start gap-2.5 py-1 text-xs leading-relaxed text-ink-muted"
              >
                <input
                  type="checkbox"
                  id="agree"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-rule-strong accent-stamp"
                />
                <span>
                  I agree to the{" "}
                  <Link
                    href="/terms"
                    target="_blank"
                    className="font-medium text-stamp-ink underline underline-offset-4 hover:text-stamp-hover"
                  >
                    Terms of Service
                  </Link>{" "}
                  and{" "}
                  <Link
                    href="/privacy"
                    target="_blank"
                    className="font-medium text-stamp-ink underline underline-offset-4 hover:text-stamp-hover"
                  >
                    Privacy Policy
                  </Link>
                  .
                </span>
              </label>

              {errorMsg && (
                <div
                  className="flex items-start gap-2 rounded-lg border border-terracotta/25 bg-terracotta-soft p-3 text-xs leading-relaxed text-terracotta-ink"
                  role="alert"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button type="submit" disabled={loading} className="btn-folio-primary">
                {loading ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                    <span>Creating institute workspace</span>
                  </>
                ) : (
                  <>
                    <span>Create Institute Account</span>
                    <ArrowRight className="btn-arrow h-4 w-4" aria-hidden="true" />
                  </>
                )}
              </button>
            </form>
          </div>

          <div className="mt-5 rounded-lg border border-rule bg-well/60 px-4 py-3.5 text-center text-xs text-ink-muted">
            Already have an institute account?{" "}
            <Link
              href="/login"
              className="font-semibold text-stamp-ink underline underline-offset-4 hover:text-stamp-hover"
            >
              Sign In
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
        <div className="flex min-h-screen items-center justify-center bg-paper p-8">
          <div className="sheet-card w-full max-w-md p-8 text-center text-sm text-ink-muted">
            Loading institute registration
          </div>
        </div>
      }
    >
      <SignupFormContent />
    </Suspense>
  );
}
