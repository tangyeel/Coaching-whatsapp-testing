import Link from "next/link";
import { BRAND_FACTS } from "@/lib/content";

export default function MarketingFooter() {
  return (
    <footer className="border-t border-rule bg-well/60 pt-10 pb-24 md:py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-md bg-stamp flex items-center justify-center text-white font-serif font-medium text-sm">
              C
            </div>
            <span className="font-serif font-medium text-lg text-ink">
              {BRAND_FACTS.name}
            </span>
          </div>
          <p className="text-xs text-ink-muted">
            {BRAND_FACTS.tagline}. {BRAND_FACTS.gstNote}.
          </p>
        </div>

        <nav
          aria-label="Footer"
          className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-ink-muted"
        >
          <Link href="/pricing" className="py-2 hover:text-ink transition-colors">
            Pricing &amp; Plans
          </Link>
          <Link href="/signup" className="py-2 hover:text-ink transition-colors">
            Start Trial
          </Link>
          <Link href="/login" className="py-2 hover:text-ink transition-colors">
            Portal Sign In
          </Link>
          <Link href="/privacy" className="py-2 hover:text-ink transition-colors">
            Privacy Policy
          </Link>
          <Link href="/terms" className="py-2 hover:text-ink transition-colors">
            Terms of Service
          </Link>
        </nav>
      </div>
    </footer>
  );
}
