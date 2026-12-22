"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

/**
 * PillGlide: one pill indicator slides between tabs with translateX.
 * Equal-width tabs (the default) animate cleanly. Unequal rows change
 * the indicator width without animation and remeasure on resize.
 *
 * items: { value, label, count?, icon? }[]
 */
export default function PillGlide({
  items = [],
  value,
  onChange,
  ariaLabel = "Tabs",
  equal = true,
  className = "",
}) {
  const wrapRef = useRef(null);
  const buttonRefs = useRef([]);
  const firstMeasure = useRef(true);
  const [indicator, setIndicator] = useState({ x: 0, width: 0, animate: false });

  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.value === value)
  );
  const signature = items
    .map((item) => `${item.value}:${item.label}:${item.count ?? ""}`)
    .join("|");

  useIsomorphicLayoutEffect(() => {
    const activeButton = buttonRefs.current[activeIndex];
    if (!activeButton) return;
    const x = activeButton.offsetLeft;
    const width = activeButton.offsetWidth;
    const animate = !firstMeasure.current;
    firstMeasure.current = false;
    setIndicator({ x, width, animate });
  }, [activeIndex, signature]);

  useEffect(() => {
    const remeasure = () => {
      const activeButton = buttonRefs.current[activeIndex];
      if (!activeButton) return;
      const x = activeButton.offsetLeft;
      const width = activeButton.offsetWidth;
      setIndicator((previous) =>
        previous.x === x && previous.width === width
          ? previous
          : { x, width, animate: false }
      );
    };

    let observer;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(remeasure);
      if (wrapRef.current) observer.observe(wrapRef.current);
      buttonRefs.current.forEach((button) => {
        if (button) observer.observe(button);
      });
    }

    window.addEventListener("resize", remeasure);
    if (document.fonts?.ready) {
      document.fonts.ready.then(remeasure).catch(() => {});
    }

    return () => {
      if (observer) observer.disconnect();
      window.removeEventListener("resize", remeasure);
    };
  }, [activeIndex, signature]);

  const handleKeyDown = useCallback(
    (event) => {
      const current = items.findIndex((item) => item.value === value);
      if (current < 0) return;
      let nextIndex = null;

      if (event.key === "ArrowRight") nextIndex = (current + 1) % items.length;
      else if (event.key === "ArrowLeft")
        nextIndex = (current - 1 + items.length) % items.length;
      else if (event.key === "Home") nextIndex = 0;
      else if (event.key === "End") nextIndex = items.length - 1;

      if (nextIndex !== null) {
        event.preventDefault();
        onChange?.(items[nextIndex].value);
        buttonRefs.current[nextIndex]?.focus();
      }
    },
    [items, value, onChange]
  );

  return (
    <div
      ref={wrapRef}
      role="tablist"
      aria-label={ariaLabel}
      onKeyDown={handleKeyDown}
      className={`relative max-w-full overflow-x-auto rounded-full border border-light/10 bg-surface-2 p-[2px] ${
        equal ? "flex sm:grid" : "inline-flex"
      } ${className}`}
      style={
        equal
          ? { gridTemplateColumns: `repeat(${Math.max(items.length, 1)}, minmax(0, 1fr))` }
          : undefined
      }
    >
      <span
        aria-hidden="true"
        className="pill-glide-indicator"
        style={{
          width: `${indicator.width}px`,
          transform: `translateX(${indicator.x}px)`,
          transition: indicator.animate ? undefined : "none",
        }}
      />
      {items.map((item, index) => {
        const active = item.value === value;
        const Icon = item.icon;
        return (
          <button
            key={item.value}
            ref={(node) => {
              buttonRefs.current[index] = node;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange?.(item.value)}
            className={`relative z-10 inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-semibold sm:px-4 sm:text-sm ${
              active ? "text-deep" : "text-light-muted hover:text-light"
            }`}
          >
            {Icon ? <Icon className="h-4 w-4 shrink-0" aria-hidden="true" /> : null}
            <span>{item.label}</span>
            {item.count !== undefined ? (
              <span className="tnum text-xs opacity-70">{item.count}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
