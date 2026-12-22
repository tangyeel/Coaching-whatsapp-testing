"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Reveal: content fades in with a 12px lift.
 * The hidden state is armed only after JS mounts, so content stays visible
 * without JS. Reduced motion shows everything at once.
 */
export default function Reveal({
  children,
  as: Tag = "div",
  delay = 0,
  className = "",
  ...rest
}) {
  const ref = useRef(null);
  const [armed, setArmed] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (reduceMotion || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }

    const rect = node.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.95) {
      setVisible(true);
      return;
    }
    setArmed(true);
  }, []);

  useEffect(() => {
    if (!armed || visible) return undefined;
    const node = ref.current;
    if (!node) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        if (
          entries.some(
            (entry) => entry.isIntersecting || entry.boundingClientRect.top < 0
          )
        ) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -5% 0px", threshold: 0 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [armed, visible]);

  return (
    <Tag
      ref={ref}
      className={`reveal${armed ? " is-armed" : ""}${
        visible ? " is-visible" : ""
      }${className ? ` ${className}` : ""}`}
      style={{ "--reveal-delay": `${delay}ms` }}
      {...rest}
    >
      {children}
    </Tag>
  );
}
