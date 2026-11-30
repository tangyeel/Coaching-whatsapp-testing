"use client";

import { useEffect } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

export default function AppError({ error, reset }) {
  useEffect(() => {
    console.error("[CoachingPulse] route error", error);
    // Tell the operator. Failure here is silent on purpose: an error reporter
    // must never become a second error for the person already blocked.
    fetch("/api/monitor/client-error", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: String(error?.message || "Unknown client error").slice(0, 400),
        digest: error?.digest || null,
        path: typeof window !== "undefined" ? window.location.pathname : null,
      }),
      keepalive: true,
    }).catch(() => {});
  }, [error]);

  return (
    <main className="min-h-screen bg-paper text-ink flex items-center justify-center px-5 py-16">
      <div className="w-full max-w-lg panel p-8 sm:p-10">
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-terracotta-soft text-terracotta-ink">
          <AlertTriangle className="w-6 h-6" aria-hidden="true" />
        </span>
        <p className="mt-5 panel-eyebrow">Something broke</p>
        <h1 className="mt-2 font-serif text-2xl sm:text-3xl font-medium tracking-tight">
          This screen could not finish loading.
        </h1>
        <p className="mt-3 text-sm text-ink-muted leading-relaxed">
          Nothing was saved while the error happened. Try the screen again; if it keeps
          failing, send this page and the time it broke to your administrator.
        </p>
        {/* The digest is the only diagnostic Next exposes to the client. */}
        {error?.digest ? (
          <p className="mt-3 font-mono text-[11px] text-ink-subtle tnum">
            Reference: {error.digest}
          </p>
        ) : null}
        <div className="mt-7 flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="btn-folio w-full sm:w-auto min-h-[48px] px-6 rounded-lg btn-solid text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>Try again</span>
          </button>
          <a
            href="/"
            className="w-full sm:w-auto min-h-[48px] px-6 rounded-lg bg-sheet border border-rule-strong text-ink text-sm font-semibold inline-flex items-center justify-center hover:bg-well"
          >
            Go to home
          </a>
        </div>
      </div>
    </main>
  );
}
