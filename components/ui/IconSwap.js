"use client";

/**
 * IconSwap: two stacked icons. The old one blurs out and the new one blurs in.
 * Pass the icon components as `first` and `second`, and flip `active`.
 */
export default function IconSwap({
  first: First,
  second: Second,
  active = false,
  size = 18,
  strokeWidth = 2,
  className = "",
}) {
  return (
    <span
      aria-hidden="true"
      className={`icon-swap relative inline-flex shrink-0 items-center justify-center ${className}`}
      style={{ width: size, height: size }}
    >
      <First
        size={size}
        strokeWidth={strokeWidth}
        className="icon-swap-layer absolute inset-0"
        data-hidden={active ? "true" : "false"}
      />
      <Second
        size={size}
        strokeWidth={strokeWidth}
        className="icon-swap-layer absolute inset-0"
        data-hidden={active ? "false" : "true"}
      />
    </span>
  );
}
