"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";

let toastListeners = [];
let toastIdCounter = 0;

export function toast(message, type = "success", duration = 4000) {
  const id = ++toastIdCounter;
  toastListeners.forEach((fn) => fn({ id, message, type, duration }));
  return id;
}
toast.success = (msg, dur) => toast(msg, "success", dur);
toast.error = (msg, dur) => toast(msg, "error", dur);
toast.info = (msg, dur) => toast(msg, "info", dur);

export function ToastContainer() {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());

  useEffect(() => {
    const timers = timersRef.current;
    const listener = (t) => {
      setToasts((prev) => [...prev, t]);
      const timerId = setTimeout(() => {
        timers.delete(t.id);
        setToasts((prev) => prev.filter((x) => x.id !== t.id));
      }, t.duration);
      timers.set(t.id, timerId);
    };
    toastListeners.push(listener);
    return () => {
      toastListeners = toastListeners.filter((l) => l !== listener);
      timers.forEach((timerId) => clearTimeout(timerId));
      timers.clear();
    };
  }, []);

  const dismiss = useCallback((id) => {
    const timerId = timersRef.current.get(id);
    if (timerId) {
      clearTimeout(timerId);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((x) => x.id !== id));
  }, []);

  if (!toasts.length) return null;

  return (
    <div
      className="no-print pointer-events-none fixed inset-x-4 bottom-20 z-[200] flex flex-col items-stretch gap-2 sm:inset-x-auto sm:bottom-auto sm:right-4 sm:top-4 sm:items-end"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const Icon =
          t.type === "success" ? CheckCircle2 : t.type === "error" ? AlertCircle : Info;
        const accents = {
          success: "border-l-accent text-accent",
          error: "border-l-danger text-danger",
          info: "border-l-light-muted text-light-muted",
        };
        return (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto flex max-w-sm items-start gap-3 rounded-[10px] border border-light/10 border-l-2 bg-surface-1 px-4 py-2.5 text-light shadow-modal animate-slide-in ${
              accents[t.type] || accents.info
            }`}
          >
            <Icon className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="flex-1 py-1 text-sm font-medium leading-relaxed text-light">
              {t.message}
            </span>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label="Dismiss notification"
              className="-mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-light-subtle hover:text-light"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
