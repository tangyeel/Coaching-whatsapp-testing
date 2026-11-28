"use client";
import { useState, useEffect, useCallback } from "react";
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

  useEffect(() => {
    const listener = (t) => {
      setToasts((prev) => [...prev, t]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((x) => x.id !== t.id));
      }, t.duration);
    };
    toastListeners.push(listener);
    return () => {
      toastListeners = toastListeners.filter((l) => l !== listener);
    };
  }, []);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((x) => x.id !== id));
  }, []);

  if (!toasts.length) return null;

  return (
    <div
      className="fixed top-4 right-4 z-[200] flex flex-col gap-2 pointer-events-none no-print"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const Icon =
          t.type === "success" ? CheckCircle2 : t.type === "error" ? AlertCircle : Info;
        const accents = {
          success: "border-l-[3px] border-l-stamp text-stamp-ink",
          error: "border-l-[3px] border-l-terracotta text-terracotta-ink",
          info: "border-l-[3px] border-l-ochre text-ochre-ink",
        };
        return (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto flex items-start gap-3 px-4 py-3 rounded-lg bg-sheet border border-rule shadow-sheet-lg max-w-sm animate-slide-in ${accents[t.type] || accents.info}`}
          >
            <Icon className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="text-xs font-medium text-ink flex-1 leading-relaxed">
              {t.message}
            </span>
            <button
              onClick={() => dismiss(t.id)}
              aria-label="Dismiss notification"
              className="text-ink-subtle hover:text-ink shrink-0 p-1 -m-1 rounded"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
