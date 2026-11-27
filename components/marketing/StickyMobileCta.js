"use client";
import { useState, useEffect } from "react";
import Link from "next/link";

export default function StickyMobileCta() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const target = document.getElementById("hero-primary-ctas") || document.getElementById("hero-section");
    if (!target) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        // Show sticky action bar strictly after the hero CTAs leave the viewport
        setVisible(!entry.isIntersecting);
      },
      { threshold: 0.05 }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  if (!visible) return null;

  return (
    <div
      id="sticky-mobile-cta"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-sheet border-t border-rule px-4 pt-2.5 shadow-sheet-lg animate-fade-in"
      style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 10px)" }}
    >
      <div className="flex items-center gap-2.5 max-w-md mx-auto">
        <Link
          href="/signup"
          className="btn-folio flex-1 min-h-[44px] flex items-center justify-center rounded-md bg-stamp text-white text-xs font-semibold"
        >
          Start 14-Day Trial
        </Link>
        <a
          href="#demo"
          className="btn-folio min-h-[44px] px-4 flex items-center justify-center rounded-md border border-rule bg-paper text-ink text-xs font-semibold"
        >
          Book Walkthrough
        </a>
      </div>
    </div>
  );
}
