"use client";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { BRAND_FACTS } from "@/lib/content";
import { createClient } from "@/lib/supabase/client";
import AuthShell from "@/components/auth/AuthShell";
import ProgressButton from "@/components/ui/ProgressButton";
import IconSwap from "@/components/ui/IconSwap";
import { AlertCircle, Eye, EyeOff, Mail } from "lucide-react";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const justSignedUp = searchParams.get("welcome") === "1";
  const [email, setEmail] = useState(() => searchParams.get("email") || "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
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

  async function handleLogin() {
    const nextErrors = {
      email: validateField("email", email),
      password: validateField("password", password),
    };
    setFieldErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) {
      throw new Error("Check the highlighted fields and try again.");
    }

    setError("");
    const supabase = createClient();
    const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (authErr) {
      throw new Error(authErr.message || "Invalid email or password");
    }

    const accessToken = authData?.session?.access_token;
    if (!accessToken) {
      throw new Error("Could not start a sign-in session. Please try again.");
    }

    const res = await fetch("/api/auth/profile", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!res.ok) {
      const studentRes = await fetch("/api/student/profile", {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (studentRes.ok) {
        router.replace("/student");
        return;
      }
      const errJson = await res.json().catch(() => ({}));
      await supabase.auth.signOut();
      throw new Error(errJson.error || "Profile check failed. Contact administrator.");
    }

    const { role } = await res.json().catch(() => ({}));
    if (role === "global_admin") {
      router.replace("/admin");
    } else if (role === "teacher") {
      router.replace("/teacher");
    } else if (role === "student") {
      router.replace("/student");
    } else {
      router.replace("/dashboard");
    }
  }

  return (
    <AuthShell backHref="/" backLabel={`Back to ${BRAND_FACTS.name}`}>
      <div className="mb-6">
        <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
          Staff and faculty access
        </span>
        <h1 className="mt-2 text-[34px] font-extrabold leading-[1.02] tracking-[-0.03em] text-light sm:text-[40px]">
          Sign in.
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-light-muted sm:text-base">
          Institute owners, teachers and staff sign in here. We route you to the right portal
          automatically.
        </p>
      </div>

      {justSignedUp && (
        <div
          className="mb-5 flex items-start gap-2.5 rounded-[10px] border border-accent/30 bg-accent-soft p-3.5 text-xs leading-relaxed text-light"
          role="status"
        >
          <Mail className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
          <span>
            Institute created. Sign in with this email to finish setup: create your first batch,
            import or enroll students, and send a real WhatsApp test.
          </span>
        </div>
      )}

      <div className="rounded-[10px] border border-light/10 bg-surface-1 p-5 sm:p-7">
        <form
          onSubmit={(e) => e.preventDefault()}
          noValidate
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <label htmlFor="login-email" className="block text-xs font-semibold text-light">
              Email address
            </label>
            <div className="relative">
              <Mail
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-light-subtle"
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
                className="field pl-10 pr-3"
              />
            </div>
            {fieldErrors.email && (
              <p id="login-email-error" className="text-xs font-medium text-danger" role="alert">
                {fieldErrors.email}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex min-h-[44px] items-center justify-between gap-2">
              <label htmlFor="login-password" className="block text-xs font-semibold text-light">
                Password
              </label>
              <Link
                href="/forgot-password"
                className="inline-flex min-h-[44px] items-center text-xs font-semibold text-light-muted underline-offset-4 hover:text-light hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative flex items-center">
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
            {fieldErrors.password && (
              <p id="login-password-error" className="text-xs font-medium text-danger" role="alert">
                {fieldErrors.password}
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
            onClick={handleLogin}
            onError={(err) => setError(err.message || "An unexpected error occurred during login.")}
            loadingLabel="Signing in"
            successLabel="Signed in"
            progressMs={500}
            className="mt-1 w-full"
          >
            Sign in
          </ProgressButton>
        </form>
      </div>

      <div className="mt-5 rounded-[10px] border border-light/10 bg-surface-1 px-4 py-3.5 text-center text-xs text-light-muted">
        New coaching centre?{" "}
        <Link
          href="/signup"
          className="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover"
        >
          Submit an institute enquiry
        </Link>
      </div>

      <p className="mt-4 text-center text-[11px] leading-relaxed text-light-subtle">
        Need help signing in? Contact your institute administrator.
      </p>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-deep p-8">
          <div className="rounded-[10px] border border-light/10 bg-surface-1 p-8 text-center text-sm text-light-muted">
            Loading sign in
          </div>
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
