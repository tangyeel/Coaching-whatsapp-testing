import Link from "next/link";
import { BRAND_FACTS } from "@/lib/content";

const COLUMNS = [
  {
    title: "Product",
    links: [
      { label: "How it works", href: "/#how" },
      { label: "Features", href: "/#features" },
      { label: "Pricing", href: "/pricing" },
      { label: "Walkthrough", href: "/#demo" },
    ],
  },
  {
    title: "Portals",
    links: [
      { label: "Sign in", href: "/login" },
      { label: "Start free", href: "/signup" },
      { label: "Student record", href: "/login" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Privacy Policy", href: "/privacy" },
      { label: "Terms of Service", href: "/terms" },
    ],
  },
  {
    title: "Contact",
    links: [
      { label: "Book a walkthrough", href: "/#demo" },
      { label: "FAQ", href: "/#faq" },
    ],
  },
];

export default function MarketingFooter() {
  return (
    <footer className="border-t border-light/10 bg-deep px-5 pb-24 pt-12 sm:px-8 md:pb-12 lg:px-12">
      <div className="mx-auto max-w-[1280px]">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-accent text-lg font-extrabold text-deep">
                C
              </div>
              <span className="min-w-0 text-3xl font-extrabold leading-none tracking-[-0.04em] text-light sm:text-4xl lg:text-[44px]">
                CoachingPulse
              </span>
            </div>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-light-muted">
              {BRAND_FACTS.tagline}.
            </p>
          </div>

          <nav
            aria-label="Footer"
            className="grid grid-cols-2 gap-8 sm:grid-cols-4 lg:col-span-7"
          >
            {COLUMNS.map((col) => (
              <div key={col.title}>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-subtle">
                  {col.title}
                </p>
                <ul className="mt-3 space-y-1">
                  {col.links.map((link) => (
                    <li key={link.label}>
                      <Link
                        href={link.href}
                        className="inline-flex min-h-[44px] items-center text-sm font-semibold text-light-muted hover:text-light"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-light/10 pt-6 text-xs text-light-subtle sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} {BRAND_FACTS.name}. {BRAND_FACTS.gstNote}.
          </p>
          <p>Built for Indian coaching institutes · Runs on official WhatsApp Business API</p>
        </div>
      </div>
    </footer>
  );
}
