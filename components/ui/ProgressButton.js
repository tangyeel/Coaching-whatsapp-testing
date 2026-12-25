"use client";

import { useEffect, useRef, useState } from "react";
import PulseConfirm from "./PulseConfirm";

const VARIANTS = {
  primary:
    "border border-transparent bg-light text-deep hover:bg-light/90",
  secondary:
    "border border-light/20 bg-surface-1 text-light hover:bg-surface-2",
  danger:
    "border border-danger/40 bg-transparent text-danger hover:bg-danger/10",
};

/**
 * ProgressButton: keeps its box while a plate fills left to right with
 * scaleX and the label changes to a progress word. On success it fires
 * PulseConfirm and shows a short success label.
 *
 * onClick may return a Promise. Synchronous handlers still show the
 * progress plate for progressMs so the tap has a visible answer.
 */
export default function ProgressButton({
  children,
  onClick,
  onError,
  loading = false,
  loadingLabel = "Saving",
  successLabel = "Saved",
  disabled = false,
  type = "button",
  variant = "primary",
  icon: Icon = null,
  progressMs = 600,
  className = "",
  ...rest
}) {
  const [internalBusy, setInternalBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [progress, setProgress] = useState(0);
  const [pulseKey, setPulseKey] = useState(0);
  const mountedRef = useRef(true);
  const timersRef = useRef([]);
  const rafsRef = useRef([]);

  const busy = loading || internalBusy;
  const isDone = done && !busy;

  function cancelRafs() {
    rafsRef.current.forEach(cancelAnimationFrame);
    rafsRef.current = [];
  }

  function scheduleFill() {
    cancelRafs();
    const raf1 = requestAnimationFrame(() => {
      const raf2 = requestAnimationFrame(() => {
        if (mountedRef.current) setProgress(1);
      });
      rafsRef.current.push(raf2);
    });
    rafsRef.current.push(raf1);
  }

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      timersRef.current.forEach(clearTimeout);
      rafsRef.current.forEach(cancelAnimationFrame);
      rafsRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (!loading) {
      cancelRafs();
      if (!internalBusy && !done) setProgress(0);
      return undefined;
    }
    scheduleFill();
    return () => cancelRafs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, internalBusy, done]);

  async function handleClick(event) {
    if (busy || isDone || disabled) return;

    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    cancelRafs();

    try {
      const raw = onClick?.(event);
      if (raw === false) {
        return;
      }

      setDone(false);
      setProgress(0);
      setInternalBusy(true);

      scheduleFill();

      const minimumWait = new Promise((resolve) => {
        const timer = setTimeout(resolve, progressMs);
        timersRef.current.push(timer);
      });

      let outcome = raw;
      if (raw && typeof raw.then === "function") {
        const [resolved] = await Promise.all([raw, minimumWait]);
        outcome = resolved;
      } else {
        await minimumWait;
      }

      if (!mountedRef.current) return;
      if (outcome === false) {
        setInternalBusy(false);
        setProgress(0);
        return;
      }
      setInternalBusy(false);
      setDone(true);
      setPulseKey((key) => key + 1);

      const resetTimer = setTimeout(() => {
        if (!mountedRef.current) return;
        setDone(false);
        setProgress(0);
      }, 1100);
      timersRef.current.push(resetTimer);
    } catch (error) {
      if (mountedRef.current) {
        setInternalBusy(false);
        setProgress(0);
      }
      if (typeof onError === "function") {
        onError(error);
      } else if (process.env.NODE_ENV !== "production") {
        console.error("ProgressButton action failed", error);
      }
    }
  }

  const label = busy ? loadingLabel : isDone ? successLabel : children;

  return (
    <button
      type={type}
      onClick={handleClick}
      disabled={disabled || busy || isDone}
      aria-busy={busy ? "true" : undefined}
      className={`relative inline-flex min-h-[48px] select-none items-center justify-center rounded-md px-5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60 ${
        VARIANTS[variant] || VARIANTS.primary
      } ${className}`}
      {...rest}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
      >
        <span
          className="progress-plate"
          style={{
            transform: `scaleX(${progress})`,
            transitionDuration: busy ? `${progressMs}ms` : "0ms",
          }}
        />
      </span>
      <span className="relative z-10 inline-flex items-center justify-center gap-2">
        <span
          className={`inline-flex items-center justify-center gap-2 ${
            busy || isDone ? "invisible" : "visible"
          }`}
        >
          {Icon ? <Icon className="h-4 w-4 shrink-0" /> : null}
          <span className="inline-flex items-center justify-center gap-2">{children}</span>
        </span>
        {busy || isDone ? (
          <span className="absolute inset-0 inline-flex items-center justify-center gap-2 whitespace-nowrap">
            {label}
          </span>
        ) : null}
      </span>
      {isDone ? <PulseConfirm key={pulseKey} active /> : null}
    </button>
  );
}
