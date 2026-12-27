"use client";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowRight, Mail, Menu, Phone, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { BRAND_FACTS } from "@/lib/content";
import IconSwap from "@/components/ui/IconSwap";
import StageFocus from "@/components/ui/StageFocus";
import useDialogKeys from "@/components/ui/useDialogKeys";

const NAV_LINKS = [
  { href: "/#how", label: "How it works" },
  { href: "/#features", label: "Features" },
  { href: "/pricing", label: "Pricing" },
  { href: "/#faq", label: "FAQ" },
];

export default function MarketingNavbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sessionUser, setSessionUser] = useState(null);
  const toggleBtnRef = useRef(null);
  useDialogKeys(mobileMenuOpen, () => setMobileMenuOpen(false));

  useEffect(() => {
    async function checkUser() {
      try {
        const supabase = createClient();
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (session?.user) {
          setSessionUser(session.user);
        }
      } catch (e) {
        // Ignore auth check error on public pages
      }
    }
    checkUser();
  }, []);

  return (
    <header className="sticky top-0 z-50 border-b border-light/10 bg-deep">
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-12">
        <div className="flex h-16 items-center justify-between">
          <Link href="/" className="flex min-h-[44px] items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-accent text-lg font-extrabold tracking-tight text-deep">
              {BRAND_FACTS.name.charAt(0).toUpperCase()}
            </div>
            <span className="text-xl font-extrabold tracking-tight text-light">
              {BRAND_FACTS.name}
            </span>
          </Link>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-8 text-sm font-medium text-light-muted md:flex"
          >
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="nav-link flex min-h-[44px] items-center hover:text-light"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="hidden shrink-0 items-center gap-2 md:flex">
            {sessionUser ? (
              <Link
                href="/dashboard"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-light px-4 text-sm font-bold text-deep hover:bg-light/90"
              >
                <span>Open Dashboard</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="inline-flex min-h-[44px] items-center px-3 text-sm font-medium text-light-muted hover:text-light"
                >
                  Sign in
                </Link>
                <Link
                  href="/signup"
                  className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-md bg-light px-4 text-sm font-bold text-deep hover:bg-light/90"
                >
                  <span>Enquire Now</span>
                </Link>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 md:hidden">
            <button
              ref={toggleBtnRef}
              id="mobile-menu-toggle"
              type="button"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-drawer"
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="flex h-11 w-11 items-center justify-center rounded-md border border-light/15 bg-surface-1 text-light hover:bg-surface-2"
            >
              <IconSwap first={Menu} second={X} active={mobileMenuOpen} size={20} />
            </button>
          </div>
        </div>
      </div>

      {mobileMenuOpen && (
        <>
          <StageFocus open onDismiss={() => setMobileMenuOpen(false)} z={40} />
          <div
            id="mobile-nav-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            className="origin-menu fixed inset-x-0 top-16 z-50 max-h-[calc(100vh-4rem)] space-y-0.5 overflow-y-auto border-b border-light/10 bg-surface-1 px-4 pb-6 pt-3 shadow-modal md:hidden"
            data-ready="true"
            style={{ transformOrigin: "top right" }}
          >
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[56px] items-center rounded-md px-3 text-base font-semibold text-light hover:bg-surface-2"
              >
                {link.label}
              </Link>
            ))}

            <div className="mt-2 flex flex-col gap-2.5 border-t border-light/10 pt-3">
              {sessionUser ? (
                <Link
                  href="/dashboard"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex min-h-[52px] w-full items-center justify-center rounded-md bg-light text-sm font-bold text-deep"
                >
                  Open Dashboard
                </Link>
              ) : (
                <>
                  <Link
                    href="/signup"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex min-h-[52px] w-full items-center justify-center rounded-md bg-light text-sm font-bold text-deep"
                  >
                    Enquire Now
                  </Link>
                  <Link
                    href="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex min-h-[52px] w-full items-center justify-center rounded-md border border-light/15 bg-surface-2 text-sm font-semibold text-light"
                  >
                    Sign in
                  </Link>
                </>
              )}
              <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-t border-light/10 pt-3 text-xs font-medium text-light-muted">
                {BRAND_FACTS.supportPhone ? (
                  <a
                    href={`tel:${BRAND_FACTS.supportPhone.replace(/\s+/g, "")}`}
                    className="inline-flex min-h-[44px] items-center gap-1.5 hover:text-light"
                  >
                    <Phone className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                    <span className="tnum">{BRAND_FACTS.supportPhone}</span>
                  </a>
                ) : null}
                <a
                  href={`mailto:${BRAND_FACTS.supportEmail}`}
                  className="inline-flex min-h-[44px] items-center gap-1.5 break-all hover:text-light"
                >
                  <Mail className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  <span>{BRAND_FACTS.supportEmail}</span>
                </a>
              </div>
            </div>
          </div>
        </>
      )}
    </header>
  );
}
