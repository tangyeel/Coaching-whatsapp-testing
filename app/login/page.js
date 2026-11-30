"use client";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import AuthShell from "@/components/auth/AuthShell";
import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, Mail } from "lucide-react";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const justSignedUp = searchParams.get("welcome") === "1";
  const [email, setEmail] = useState(() => searchParams.get("email") || "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function validateField(name, value) {
    if (name === "email") {
      return EMAIL_RE.test(value.trim()) ? "" : "Enter a valid email address.";
    }
    if (name === "password") {
      return value.length > 0 ? "" : "Enter your password.";
    }
    return "";
  }

  async function handleLogin(e) {
    e.preventDefault();
    const nextErrors = {
      email: validateField("email", email),
      password: validateField("password", password),
    };
    setFieldErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) {
      return;
    }

    setLoading(true);
    setError("");

    const supabase = createClient();
    const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (authErr) {
      setError(authErr.message || "Invalid email or password");
      setLoading(false);
      return;
    }

    try {
      const res = await fetch("/api/auth/profile", {
        headers: { Authorization: `Bearer ${authData.session.access_token}` },
      });

      if (!res.ok) {
        const errJson = await res.json();
        setError(errJson.error || "Profile check failed. Contact administrator.");
        await supabase.auth.signOut();
        setLoading(false);
        return;
      }

      const { role } = await res.json();
      if (role === "global_admin") {
        router.replace("/admin");
      } else if (role === "teacher") {
        router.replace("/teacher");
      } else {
        router.replace("/dashboard");
      }
    } catch (err) {
      setError("An unexpected error occurred during login.");
      setLoading(false);
    }
  }

  return (
    <AuthShell backHref="/" backLabel="Back to CoachingPulse">
      <div className="mb-7">
        <span className="auth-eyebrow block font-mono text-stamp-ink">Staff &amp; faculty access</span>
        <h1 className="mt-2 font-serif text-[30px] font-medium leading-[1.15] tracking-[-0.02em] text-ink sm:text-[34px]">
          Sign in to your workspace
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-ink-muted">
          Institute owners, teachers and staff sign in here. We route you to the right portal
          automatically.
        </p>
      </div>

      {justSignedUp && (
        <div
          className="mb-4 flex items-start gap-2 rounded-lg border border-stamp/25 bg-stamp-soft p-3.5 text-xs leading-relaxed text-stamp-ink"
          role="status"
        >
          <Mail className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Institute created. Sign in with this email to finish setup: create your first batch,
            import or enroll students, and send a real WhatsApp test.
          </span>
        </div>
      )}

      <div className="sheet-card p-5 sm:p-7">
        <form onSubmit={handleLogin} noValidate className="space-y-4">
          {/* Email */}
          <div className="space-y-1.5">
            <label htmlFor="login-email" className="block text-xs font-semibold text-ink">
              Email address
            </label>
            <div className="relative">
              <Mail
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle"
                aria-hidden="true"
              />
              <input
                id="login-email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) {
                    setFieldErrors((prev) => ({ ...prev, email: "" }));
                  }
                }}
                onBlur={() =>
                  setFieldErrors((prev) => ({ ...prev, email: validateField("email", email) }))
                }
                placeholder="director@institute.in"
                required
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? "login-email-error" : undefined}
                className="field-folio pl-10 pr-3"
              />
            </div>
            {fieldErrors.email && (
              <p id="login-email-error" className="text-xs font-medium text-terracotta-ink" role="alert">
                {fieldErrors.email}
              </p>
            )}
          </div>

          {/* Password */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="login-password" className="block text-xs font-semibold text-ink">
                Password
              </label>
              <Link
                href="/forgot-password"
                className="text-xs font-medium text-stamp-ink underline-offset-4 hover:text-stamp-hover hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative flex items-center">
              <Lock
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle"
                aria-hidden="true"
              />
              <input
                id="login-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password) {
                    setFieldErrors((prev) => ({ ...prev, password: "" }));
                  }
                }}
                onBlur={() =>
                  setFieldErrors((prev) => ({
                    ...prev,
                    password: validateField("password", password),
                  }))
                }
                placeholder="Enter your password"
                required
                aria-invalid={Boolean(fieldErrors.password)}
                aria-describedby={fieldErrors.password ? "login-password-error" : undefined}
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
              <p
                id="login-password-error"
                className="text-xs font-medium text-terracotta-ink"
                role="alert"
              >
                {fieldErrors.password}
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

          <button type="submit" disabled={loading} className="btn-folio-primary mt-1">
            {loading ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                <span>Verifying account</span>
              </>
            ) : (
              <>
                <span>Sign In</span>
                <ArrowRight className="btn-arrow h-4 w-4" aria-hidden="true" />
              </>
            )}
          </button>
        </form>
      </div>

      <div className="mt-5 rounded-lg border border-rule bg-well/60 px-4 py-3.5 text-center text-xs text-ink-muted">
        New coaching centre?{" "}
        <Link
          href="/signup"
          className="font-semibold text-stamp-ink underline underline-offset-4 hover:text-stamp-hover"
        >
          Create your workspace
        </Link>
      </div>

      <p className="mt-4 text-center text-[11px] leading-relaxed text-ink-subtle">
        Need help signing in? Contact your institute administrator.
      </p>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-paper p-8">
          <div className="sheet-card w-full max-w-md p-8 text-center text-sm text-ink-muted">
            Loading sign in
          </div>
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
