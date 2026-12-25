import Image from "next/image";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { BRAND_FACTS } from "@/lib/content";

/**
 * Shared split shell for auth routes.
 * Desktop: left 5 columns is the classroom photo, darkened, with the wordmark
 * top left and one plain sentence bottom left. Right 7 columns is the form on
 * the deep canvas. Mobile: form only, wordmark and back link on top.
 */
export default function AuthShell({
  children,
  backHref = "/",
  backLabel = `Back to ${BRAND_FACTS.name}`,
  maxWidth = "max-w-[26rem]",
  footerNote = null,
}) {
  return (
    <div className="min-h-screen bg-deep text-light lg:grid lg:grid-cols-12">
      {/* ---------------- Photo panel (desktop) ---------------- */}
      <aside className="relative hidden overflow-hidden bg-deep lg:col-span-5 lg:flex lg:flex-col lg:justify-between lg:px-10 lg:py-10 xl:px-12">
        <Image
          src="/hero/classroom-hero.jpg"
          alt="An Indian coaching classroom with a teacher beside a whiteboard and a phone on a desk."
          fill
          priority
          sizes="42vw"
          className="object-cover object-[58%_50%]"
          style={{ zIndex: 0 }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-deep/70"
          style={{ zIndex: 1 }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-deep via-deep/25 to-deep/40"
          style={{ zIndex: 1 }}
        />

        <div className="relative z-10">
          <Link href="/" className="inline-flex min-h-[44px] items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-md bg-accent text-lg font-extrabold text-deep">
              {BRAND_FACTS.name.charAt(0).toUpperCase()}
            </span>
            <span className="text-xl font-extrabold tracking-tight text-light">
              {BRAND_FACTS.name}
            </span>
          </Link>
        </div>

        <div className="relative z-10 max-w-md">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light/80">
            WhatsApp operations for coaching institutes
          </p>
          <p className="mt-3 text-[28px] font-extrabold leading-[1.08] tracking-[-0.02em] text-light xl:text-[34px]">
            Attendance and fees, handled on WhatsApp.
          </p>
        </div>
      </aside>

      {/* ---------------- Form column ---------------- */}
      <main
        id="main-content"
        tabIndex={-1}
        className="relative flex min-h-screen flex-col bg-deep px-5 py-5 sm:px-8 sm:py-8 lg:col-span-7 lg:min-h-0 lg:px-12 lg:py-10"
      >
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4">
          <Link href="/" className="inline-flex min-h-[44px] items-center gap-2 lg:invisible">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-accent text-base font-extrabold text-deep">
              {BRAND_FACTS.name.charAt(0).toUpperCase()}
            </span>
            <span className="text-lg font-extrabold tracking-tight text-light">
              {BRAND_FACTS.name}
            </span>
          </Link>

          <Link
            href={backHref}
            className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-light-muted hover:text-light"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{backLabel}</span>
          </Link>
        </div>

        <div className="flex flex-1 items-center justify-center py-8 sm:py-10">
          <div className={`w-full ${maxWidth} fade-in`}>{children}</div>
        </div>

        {footerNote ? (
          <footer className="mx-auto w-full max-w-3xl text-center">
            <p className="text-[11px] leading-relaxed text-light-subtle">{footerNote}</p>
          </footer>
        ) : null}
      </main>
    </div>
  );
}
