"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BRAND_FACTS } from "@/lib/content";
import { createClient } from "@/lib/supabase/client";
import AuthShell from "@/components/auth/AuthShell";
import PasswordFields from "@/components/auth/PasswordFields";
import ProgressButton from "@/components/ui/ProgressButton";
import { AlertCircle, CheckCircle2, ArrowRight } from "lucide-react";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [hasSession, setHasSession] = useState(false);

  useEffect(() => {
    let active = true;
    const hash = typeof window !== "undefined" ? window.location.hash : "";
    if (hash.includes("error=")) {
      const params = new URLSearchParams(hash.replace(/^#/, ""));
      const desc = params.get("error_description") || params.get("error");
      if (active) {
        setError(desc ? decodeURIComponent(desc.replace(/\+/g, " ")) : "This recovery link is invalid or has expired.");
        setHasSession(false);
        setCheckingSession(false);
      }
      return undefined;
    }

    const supabase = createClient();
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (session) {
        setHasSession(true);
        setCheckingSession(false);
      }
    });

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setHasSession(Boolean(data?.session));
        setCheckingSession(false);
      })
      .catch(() => {
        if (!active) return;
        setHasSession(false);
        setCheckingSession(false);
      });

    return () => {
      active = false;
      sub?.subscription?.unsubscribe?.();
    };
  }, []);

  useEffect(() => {
    if (!success) return undefined;
    const timer = setTimeout(() => {
      router.replace("/login");
    }, 2000);
    return () => clearTimeout(timer);
  }, [success, router]);

  async function handleReset() {
    if (password !== confirmPassword) {
      throw new Error("Passwords do not match");
    }
    if (password.length < 8) {
      throw new Error("Password must be at least 8 characters");
    }

    setError("");
    const supabase = createClient();
    const { error: updateErr } = await supabase.auth.updateUser({ password });

    if (updateErr) {
      throw new Error(updateErr.message || "Failed to update password");
    }

    setSuccess(true);
  }

  return (
    <AuthShell backHref="/login" backLabel="Back to Sign In">
      {success ? (
        <div className="rounded-[10px] border border-light/10 bg-surface-1 p-6 sm:p-8">
          <div className="flex h-11 w-11 items-center justify-center rounded-md border border-accent/30 bg-accent-soft text-accent">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-[28px] font-extrabold leading-tight tracking-[-0.02em] text-light">
            Password updated
          </h1>
          <p className="mt-2 text-sm text-light-muted">
            Redirecting you to the sign-in screen...
          </p>
          <Link
            href="/login"
            className="mt-6 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-light px-4 text-sm font-bold text-deep hover:bg-light/90"
          >
            <span>Continue to sign in</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <>
          <div className="mb-6">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
              Account recovery
            </span>
            <h1 className="mt-2 text-[34px] font-extrabold leading-[1.02] tracking-[-0.03em] text-light sm:text-[40px]">
              Create a new password.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-light-muted sm:text-base">
              Choose a new password for your {BRAND_FACTS.name} account.
            </p>
          </div>

          <div className="rounded-[10px] border border-light/10 bg-surface-1 p-5 sm:p-7">
            {checkingSession ? (
              <div className="space-y-3 py-4" aria-live="polite">
                <div className="skeleton h-5 w-40" />
                <div className="skeleton h-11 w-full" />
                <div className="skeleton h-11 w-full" />
                <span className="sr-only">Verifying recovery link</span>
              </div>
            ) : !hasSession ? (
              <div className="space-y-4 py-2">
                <AlertCircle className="h-7 w-7 text-danger" aria-hidden="true" />
                <h2 className="text-xl font-extrabold text-light">Recovery link expired</h2>
                <p className="text-sm leading-relaxed text-light-muted">
                  {error || "This password reset link is invalid or has expired. Request a fresh link to continue."}
                </p>
                <Link
                  href="/forgot-password"
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-light px-4 text-sm font-bold text-deep hover:bg-light/90"
                >
                  <span>Request a new link</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            ) : (
            <form
              onSubmit={(e) => e.preventDefault()}
              noValidate
              className="space-y-4"
            >
              <PasswordFields
                password={password}
                confirmPassword={confirmPassword}
                onPasswordChange={setPassword}
                onConfirmChange={setConfirmPassword}
                error={error}
                onClearError={() => setError("")}
              />

              {error && (
                <div
                  className="flex items-start gap-2 rounded-[10px] border border-danger/30 bg-danger-soft p-3 text-xs text-danger"
                  role="alert"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <ProgressButton
                type="submit"
                onClick={handleReset}
                onError={(err) => setError(err.message || "Failed to update password")}
                loadingLabel="Updating"
                successLabel="Updated"
                progressMs={600}
                className="w-full"
              >
                Update password
              </ProgressButton>
            </form>
            )}
          </div>
        </>
      )}
    </AuthShell>
  );
}
