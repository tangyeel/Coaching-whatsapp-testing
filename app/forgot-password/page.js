"use client";
import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import AuthShell from "@/components/auth/AuthShell";
import { AlertCircle, ArrowLeft, CheckCircle2, Mail } from "lucide-react";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    if (!EMAIL_RE.test(email.trim())) {
      setFieldError("Enter the registered email address for your account.");
      return;
    }

    setLoading(true);
    setError("");

    const supabase = createClient();
    const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${typeof window !== "undefined" ? window.location.origin : ""}/reset-password`,
    });

    if (resetErr) {
      setError(resetErr.message || "Failed to send reset link");
      setLoading(false);
      return;
    }

    setSent(true);
    setLoading(false);
  }

  return (
    <AuthShell
      backHref="/login"
      backLabel="Back to Sign In"
      footerNote="CoachingPulse Multi-Tenant Portal"
    >
      {sent ? (
        <div className="sheet-card p-6 sm:p-8">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-stamp/20 bg-stamp-soft text-stamp-ink">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="mt-4 font-serif text-2xl font-medium tracking-tight text-ink">
            Recovery email sent
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            We sent a password recovery link to{" "}
            <span className="font-mono text-xs font-medium text-ink">{email.trim()}</span>. Open
            the link in your inbox to set a new password.
          </p>
          <p className="mt-2 text-xs leading-relaxed text-ink-subtle">
            If it does not arrive within a minute, please check your spam or promotions folder.
          </p>
          <div className="mt-5 border-t border-rule pt-4">
            <Link
              href="/login"
              className="btn-folio inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-rule-strong bg-paper text-xs font-semibold text-ink hover:bg-well"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Return to Sign In</span>
            </Link>
          </div>
        </div>
      ) : (
        <>
          <div className="mb-6">
            <span className="auth-eyebrow block font-mono text-stamp-ink">Account recovery</span>
            <h1 className="mt-2 font-serif text-[30px] font-medium leading-[1.15] tracking-[-0.02em] text-ink sm:text-[34px]">
              Reset your password
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-ink-muted">
              Enter your registered email and we will send a password recovery link.
            </p>
          </div>

          <div className="sheet-card p-5 sm:p-7">
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="forgot-email" className="block text-xs font-semibold text-ink">
                  Registered email
                </label>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle"
                    aria-hidden="true"
                  />
                  <input
                    id="forgot-email"
                    name="email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (fieldError) setFieldError("");
                    }}
                    onBlur={() => {
                      if (email && !EMAIL_RE.test(email.trim())) {
                        setFieldError("Enter a valid email address.");
                      }
                    }}
                    placeholder="director@institute.in"
                    required
                    aria-invalid={Boolean(fieldError)}
                    className="field-folio pl-10 pr-3"
                  />
                </div>
                {fieldError && (
                  <p className="text-xs font-medium text-terracotta-ink" role="alert">
                    {fieldError}
                  </p>
                )}
              </div>

              {error && (
                <div
                  className="flex items-start gap-2 rounded-lg border border-terracotta/25 bg-terracotta-soft p-3 text-xs leading-relaxed text-terracotta-ink"
                  role="alert"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <button type="submit" disabled={loading} className="btn-folio-primary">
                {loading ? "Sending link" : "Send Reset Link"}
              </button>

              <div className="border-t border-rule pt-3.5 text-center">
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 py-1 text-xs font-medium text-ink-muted hover:text-ink"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Back to sign in</span>
                </Link>
              </div>
            </form>
          </div>
        </>
      )}
    </AuthShell>
  );
}
