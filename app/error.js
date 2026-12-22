"use client";

import { useEffect } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

export default function AppError({ error, reset }) {
  useEffect(() => {
    console.error("[CoachingPulse] route error", error);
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
    <main id="main-content" className="flex min-h-screen items-center justify-center bg-deep px-5 py-16 text-light">
      <div className="w-full max-w-2xl">
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-md border border-danger/30 bg-danger-soft text-danger">
          <AlertTriangle className="h-6 w-6" aria-hidden="true" />
        </span>
        <p className="mt-6 text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
          Something broke
        </p>
        <h1 className="mt-3 text-[36px] font-extrabold leading-[1] tracking-[-0.03em] text-light sm:text-[56px]">
          This screen could not finish loading.
        </h1>
        <p className="mt-5 max-w-lg text-base leading-relaxed text-light-muted">
          Nothing was saved while the error happened. Try the screen again; if it keeps failing,
          send this page and the time it broke to your administrator.
        </p>
        {error?.digest ? (
          <p className="mt-3 text-[11px] font-semibold tracking-wide text-light-subtle tnum">
            Reference: {error.digest}
          </p>
        ) : null}
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-md bg-light px-6 text-sm font-bold text-deep hover:bg-light/90"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Try again</span>
          </button>
          <a
            href="/"
            className="inline-flex min-h-[48px] items-center justify-center rounded-md border border-light/20 bg-surface-1 px-6 text-sm font-semibold text-light hover:bg-surface-2"
          >
            Go to home
          </a>
        </div>
      </div>
    </main>
  );
}
