"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { readCookieConsent } from "@/components/CookieConsent";

export default function StickyMobileCta() {
  const [visible, setVisible] = useState(false);
  const [cookieBannerOpen, setCookieBannerOpen] = useState(false);

  useEffect(() => {
    setCookieBannerOpen(!readCookieConsent());

    const handleConsent = () => {
      setCookieBannerOpen(false);
    };
    window.addEventListener("cookie-consent-updated", handleConsent);

    const target = document.getElementById("hero-primary-ctas") || document.getElementById("hero-section");
    if (!target) {
      return () => window.removeEventListener("cookie-consent-updated", handleConsent);
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        setVisible(!entry.isIntersecting);
      },
      { threshold: 0.05 }
    );

    observer.observe(target);
    return () => {
      observer.disconnect();
      window.removeEventListener("cookie-consent-updated", handleConsent);
    };
  }, []);

  if (!visible || cookieBannerOpen) return null;

  return (
    <div
      id="sticky-mobile-cta"
      className="animate-fade-in fixed inset-x-0 bottom-0 z-40 border-t border-light/10 bg-deep px-4 pt-2.5 shadow-modal md:hidden"
      style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 10px)" }}
    >
      <div className="mx-auto flex max-w-md items-center gap-4">
        <Link
          href="/signup"
          className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-md bg-light px-3 text-sm font-bold text-deep"
        >
          Enquire now · ₹14,999/yr
        </Link>
        <a
          href="#demo"
          className="inline-flex min-h-[48px] items-center justify-center px-1 text-sm font-semibold text-light underline decoration-light/40 underline-offset-4"
        >
          Walkthrough
        </a>
      </div>
    </div>
  );
}
