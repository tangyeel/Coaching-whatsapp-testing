"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
} from "lucide-react";

export default function SetupPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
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

  useEffect(() => {
    if (!success) return undefined;
    const timer = setTimeout(() => {
      router.replace("/");
    }, 1500);
    return () => clearTimeout(timer);
  }, [success, router]);

  const hasMinChars = password.length >= 6;
  const passwordsMatch = Boolean(password) && password === confirmPassword;

  async function handleSetup(e) {
    e.preventDefault();
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const supabase = createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        setError("Your setup link has expired or is invalid. Ask your administrator for a fresh link.");
        return;
      }

      const { error: updateErr } = await supabase.auth.updateUser({ password });
      if (updateErr) throw updateErr;

      const res = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ password_changed: true }),
      });

      if (!res.ok) {
        const json = await res.json();
        throw new Error(json.error || "Failed to update profile status");
      }

      setSuccess(true);
    } catch (err) {
      setError(err.message || "Failed to complete password setup");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-paper paper-grain text-ink flex flex-col justify-between px-4 py-8 sm:px-6 lg:px-8">
      <div className="max-w-md w-full mx-auto text-center pt-2">
        <Link href="/" className="inline-flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-md bg-stamp flex items-center justify-center text-white font-serif text-lg font-medium">
            C
          </div>
          <span className="font-serif text-2xl font-medium text-ink tracking-tight">
            CoachingPulse
          </span>
        </Link>
      </div>

      <main className="w-full max-w-md mx-auto my-auto py-4 fade-in">
        <div className="text-center mb-7">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-stamp-soft border border-stamp/20 text-stamp-ink text-[11px] font-mono font-medium mb-3">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Account Activation</span>
          </div>
          <h1 className="font-serif text-3xl font-medium tracking-tight text-ink">
            Set Your Permanent Password
          </h1>
          <p className="text-ink-muted text-sm mt-2 leading-relaxed">
            Welcome to your CoachingPulse institute portal. Choose a private password to activate your account.
          </p>
        </div>

        <div className="panel-strong p-6 sm:p-8 ">
          {checkingSession ? (
            <div className="py-8 text-center text-xs text-ink-muted">
              Verifying activation link...
            </div>
          ) : !hasSession ? (
            <div className="space-y-4 text-center py-2">
              <AlertCircle className="w-8 h-8 text-terracotta-ink mx-auto" />
              <div className="space-y-1">
                <h2 className="font-serif text-lg font-medium text-ink">Activation Link Needed</h2>
                <p className="text-xs text-ink-muted leading-relaxed">
                  Open the setup link sent by your administrator or sign in with your temporary password first.
                </p>
              </div>
              <Link
                href="/login"
                className="btn-folio w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg btn-solid text-xs font-semibold"
              >
                <span>Go to Sign In</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ) : success ? (
            <div className="space-y-4 fade-in py-2">
              <div className="w-11 h-11 bg-stamp-soft text-stamp-ink rounded-md flex items-center justify-center border border-stamp/20">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h2 className="font-serif text-xl font-medium text-ink">Password Activated</h2>
                <p className="text-xs sm:text-sm text-ink-muted">
                  Taking you directly to your portal...
                </p>
              </div>
              <Link
                href="/"
                className="btn-folio w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg btn-solid text-xs sm:text-sm font-semibold"
              >
                <span>Open Portal</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSetup} noValidate className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="setup-password" className="block text-xs font-semibold text-ink">
                  New Permanent Password
                </label>
                <div className="relative flex items-center">
                  <Lock className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="setup-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError("");
                    }}
                    placeholder="Minimum 6 characters"
                    className="w-full bg-sheet border border-rule focus:border-stamp rounded-md pl-10 pr-12 min-h-[44px] text-base sm:text-sm text-ink placeholder:text-ink-subtle transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-0 top-0 min-w-[44px] min-h-[44px] flex items-center justify-center text-ink-muted hover:text-ink rounded-r-md"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="setup-confirm" className="block text-xs font-semibold text-ink">
                  Confirm Password
                </label>
                <div className="relative flex items-center">
                  <Lock className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="setup-confirm"
                    type={showConfirm ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (error) setError("");
                    }}
                    placeholder="Repeat password"
                    className="w-full bg-sheet border border-rule focus:border-stamp rounded-md pl-10 pr-12 min-h-[44px] text-base sm:text-sm text-ink placeholder:text-ink-subtle transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((prev) => !prev)}
                    aria-label={showConfirm ? "Hide confirm password" : "Show confirm password"}
                    className="absolute right-0 top-0 min-w-[44px] min-h-[44px] flex items-center justify-center text-ink-muted hover:text-ink rounded-r-md"
                  >
                    {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-mono border ${
                    hasMinChars
                      ? "bg-stamp-soft text-stamp-ink border-stamp/25"
                      : "bg-well text-ink-muted border-rule"
                  }`}
                >
                  {hasMinChars && <Check className="w-3 h-3" />}
                  <span>6+ characters</span>
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-mono border ${
                    passwordsMatch
                      ? "bg-stamp-soft text-stamp-ink border-stamp/25"
                      : "bg-well text-ink-muted border-rule"
                  }`}
                >
                  {passwordsMatch && <Check className="w-3 h-3" />}
                  <span>Passwords match</span>
                </span>
              </div>

              {error && (
                <div
                  className="flex items-start gap-2 p-3 text-xs text-terracotta-ink bg-terracotta-soft border border-terracotta/25 rounded-md"
                  role="alert"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="btn-folio w-full min-h-[48px] bg-stamp hover:bg-stamp-hover disabled:opacity-50 text-white font-semibold rounded-md text-sm flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
              >
                {loading ? (
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    <span>Activate Account &amp; Proceed</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </main>

      <footer className="max-w-md w-full mx-auto text-center text-[11px] text-ink-subtle pt-4">
        <span>CoachingPulse Multi-Tenant Portal</span>
      </footer>
    </div>
  );
}
