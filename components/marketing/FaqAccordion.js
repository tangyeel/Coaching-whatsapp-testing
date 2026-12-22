"use client";
import { useState } from "react";
import { Plus, Minus } from "lucide-react";
import IconSwap from "@/components/ui/IconSwap";

export default function FaqAccordion({ items = [] }) {
  const [openIdx, setOpenIdx] = useState(0);

  return (
    <div className="border-t border-light/10">
      {items.map((item, idx) => {
        const isOpen = openIdx === idx;
        return (
          <div key={idx} className="border-b border-light/10">
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={`faq-panel-${idx}`}
              onClick={() => setOpenIdx(isOpen ? null : idx)}
              className="flex min-h-[56px] w-full items-center justify-between gap-4 py-4 text-left text-base font-bold text-light sm:text-lg"
            >
              <span>{item.q}</span>
              <IconSwap first={Plus} second={Minus} active={isOpen} size={18} className="text-light-muted" />
            </button>
            {isOpen && (
              <div
                id={`faq-panel-${idx}`}
                className="faq-panel max-w-[62ch] pb-5 pr-6 text-sm leading-relaxed text-light-muted sm:text-base"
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
