"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { lockBodyScroll, unlockBodyScroll } from "./useDialogKeys";

/**
 * StageFocus: a solid dark overlay that dims the page while a dialog,
 * search, or sheet is open. No blur. Consumers place the active surface at
 * a higher z-index. Optional click dismiss and shared ref-counted scroll lock.
 */
export default function StageFocus({
  open = false,
  onDismiss,
  z = 120,
  lockScroll = false,
  className = "",
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open || !lockScroll) return undefined;
    lockBodyScroll();
    return () => {
      unlockBodyScroll();
    };
  }, [open, lockScroll]);

  if (!mounted || !open) return null;

  return createPortal(
    <div
      aria-hidden="true"
      onClick={onDismiss}
      className={`stage-focus fixed inset-0 bg-deep/80 ${className}`}
      style={{ zIndex: z }}
    />,
    document.body
  );
}
