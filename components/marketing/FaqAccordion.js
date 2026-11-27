"use client";
import { useState } from "react";
import { ChevronDown } from "lucide-react";

export default function FaqAccordion({ items = [] }) {
  const [openIdx, setOpenIdx] = useState(0);

  return (
    <div className="divide-y divide-rule border-y border-rule">
      {items.map((item, idx) => {
        const isOpen = openIdx === idx;
        return (
          <div key={idx} className="py-1">
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={`faq-panel-${idx}`}
              onClick={() => setOpenIdx(isOpen ? null : idx)}
              className="w-full py-4 text-left flex items-center justify-between gap-4 text-ink font-medium text-sm sm:text-base hover:text-stamp transition-colors"
            >
              <span>{item.q}</span>
              <ChevronDown
                className={`w-4 h-4 shrink-0 text-ink-muted transition-transform duration-150 ${
                  isOpen ? "rotate-180 text-stamp" : ""
                }`}
              />
            </button>
            {isOpen && (
              <div
                id={`faq-panel-${idx}`}
                className="pb-4 pr-6 text-xs sm:text-sm text-ink-muted leading-relaxed animate-fade-in"
              >
                {item.a}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
