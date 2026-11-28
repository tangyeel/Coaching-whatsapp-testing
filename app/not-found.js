import Link from "next/link";
import { ArrowRight, Compass } from "lucide-react";

export const metadata = {
  title: "Page not found",
};

export default function NotFound() {
  return (
    <main className="min-h-screen bg-paper text-ink flex items-center justify-center px-5 py-16">
      <div className="w-full max-w-lg panel p-8 sm:p-10 text-center">
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-stamp-soft text-stamp-ink">
          <Compass className="w-6 h-6" aria-hidden="true" />
        </span>
        <p className="mt-5 panel-eyebrow">Error 404</p>
        <h1 className="mt-2 font-serif text-2xl sm:text-3xl font-medium tracking-tight">
          This page is not in the register.
        </h1>
        <p className="mt-3 text-sm text-ink-muted leading-relaxed">
          The link may be old, or the page may have moved. Your students, batches and
          invoices are untouched.
        </p>
        <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href="/"
            className="btn-folio w-full sm:w-auto min-h-[48px] px-6 rounded-lg btn-solid text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            <span>Back to home</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
          <Link
            href="/login"
            className="w-full sm:w-auto min-h-[48px] px-6 rounded-lg bg-sheet border border-rule-strong text-ink text-sm font-semibold inline-flex items-center justify-center hover:bg-well"
          >
            Sign in instead
          </Link>
        </div>
      </div>
    </main>
  );
}
