"use client";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { AlertCircle, ArrowRight, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import AuthShell from "@/components/auth/AuthShell";
import ProgressButton from "@/components/ui/ProgressButton";

function ActivateContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tokenHash = searchParams.get("token_hash") || "";
  const type = searchParams.get("type") || "recovery";
  const [errorMsg, setErrorMsg] = useState("");

  async function handleActivate() {
    const staff=new URLSearchParams(window.location.hash.slice(1)).get("staff");
    if (!staff && !tokenHash) {
      throw new Error("This activation link is incomplete. Ask your administrator for a fresh link.");
    }
    setErrorMsg("");
    const supabase = createClient();
    const { error } = await supabase.auth.verifyOtp({
      token_hash: staff || tokenHash,
      type:staff?"invite":type,
    });
    if (error) {
      throw new Error("This activation link has expired or was already used. Request a fresh link or use Forgot Password.");
    }
    router.replace(staff?"/setup-password?staff=1":"/setup-password");
  }

  return (
    <AuthShell
      backHref="/login"
      backLabel="Back to sign in"
      maxWidth="max-w-[26rem]"
      footerNote="Activation links are single-use for account security."
    >
      <div className="rounded-[10px] border border-light/10 bg-surface-1 p-6 sm:p-8">
        <div className="flex h-11 w-11 items-center justify-center rounded-md border border-accent/30 bg-accent-soft text-accent">
          <ShieldCheck className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-[26px] font-extrabold leading-[1.08] tracking-[-0.02em] text-light sm:text-[30px]">
          Activate your account
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-light-muted">
          Click below to verify your invitation and choose your permanent password.
        </p>

        {errorMsg ? (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-md border border-danger/30 bg-danger-soft px-3.5 py-3 text-sm text-danger"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        ) : null}

        <div className="mt-6 space-y-3">
          <ProgressButton
            onClick={handleActivate}
            onError={(err) => setErrorMsg(err?.message || "Could not verify activation link.")}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-accent px-5 text-sm font-bold text-deep hover:bg-accent-hover"
            loadingLabel="Verifying invitation..."
          >
            <span>Continue to Set Password</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </ProgressButton>

          <Link
            href="/forgot-password"
            className="inline-flex min-h-[44px] w-full items-center justify-center text-xs font-semibold text-light-muted hover:text-light"
          >
            Link expired? Request a password reset email
          </Link>
        </div>
      </div>
    </AuthShell>
  );
}

export default function ActivatePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-deep" />}>
      <ActivateContent />
    </Suspense>
  );
}
