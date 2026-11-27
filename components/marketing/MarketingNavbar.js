"use client";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowRight, Menu, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function MarketingNavbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sessionUser, setSessionUser] = useState(null);
  const toggleBtnRef = useRef(null);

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

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === "Escape" && mobileMenuOpen) {
        setMobileMenuOpen(false);
        toggleBtnRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  return (
    <header className="sticky top-0 z-50 bg-paper border-b border-rule relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-stamp flex items-center justify-center text-white font-serif text-lg font-medium tracking-tight">
              C
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-serif text-xl font-medium text-ink tracking-tight">
                CoachingPulse
              </span>
              <span className="hidden sm:inline-block text-[11px] font-medium px-2 py-0.5 rounded bg-well text-ink-muted border border-rule">
                WhatsApp OS
              </span>
            </div>
          </Link>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-8 text-sm font-medium text-ink-muted"
          >
            <Link href="/#workflows" className="hover:text-ink transition-colors py-2">
              Workflows
            </Link>
            <Link href="/#interactive-demo" className="hover:text-ink transition-colors py-2">
              Live Preview
            </Link>
            <Link href="/pricing" className="hover:text-ink transition-colors py-2">
              Pricing
            </Link>
            <Link href="/#demo" className="hover:text-ink transition-colors py-2">
              Walkthrough
            </Link>
          </nav>

          <div className="hidden md:flex items-center gap-3">
            {sessionUser ? (
              <Link
                href="/dashboard"
                className="btn-folio inline-flex items-center gap-2 px-4 min-h-[40px] rounded-md bg-stamp hover:bg-stamp-hover text-white text-sm font-medium"
              >
                <span>Open Dashboard</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="text-sm font-medium text-ink-muted hover:text-ink px-3 py-2 rounded-md transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  href="/signup"
                  className="btn-folio inline-flex items-center gap-2 px-4 min-h-[40px] rounded-md bg-stamp hover:bg-stamp-hover text-white text-sm font-medium"
                >
                  <span>Start 14-Day Free Trial</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </>
            )}
          </div>

          <div className="flex md:hidden">
            <button
              ref={toggleBtnRef}
              id="mobile-menu-toggle"
              type="button"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-drawer"
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-md border border-rule bg-sheet text-ink hover:bg-well"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Overlay Mobile Drawer with Click-Outside Dismissal */}
      {mobileMenuOpen && (
        <>
          <div
            aria-hidden="true"
            onClick={() => setMobileMenuOpen(false)}
            className="md:hidden fixed inset-0 top-16 z-40 bg-ink/25 modal-fade"
          />
          <div
            id="mobile-nav-drawer"
            className="md:hidden fixed inset-x-0 top-16 z-50 bg-sheet border-b border-rule-strong shadow-xl px-4 pt-3 pb-6 space-y-1.5 max-h-[calc(100vh-4rem)] overflow-y-auto modal-fade"
          >
          <Link
            href="/#workflows"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center min-h-[44px] px-3 rounded-md text-base font-medium text-ink hover:bg-well"
          >
            Workflows
          </Link>
          <Link
            href="/#interactive-demo"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center min-h-[44px] px-3 rounded-md text-base font-medium text-ink hover:bg-well"
          >
            Live Preview
          </Link>
          <Link
            href="/pricing"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center min-h-[44px] px-3 rounded-md text-base font-medium text-ink hover:bg-well"
          >
            Pricing
          </Link>
          <Link
            href="/#demo"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center min-h-[44px] px-3 rounded-md text-base font-medium text-ink hover:bg-well"
          >
            Book Walkthrough
          </Link>

          <div className="pt-3 mt-2 border-t border-rule flex flex-col gap-2.5">
            {sessionUser ? (
              <Link
                href="/dashboard"
                onClick={() => setMobileMenuOpen(false)}
                className="btn-folio w-full min-h-[44px] flex items-center justify-center rounded-md bg-stamp text-white font-semibold text-sm"
              >
                Open Dashboard
              </Link>
            ) : (
              <>
                <Link
                  href="/signup"
                  onClick={() => setMobileMenuOpen(false)}
                  className="btn-folio w-full min-h-[44px] flex items-center justify-center rounded-md bg-stamp text-white font-semibold text-sm"
                >
                  Start 14-Day Free Trial
                </Link>
                <Link
                  href="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="btn-folio w-full min-h-[44px] flex items-center justify-center rounded-md border border-rule bg-paper text-ink font-semibold text-sm"
                >
                  Sign In
                </Link>
              </>
            )}
          </div>
          </div>
        </>
      )}
    </header>
  );
}
