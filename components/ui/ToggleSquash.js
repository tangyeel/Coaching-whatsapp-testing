"use client";

import { useState } from "react";

/**
 * ToggleSquash: role="switch" with a thumb that squashes on press and
 * springs back on release. The hit area is at least 44px tall.
 */
export default function ToggleSquash({
  id,
  checked = false,
  onChange,
  label,
  ariaLabel,
  disabled = false,
  className = "",
}) {
  const [pressed, setPressed] = useState(false);
  const squash = pressed && !disabled;

  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label ? undefined : ariaLabel}
      disabled={disabled}
      onClick={() => onChange?.(!checked)}
      onPointerDown={() => setPressed(true)}
      onPointerUp={() => setPressed(false)}
      onPointerLeave={() => setPressed(false)}
      onPointerCancel={() => setPressed(false)}
      onBlur={() => setPressed(false)}
      className={`inline-flex min-h-[44px] select-none items-center gap-3 rounded-md text-left disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      <span
        aria-hidden="true"
        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border p-[2px] ${
          checked ? "border-accent bg-accent" : "border-light/25 bg-surface-3"
        }`}
      >
        <span
          className={`toggle-thumb block h-[22px] w-[22px] rounded-full ${
            checked ? "bg-deep" : "bg-light"
          }`}
          style={{
            transform: `translateX(${checked ? 20 : 0}px) scaleX(${squash ? 1.14 : 1}) scaleY(${
              squash ? 0.86 : 1
            })`,
          }}
        />
      </span>
      {label ? <span className="text-sm font-medium text-light">{label}</span> : null}
    </button>
  );
}
