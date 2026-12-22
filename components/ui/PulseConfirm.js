"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * usePulseConfirm: returns [active, fire]. Fire restarts the 240ms ring.
 */
export function usePulseConfirm(duration = 300) {
  const [active, setActive] = useState(false);
  const timerRef = useRef(null);

  const fire = useCallback(() => {
    setActive(false);
    if (timerRef.current) clearTimeout(timerRef.current);
    requestAnimationFrame(() => {
      setActive(true);
      timerRef.current = setTimeout(() => setActive(false), duration);
    });
  }, [duration]);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    []
  );

  return [active, fire];
}

/**
 * PulseConfirm: one ring expands from the action point. The parent must be
 * positioned relative. Optional short label sits under the ring.
 */
export default function PulseConfirm({ active = false, label = "", className = "" }) {
  if (!active) return null;

  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 ${className}`}
    >
      <span className="pulse-ring block h-10 w-10 rounded-full border-2 border-accent" />
      {label ? (
        <span className="absolute left-1/2 top-full mt-1 -translate-x-1/2 whitespace-nowrap rounded-full border border-light/10 bg-deep/95 px-2.5 py-1 text-[11px] font-semibold text-light">
          {label}
        </span>
      ) : null}
    </span>
  );
}
