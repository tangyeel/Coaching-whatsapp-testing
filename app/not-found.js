import Link from "next/link";
import { ArrowRight, Compass } from "lucide-react";

export const metadata = {
  title: "Page not found",
};

export default function NotFound() {
  return (
    <main id="main-content" className="flex min-h-screen items-center justify-center bg-deep px-5 py-16 text-light">
      <div className="w-full max-w-2xl">
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-md border border-accent/30 bg-accent-soft text-accent">
          <Compass className="h-6 w-6" aria-hidden="true" />
        </span>
        <p className="mt-6 text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
          Error 404
        </p>
        <h1 className="mt-3 text-[40px] font-extrabold leading-[0.98] tracking-[-0.03em] text-light sm:text-[64px]">
          This page is not in the register.
        </h1>
        <p className="mt-5 max-w-lg text-base leading-relaxed text-light-muted">
          The link may be old, or the page may have moved. Your students, batches and invoices
          are untouched.
        </p>
        <div className="mt-8 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
          <Link
            href="/"
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-md bg-light px-6 text-sm font-bold text-deep hover:bg-light/90"
          >
            <span>Back to home</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            href="/login"
            className="inline-flex min-h-[48px] items-center justify-center rounded-md border border-light/20 bg-surface-1 px-6 text-sm font-semibold text-light hover:bg-surface-2"
          >
            Sign in instead
          </Link>
        </div>
      </div>
    </main>
  );
}
