"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, X } from "lucide-react";
import HoldToConfirm from "@/components/ui/HoldToConfirm";
import useDialogKeys from "@/components/ui/useDialogKeys";

/**
 * Reusable dark-mode confirmation dialog for destructive and messaging actions.
 * Optionally supports HoldToConfirm for irreversible actions and a single text
 * input (e.g. reversal reason).
 */
export default function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  danger = false,
  holdToConfirm = false,
  inputLabel = "",
  inputPlaceholder = "",
  inputValue = "",
  onInputChange = null,
  busy = false,
  onConfirm,
  onCancel,
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useDialogKeys(open, () => {
    if (!busy) onCancel?.();
  });

  if (!mounted || !open) return null;

  const dialog = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel?.();
      }}
      className="fixed inset-0 z-[160] flex items-start justify-center overflow-y-auto bg-deep/80 p-4 modal-fade sm:items-center"
    >
      <div className="my-auto max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto rounded-[10px] border border-light/15 bg-surface-1 p-6 shadow-modal">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            {danger ? (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-danger/25 bg-danger-soft text-danger">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </div>
            ) : null}
            <div className="min-w-0">
              <h2
                id="confirm-dialog-title"
                className="text-[20px] font-extrabold leading-tight tracking-[-0.02em] text-light"
              >
                {title}
              </h2>
              {description ? (
                <p className="mt-1.5 text-sm leading-relaxed text-light-muted">
                  {description}
                </p>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            aria-label="Close dialog"
            disabled={busy}
            onClick={() => onCancel?.()}
            className="-mr-2 -mt-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-light-muted hover:bg-surface-2 hover:text-light disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {inputLabel ? (
          <div className="space-y-1.5">
            <label
              htmlFor="confirm-dialog-input"
              className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted"
            >
              {inputLabel}
            </label>
            <input
              id="confirm-dialog-input"
              type="text"
              value={inputValue}
              onChange={(e) => onInputChange?.(e.target.value)}
              placeholder={inputPlaceholder}
              disabled={busy}
              className="field"
            />
          </div>
        ) : null}

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row">
          <button
            type="button"
            disabled={busy}
            onClick={() => onCancel?.()}
            className="btn-secondary flex-1"
          >
            {cancelLabel}
          </button>
          {danger && holdToConfirm ? (
            <HoldToConfirm
              onConfirm={onConfirm}
              disabled={busy}
              className="min-h-[48px] flex-1"
            >
              {busy ? "Working..." : confirmLabel}
            </HoldToConfirm>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={onConfirm}
              className={
                danger
                  ? "inline-flex min-h-[48px] flex-1 items-center justify-center rounded-md border border-danger/35 bg-danger-soft px-4 text-sm font-semibold text-danger hover:bg-danger/20 disabled:cursor-not-allowed disabled:opacity-50"
                  : "btn-primary flex-1"
              }
            >
              {busy ? "Working..." : confirmLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(dialog, document.body);
}
