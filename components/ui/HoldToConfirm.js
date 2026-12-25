"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const RADIUS = 9;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * HoldToConfirm: destructive action that fires only after an 800ms hold.
 * Release, pointer leave, blur, or Escape cancels. Keyboard users hold Space
 * or Enter. Uses requestAnimationFrame so both the horizontal fill bar and
 * circular ring animate smoothly in sync.
 */
export default function HoldToConfirm({
  onConfirm,
  children = "Hold to delete",
  holdMs = 800,
  disabled = false,
  className = "",
}) {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const holdingRef = useRef(false);
  const rafRef = useRef(null);
  const startTimeRef = useRef(0);
  const onConfirmRef = useRef(onConfirm);

  useEffect(() => {
    onConfirmRef.current = onConfirm;
  }, [onConfirm]);

  const stopRaf = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const cancel = useCallback(() => {
    stopRaf();
    holdingRef.current = false;
    setHolding(false);
    setProgress(0);
  }, [stopRaf]);

  const start = useCallback(() => {
    if (disabled || holdingRef.current) return;
    holdingRef.current = true;
    startTimeRef.current = performance.now();
    setHolding(true);
    setProgress(0);

    const tick = (now) => {
      if (!holdingRef.current) return;
      const elapsed = Math.max(0, now - startTimeRef.current);
      const next = Math.min(1, elapsed / Math.max(1, holdMs));
      setProgress(next);

      if (next >= 1) {
        stopRaf();
        holdingRef.current = false;
        setHolding(false);
        setProgress(0);
        onConfirmRef.current?.();
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [disabled, holdMs, stopRaf]);

  useEffect(() => {
    if (!holding) return undefined;
    window.addEventListener("blur", cancel);
    return () => window.removeEventListener("blur", cancel);
  }, [holding, cancel]);

  useEffect(() => () => stopRaf(), [stopRaf]);

  const dashOffset = CIRCUMFERENCE * (1 - progress);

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
      className={`relative inline-flex min-h-[44px] select-none items-center justify-center gap-2 overflow-hidden rounded-md border px-4 text-sm font-semibold ${
        holding
          ? "border-danger/70 bg-danger/10 text-light"
          : "border-danger/35 bg-transparent text-danger hover:bg-danger/10"
      } disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-danger/45"
        style={{
          transform: `scaleX(${progress})`,
          transformOrigin: "left center",
          willChange: "transform",
        }}
      />
      <span className="relative z-10 inline-flex h-5 w-5 shrink-0 items-center justify-center">
        <svg viewBox="0 0 24 24" className="h-5 w-5 -rotate-90" aria-hidden="true">
          <circle
            cx="12"
            cy="12"
            r={RADIUS}
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.25"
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
            strokeDashoffset={dashOffset}
          />
        </svg>
      </span>
      <span className="relative z-10">{holding ? "Keep holding..." : children}</span>
    </button>
  );
}
