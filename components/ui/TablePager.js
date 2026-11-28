"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

/**
 * Pagination bar for the long ledgers. Renders nothing when the whole list
 * already fits, so short accounts never see empty controls.
 */
export default function TablePager({ page, pageSize, total, onChange, noun = "rows" }) {
  if (!total || total <= pageSize) return null;

  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const atStart = page <= 1;
  const atEnd = page >= pages;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border border-rule rounded-lg bg-sheet">
      <p className="font-mono text-[11px] text-ink-muted tnum">
        Showing {from}-{to} of {total} {noun}
      </p>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onChange(page - 1)}
          disabled={atStart}
          aria-label="Previous page"
          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-md border border-rule-strong bg-sheet text-ink-muted hover:text-ink hover:bg-well disabled:opacity-40 disabled:hover:bg-sheet"
        >
          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
        </button>
        <span className="px-2 font-mono text-[11px] text-ink-muted tnum" aria-live="polite">
          Page {page} of {pages}
        </span>
        <button
          type="button"
          onClick={() => onChange(page + 1)}
          disabled={atEnd}
          aria-label="Next page"
          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-md border border-rule-strong bg-sheet text-ink-muted hover:text-ink hover:bg-well disabled:opacity-40 disabled:hover:bg-sheet"
        >
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
