"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const RADIUS = 9;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * HoldToConfirm: destructive action that fires only after an 800ms hold.
 * Release, pointer leave, blur, or Escape cancels. Keyboard users hold Space
 * or Enter. The ring fills through stroke-dashoffset.
 */
export default function HoldToConfirm({
  onConfirm,
  children = "Hold to delete",
  holdMs = 800,
  disabled = false,
  className = "",
}) {
  const [holding, setHolding] = useState(false);
  const holdingRef = useRef(false);
  const timerRef = useRef(null);

  const cancel = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    holdingRef.current = false;
    setHolding(false);
  }, []);

  const start = useCallback(() => {
    if (disabled || holdingRef.current) return;
    holdingRef.current = true;
    setHolding(true);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      holdingRef.current = false;
      setHolding(false);
      onConfirm?.();
    }, holdMs);
  }, [disabled, holdMs, onConfirm]);

  useEffect(() => {
    if (!holding) return undefined;
    window.addEventListener("blur", cancel);
    return () => window.removeEventListener("blur", cancel);
  }, [holding, cancel]);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    []
  );

  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={typeof children === "string" ? children : "Hold to confirm"}
      onPointerDown={(event) => {
        if (event.pointerType === "mouse" && event.button !== 0) return;
        start();
      }}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onPointerLeave={cancel}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          cancel();
          return;
        }
        if ((event.key === " " || event.key === "Enter") && !event.repeat) {
          event.preventDefault();
          start();
        }
      }}
      onKeyUp={(event) => {
        if (event.key === " " || event.key === "Enter") {
          event.preventDefault();
          cancel();
        }
      }}
      onBlur={cancel}
      onContextMenu={(event) => event.preventDefault()}
      data-holding={holding ? "true" : "false"}
      style={{ touchAction: "none" }}
      className={`inline-flex min-h-[44px] select-none items-center justify-center gap-2 rounded-md border px-4 text-sm font-semibold ${
        holding
          ? "border-danger/60 bg-danger/15 text-danger"
          : "border-danger/35 bg-transparent text-danger hover:bg-danger/10"
      } disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      <span className="relative inline-flex h-5 w-5 shrink-0 items-center justify-center">
        <svg viewBox="0 0 24 24" className="h-5 w-5 -rotate-90" aria-hidden="true">
          <circle
            cx="12"
            cy="12"
            r={RADIUS}
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.22"
            strokeWidth="2.5"
          />
          <circle
            cx="12"
            cy="12"
            r={RADIUS}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={holding ? 0 : CIRCUMFERENCE}
            style={{
              transition: holding ? `stroke-dashoffset ${holdMs}ms linear` : "none",
            }}
          />
        </svg>
      </span>
      <span>{holding ? "Keep holding..." : children}</span>
    </button>
  );
}
