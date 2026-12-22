"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Search, X } from "lucide-react";
import StageFocus from "./StageFocus";
import useDialogKeys from "./useDialogKeys";

/**
 * SearchExpand: a collapsed search chip expands into a top search sheet.
 * The rest of the page dims behind StageFocus. It auto-focuses, filters
 * live through onQueryChange, closes on Escape or backdrop click, and
 * returns focus to the trigger. Cmd/Ctrl+K opens it when hotkey is true.
 */
export default function SearchExpand({
  label = "Search",
  placeholder = "Type to search",
  query,
  onQueryChange,
  hotkey = true,
  className = "",
  children,
}) {
  const [open, setOpen] = useState(false);
  const [internalQuery, setInternalQuery] = useState("");
  const [mounted, setMounted] = useState(false);
  const inputRef = useRef(null);

  const value = query !== undefined ? query : internalQuery;
  const controlled = query !== undefined;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const closeSearch = useCallback(() => {
    setOpen(false);
  }, []);

  useDialogKeys(open, closeSearch);

  useEffect(() => {
    if (!hotkey) return undefined;
    const onKeyDown = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hotkey]);

  function updateQuery(nextValue) {
    if (!controlled) setInternalQuery(nextValue);
    onQueryChange?.(nextValue);
  }

  const panel = (
    <>
      <StageFocus open={open} onDismiss={closeSearch} z={120} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="fade-in fixed inset-x-3 top-4 z-[130] mx-auto max-w-xl sm:top-24"
      >
        <div className="flex items-center gap-1 rounded-[10px] border border-light/20 bg-surface-1 px-2 shadow-modal focus-within:border-accent">
          <Search className="ml-1.5 h-4 w-4 shrink-0 text-light-muted" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={value}
            onChange={(event) => updateQuery(event.target.value)}
            placeholder={placeholder}
            aria-label={label}
            autoComplete="off"
            className="h-12 min-w-0 flex-1 bg-transparent px-2 text-base text-light placeholder:text-light-subtle focus:outline-none sm:text-sm"
          />
          <button
            type="button"
            onClick={closeSearch}
            aria-label="Close search"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-light-muted hover:bg-surface-2 hover:text-light"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        {children ? (
          <div className="mt-2 max-h-[62vh] overflow-y-auto rounded-[10px] border border-light/10 bg-surface-1 p-2 shadow-modal">
            {children}
          </div>
        ) : null}
      </div>
    </>
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={value ? `${label}: ${value}` : label}
        className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-3 text-sm font-medium sm:px-3.5 ${
          value
            ? "border-accent/40 bg-accent-soft text-light hover:border-accent"
            : "border-light/15 bg-surface-2 text-light-muted hover:border-light/25 hover:text-light"
        } ${className}`}
      >
        <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="hidden max-w-[140px] truncate sm:inline">
          {value ? value : label}
        </span>
        {hotkey && !value ? (
          <kbd className="hidden rounded border border-light/15 px-1.5 py-0.5 text-[11px] font-semibold text-light-subtle sm:inline">
            Ctrl K
          </kbd>
        ) : null}
      </button>
      {mounted && open ? createPortal(panel, document.body) : null}
    </>
  );
}
