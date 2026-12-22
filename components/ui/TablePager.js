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
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-light/10 px-1 py-3">
      <p className="tnum text-xs text-light-muted">
        Showing {from}-{to} of {total} {noun}
      </p>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onChange(page - 1)}
          disabled={atStart}
          aria-label="Previous page"
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-light/15 bg-surface-1 text-light-muted hover:bg-surface-2 hover:text-light disabled:opacity-40"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>
        <span className="tnum px-2 text-xs text-light-muted" aria-live="polite">
          Page {page} of {pages}
        </span>
        <button
          type="button"
          onClick={() => onChange(page + 1)}
          disabled={atEnd}
          aria-label="Next page"
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-light/15 bg-surface-1 text-light-muted hover:bg-surface-2 hover:text-light disabled:opacity-40"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
