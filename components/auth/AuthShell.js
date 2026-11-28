import Link from "next/link";
import { ArrowLeft, Check, ShieldCheck, Printer } from "lucide-react";

/**
 * Shared split-screen shell for /login, /signup and the password flows.
 *
 * Left: deep indigo panel with the brand, an editorial line and a roll-call
 * specimen built from real product vocabulary (no invented metrics).
 * Right: paper ground carrying the focused form column.
 */
export default function AuthShell({
  children,
  backHref = "/",
  backLabel = "Back to CoachingPulse",
  maxWidth = "max-w-[26rem]",
  footerNote = "CoachingPulse Multi-Tenant Portal · Official Meta Cloud API",
}) {
  return (
    <div className="min-h-screen bg-paper text-ink lg:grid lg:grid-cols-[minmax(20rem,4fr)_minmax(0,7fr)]">
      {/* ---------------- Brand panel (desktop) ---------------- */}
      <aside className="auth-panel relative hidden overflow-hidden lg:flex lg:flex-col lg:justify-between lg:px-10 lg:py-12 xl:px-12">
        <div
          aria-hidden="true"
          className="auth-ruling pointer-events-none absolute inset-0 opacity-70"
        />

        <div className="relative">
          <Link href="/" className="inline-flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-[color:var(--panel-rule)] bg-[rgba(241,242,255,0.09)] font-serif text-lg font-medium text-[color:var(--panel-ink)]">
              C
            </span>
            <span className="flex flex-col leading-tight">
              <span className="font-serif text-[19px] font-medium tracking-tight text-[color:var(--panel-ink)]">
                CoachingPulse
              </span>
              <span className="auth-eyebrow mt-0.5 font-mono text-[color:var(--panel-muted)]">
                WhatsApp Operations OS
              </span>
            </span>
          </Link>
        </div>

        <div className="relative my-10 space-y-6">
          <h2 className="font-serif text-[30px] font-medium leading-[1.18] tracking-[-0.015em] text-[color:var(--panel-ink)] xl:text-[34px]">
            The quiet ledger behind a{" "}
            <em className="italic font-normal text-[#C4B5FD]">well-run</em> coaching
            institute.
          </h2>
          <p className="max-w-sm text-[13px] leading-relaxed text-[color:var(--panel-muted)]">
            Roll-call, absent notices, fee reminders and report cards in one place. Parents
            read everything inside WhatsApp they already open every day.
          </p>

          {/* Roll-call specimen */}
          <div className="max-w-sm rounded-xl border border-[color:var(--panel-rule)] bg-[rgba(241,242,255,0.06)] p-4">
            <div className="flex items-center justify-between gap-3 border-b border-[color:var(--panel-rule)] pb-2.5">
              <span className="auth-eyebrow font-mono text-[color:var(--panel-muted)]">
                Daily roll-call
              </span>
              <span className="font-mono text-[11px] uppercase tracking-wider text-[color:var(--panel-muted)]">
                Sample
              </span>
            </div>

            <ul className="divide-y divide-[color:var(--panel-rule)]">
              {[
                { roll: "101", name: "Ananya Roy", state: "Present", tone: "ok" },
                { roll: "102", name: "Rahul Verma", state: "Absent", tone: "alert" },
                { roll: "103", name: "Priya Patel", state: "Present", tone: "ok" },
              ].map((row) => (
                <li key={row.roll} className="flex items-center justify-between gap-3 py-2">
                  <span className="flex items-baseline gap-2.5">
                    <span className="font-mono text-[11px] tabular-nums text-[color:var(--panel-muted)]">
                      #{row.roll}
                    </span>
                    <span className="text-[13px] font-medium text-[color:var(--panel-ink)]">
                      {row.name}
                    </span>
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wide ${
                      row.tone === "ok"
                        ? "bg-[rgba(196,181,253,0.16)] text-[#DDD6FE]"
                        : "bg-[rgba(253,164,175,0.16)] text-[#FDA4AF]"
                    }`}
                  >
                    {row.state}
                  </span>
                </li>
              ))}
            </ul>

            <p className="mt-2.5 border-t border-[color:var(--panel-rule)] pt-2.5 text-[11px] text-[color:var(--panel-muted)]">
              1 guardian alert queued on WhatsApp
            </p>
          </div>
        </div>

        <div className="relative space-y-2.5">
          {[
            { icon: ShieldCheck, text: "Per-institute Row Level Security isolation" },
            { icon: Check, text: "Official Meta WhatsApp Cloud API" },
            { icon: Printer, text: "A4 print parity for receipts and report cards" },
          ].map(({ icon: Icon, text }) => (
            <div key={text} className="flex items-center gap-2.5">
              <Icon className="h-3.5 w-3.5 shrink-0 text-[#C4B5FD]" aria-hidden="true" />
              <span className="text-[11.5px] text-[color:var(--panel-muted)]">{text}</span>
            </div>
          ))}
        </div>
      </aside>

      {/* ---------------- Form column ---------------- */}
      <main id="main-content" tabIndex={-1} className="relative flex min-h-screen flex-col px-5 py-5 sm:px-8 sm:py-8 lg:min-h-0 lg:px-12 lg:py-10">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center gap-2 lg:invisible">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-stamp font-serif text-base font-medium text-white">
              C
            </span>
            <span className="font-serif text-lg font-medium tracking-tight text-ink">
              CoachingPulse
            </span>
          </Link>

          <Link
            href={backHref}
            className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{backLabel}</span>
          </Link>
        </div>

        <div className="flex flex-1 items-center justify-center py-8 sm:py-10">
          <div className={`w-full ${maxWidth} fade-in`}>{children}</div>
        </div>

        <footer className="mx-auto w-full max-w-3xl text-center">
          <p className="text-[11px] leading-relaxed text-ink-subtle">{footerNote}</p>
        </footer>
      </main>
    </div>
  );
}
