"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BRAND_FACTS } from "@/lib/content";
import { createClient } from "@/lib/supabase/client";
import AuthShell from "@/components/auth/AuthShell";
import PasswordFields from "@/components/auth/PasswordFields";
import ProgressButton from "@/components/ui/ProgressButton";
import { AlertCircle, ArrowRight, CheckCircle2 } from "lucide-react";

export default function SetupPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [checkingSession, setCheckingSession] = useState(true);
  const [hasSession, setHasSession] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  // Support magic/recovery setup links (#access_token=... or ?code=...) seamlessly
  useEffect(() => {
    const supabase = createClient();
    let active = true;

    async function resolveSession() {
      const { data: { session } } = await supabase.auth.getSession();
      if (active && session) {
        setHasSession(true);
        setCheckingSession(false);
      }
    }

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      if (session) {
        setHasSession(true);
        setCheckingSession(false);
      }
    });

    resolveSession();
    const fallbackTimer = setTimeout(() => {
      if (active) setCheckingSession(false);
    }, 1800);

    return () => {
      active = false;
      clearTimeout(fallbackTimer);
      sub?.subscription?.unsubscribe?.();
    };
  }, []);

  const [portalHref, setPortalHref] = useState("/dashboard");

  useEffect(() => {
    if (!success) return undefined;
    const timer = setTimeout(() => {
      router.replace(portalHref);
    }, 1500);
    return () => clearTimeout(timer);
  }, [success, router, portalHref]);

  async function handleSetup() {
    if (password !== confirmPassword) {
      throw new Error("Passwords do not match");
    }
    if (password.length < 8) {
      throw new Error("Password must be at least 8 characters");
    }

    setError("");
    const supabase = createClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) {
      throw new Error("Your setup link has expired or is invalid. Ask your administrator for a fresh link.");
    }

    const { error: updateErr } = await supabase.auth.updateUser({ password });
    if (updateErr) throw updateErr;

    if(new URLSearchParams(window.location.search).get("staff")==="1"){
      const accepted=await fetch("/api/staff/accept",{method:"POST",headers:{Authorization:"Bearer "+session.access_token}});
      if(!accepted.ok) throw new Error("Invitation expired or unavailable. Contact your institute admin.");
    }
    const res = await fetch("/api/auth/profile", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ password_changed: true }),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json.error || "Failed to update profile status");
    }

    const role = json.profile?.role;
    const nextHref =
      role === "global_admin"
        ? "/admin"
        : role === "teacher"
        ? "/teacher"
        : role === "student"
        ? "/student"
        : "/dashboard";
    setPortalHref(nextHref);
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
            Password activated
          </h1>
          <p className="mt-2 text-sm text-light-muted">
            Taking you directly to your portal...
          </p>
          <Link
            href={portalHref}
            className="mt-6 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-light px-4 text-sm font-bold text-deep hover:bg-light/90"
          >
            <span>Open portal</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <>
          <div className="mb-6">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
              Account activation
            </span>
            <h1 className="mt-2 text-[34px] font-extrabold leading-[1.02] tracking-[-0.03em] text-light sm:text-[40px]">
              Set your permanent password.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-light-muted sm:text-base">
              Welcome to your {BRAND_FACTS.name} institute portal. Choose a private password to
              activate your account.
            </p>
          </div>

          <div className="rounded-[10px] border border-light/10 bg-surface-1 p-5 sm:p-7">
            {checkingSession ? (
              <div className="space-y-3 py-4" aria-live="polite">
                <div className="skeleton h-5 w-40" />
                <div className="skeleton h-11 w-full" />
                <div className="skeleton h-11 w-full" />
                <span className="sr-only">Verifying activation link</span>
              </div>
            ) : !hasSession ? (
              <div className="space-y-4 py-2">
                <AlertCircle className="h-7 w-7 text-danger" aria-hidden="true" />
                <h2 className="text-xl font-extrabold text-light">Activation link needed</h2>
                <p className="text-sm leading-relaxed text-light-muted">
                  Open the setup link sent by your administrator or sign in with your temporary
                  password first.
                </p>
                <Link
                  href="/login"
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-light px-4 text-sm font-bold text-deep hover:bg-light/90"
                >
                  <span>Go to sign in</span>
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
                  passwordLabel="New permanent password"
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
                  onClick={handleSetup}
                  onError={(err) => setError(err.message || "Failed to complete password setup")}
                  loadingLabel="Activating"
                  successLabel="Activated"
                  progressMs={700}
                  className="w-full"
                >
                  Activate account
                </ProgressButton>
              </form>
            )}
          </div>
        </>
      )}
    </AuthShell>
  );
}
