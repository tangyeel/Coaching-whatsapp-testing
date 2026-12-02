"use client";
import { X } from "lucide-react";
import useDialogKeys from "@/components/ui/useDialogKeys";

/**
 * Batch membership for one student. Ticking adds them to a batch, unticking
 * removes them from that batch only: their other batches, attendance and fee
 * records are untouched. This is the student side of the same join table the
 * batch roster modal edits.
 */
export default function StudentBatchesModal({
  student,
  batches = [],
  selected = [],
  saving = false,
  error = "",
  onToggle,
  onSave,
  onClose,
}) {
  useDialogKeys(Boolean(student), onClose);

  if (!student) return null;

  const live = batches.filter((batch) => !batch.deleted_at && batch.is_active !== false);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="student-batches-title"
      className="fixed inset-0 z-50 bg-ink/50 modal-fade flex items-center justify-center p-4"
    >
      <div className="panel-strong w-full max-w-md p-6 space-y-4 shadow-sheet-lg">
        <div className="flex items-center justify-between border-b border-rule pb-3">
          <div>
            <h3 id="student-batches-title" className="font-serif text-lg font-medium text-ink">
              Batches for {student.full_name}
            </h3>
            <p className="text-xs text-ink-muted mt-0.5">
              Tick every batch this student attends. A subject batch is separate from fees.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-ink-muted hover:text-ink hover:bg-well rounded-md shrink-0"
            aria-label="Close batch editor"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={onSave} className="space-y-3">
          <div className="border border-rule rounded-md divide-y divide-rule max-h-72 overflow-y-auto">
            {live.length === 0 ? (
              <p className="px-3 py-4 text-xs text-ink-muted">
                No live batches yet. Create one from the Batches tab first.
              </p>
            ) : (
              live.map((batch) => (
                <label
                  key={batch.id}
                  className="flex items-center gap-2 px-3 py-2 text-xs text-ink cursor-pointer min-h-[44px]"
                >
                  <input
                    type="checkbox"
                    checked={selected.includes(batch.id)}
                    onChange={() => onToggle(batch.id)}
                    className="rounded border-rule-strong text-stamp-ink focus:ring-stamp"
                  />
                  <span className="flex-1 min-w-0 truncate">{batch.name}</span>
                  {batch.academic_year && (
                    <span className="text-[11px] text-ink-subtle font-mono tnum shrink-0">
                      {batch.academic_year}
                    </span>
                  )}
                </label>
              ))
            )}
          </div>

          {selected.length === 0 && (
            <p className="text-[11px] text-ochre-ink leading-snug">
              With no batch ticked the student stays enrolled but leaves every batch roster. Tick at
              least one unless they are on a break.
            </p>
          )}

          {error && (
            <p className="p-3 bg-terracotta-soft border border-terracotta/25 rounded-md text-xs text-terracotta-ink">
              {error}
            </p>
          )}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[44px] bg-paper hover:bg-well text-ink border border-rule-strong rounded-lg text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 min-h-[44px] btn-solid rounded-lg text-xs font-semibold disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save batches"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
