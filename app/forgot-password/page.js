"use client";
import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import AuthShell from "@/components/auth/AuthShell";
import ProgressButton from "@/components/ui/ProgressButton";
import { AlertCircle, ArrowLeft, CheckCircle2 } from "lucide-react";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function handleSend() {
    if (!EMAIL_RE.test(email.trim())) {
      setFieldError("Enter the registered email address for your account.");
      throw new Error("Enter a valid email address to continue.");
    }

    setFieldError("");
    setError("");

    const supabase = createClient();
    const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${typeof window !== "undefined" ? window.location.origin : ""}/reset-password`,
    });

    if (resetErr) {
      throw new Error(resetErr.message || "Failed to send the reset link.");
    }

    setSent(true);
  }

  return (
    <AuthShell backHref="/login" backLabel="Back to Sign In">
      {sent ? (
        <div className="fade-in rounded-[10px] border border-light/10 bg-surface-1 p-6 sm:p-8">
          <div className="flex h-11 w-11 items-center justify-center rounded-md border border-accent/30 bg-accent-soft text-accent">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-[28px] font-extrabold leading-tight tracking-[-0.02em] text-light">
            Recovery email sent.
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-light-muted">
            We sent a password recovery link to{" "}
            <span className="font-extrabold tracking-tight text-light">{email.trim()}</span>. Open
            the link in your inbox to set a new password.
          </p>
          <p className="mt-2 text-xs leading-relaxed text-light-subtle">
            If it does not arrive within a minute, check your spam or promotions folder.
          </p>
          <div className="mt-5 border-t border-light/10 pt-4">
            <Link
              href="/login"
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-light px-4 text-sm font-semibold text-deep hover:bg-light/90"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Return to sign in</span>
            </Link>
          </div>
        </div>
      ) : (
        <>
          <div className="mb-6">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
              Account recovery
            </span>
            <h1 className="mt-2 text-[34px] font-extrabold leading-[1.02] tracking-[-0.03em] text-light sm:text-[40px]">
              Reset your password.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-light-muted sm:text-base">
              Enter your registered email and we will send a password recovery link.
            </p>
          </div>

          <div className="rounded-[10px] border border-light/10 bg-surface-1 p-5 sm:p-7">
            <form
              onSubmit={(e) => e.preventDefault()}
              noValidate
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <label htmlFor="forgot-email" className="block text-xs font-semibold text-light">
                  Registered email
                </label>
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
                    if (error) setError("");
                  }}
                  onBlur={() => {
                    if (email && !EMAIL_RE.test(email.trim())) {
                      setFieldError("Enter a valid email address.");
                    }
                  }}
                  placeholder="director@institute.in"
                  required
                  aria-invalid={Boolean(fieldError)}
                  aria-describedby={fieldError ? "forgot-email-error" : undefined}
                  className="field"
                />
                {fieldError && (
                  <p id="forgot-email-error" className="text-xs font-medium text-danger" role="alert">
                    {fieldError}
                  </p>
                )}
              </div>

              {error && (
                <div
                  className="flex items-start gap-2 rounded-[10px] border border-danger/30 bg-danger-soft p-3 text-xs leading-relaxed text-danger"
                  role="alert"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <ProgressButton
                type="submit"
                onClick={handleSend}
                onError={(err) => setError(err.message || "Failed to send the reset link.")}
                loadingLabel="Sending"
                successLabel="Sent"
                progressMs={600}
                className="w-full"
              >
                Send reset link
              </ProgressButton>

              <div className="border-t border-light/10 pt-3.5 text-center">
                <Link
                  href="/login"
                  className="inline-flex min-h-[44px] items-center gap-1.5 px-2 text-xs font-medium text-light-muted hover:text-light"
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
