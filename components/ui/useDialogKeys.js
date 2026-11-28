"use client";

import { useEffect, useRef } from "react";

const FOCUSABLE = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

let openDialogs = 0;
let previousOverflow = "";

function topDialog() {
  const dialogs = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
  return dialogs.length ? dialogs[dialogs.length - 1] : null;
}

function focusableIn(root) {
  return Array.from(root.querySelectorAll(FOCUSABLE)).filter(
    (el) => el.offsetWidth > 0 || el.offsetHeight > 0
  );
}

/**
 * The keyboard contract every dialog in the portal shares: Escape closes it,
 * Tab cycles inside the panel instead of walking into the page behind it, the
 * page underneath stops scrolling, and focus returns to the control that
 * opened the dialog once it closes.
 *
 * Dialogs keep their own markup; they only need `role="dialog"` and
 * `aria-modal="true"` on the panel for this to attach.
 */
export default function useDialogKeys(open, onClose) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;

    const restoreTo = document.activeElement;
    openDialogs += 1;
    if (openDialogs === 1) {
      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }

    const root = topDialog();
    if (root) {
      const first = focusableIn(root)[0];
      if (first) first.focus({ preventScroll: true });
    }

    const onKeyDown = (event) => {
      const panel = topDialog();
      if (!panel) return;

      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current?.();
        return;
      }

      if (event.key !== "Tab") return;

      const items = focusableIn(panel);
      if (items.length === 0) {
        event.preventDefault();
        return;
      }

      const firstItem = items[0];
      const lastItem = items[items.length - 1];

      if (!panel.contains(document.activeElement)) {
        event.preventDefault();
        firstItem.focus({ preventScroll: true });
        return;
      }

      if (event.shiftKey && document.activeElement === firstItem) {
        event.preventDefault();
        lastItem.focus({ preventScroll: true });
      } else if (!event.shiftKey && document.activeElement === lastItem) {
        event.preventDefault();
        firstItem.focus({ preventScroll: true });
      }
    };

    document.addEventListener("keydown", onKeyDown, true);

    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      openDialogs -= 1;
      if (openDialogs === 0) document.body.style.overflow = previousOverflow;
      if (restoreTo instanceof HTMLElement) restoreTo.focus({ preventScroll: true });
    };
  }, [open]);
}
