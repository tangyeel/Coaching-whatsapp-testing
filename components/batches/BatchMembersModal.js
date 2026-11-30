"use client";
import { Search, X } from "lucide-react";
import useDialogKeys from "@/components/ui/useDialogKeys";
import { INPUT_CLASS, SELECT_CLASS } from "@/lib/uiClasses.mjs";

/**
 * Per-batch roster editor. A student can sit on several batches, so this adds or
 * removes one membership at a time and never touches the others.
 */
export default function BatchMembersModal({
  batch,
  rows = [],
  loading = false,
  search = "",
  onSearchChange,
  onSearchSubmit,
  toAdd = "",
  onToAddChange,
  onAdd,
  onRemove,
  options = [],
  onClose,
}) {
  useDialogKeys(Boolean(batch), onClose);

  if (!batch) return null;

  const addable = options.filter(
    (s) => !s.deleted_at && !rows.some((member) => member.id === s.id)
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="batch-members-title"
      className="fixed inset-0 z-50 bg-ink/50 modal-fade flex items-center justify-center p-4"
    >
      <div className="panel-strong w-full max-w-lg p-6 space-y-4 shadow-sheet-lg">
        <div className="flex items-center justify-between border-b border-rule pb-3">
          <div>
            <h3 id="batch-members-title" className="font-serif text-lg font-medium text-ink">
              {batch.name} roster
            </h3>
            <p className="text-xs text-ink-muted mt-0.5">
              A student can belong to several batches. Adding here does not remove them from another subject.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-ink-muted hover:text-ink hover:bg-well rounded-md shrink-0"
            aria-label="Close batch roster"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={onAdd} className="flex flex-col sm:flex-row gap-2">
          <select
            aria-label="Add an existing student to this batch"
            value={toAdd}
            onChange={(e) => onToAddChange(e.target.value)}
            className={`w-full ${SELECT_CLASS}`}
          >
            <option value="">Add an existing student...</option>
            {addable.map((s) => (
              <option key={s.id} value={s.id}>
                {s.full_name} ({(s.batch_names || []).join(", ") || "no batch"})
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={!toAdd}
            className="min-h-[44px] px-4 btn-solid rounded-lg text-xs font-semibold disabled:opacity-50 shrink-0"
          >
            Add
          </button>
        </form>

        <div className="relative">
          <Search className="w-4 h-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            aria-label="Search this batch roster"
            placeholder="Search this batch..."
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onSearchSubmit();
              }
            }}
            className={`${INPUT_CLASS} pl-9`}
          />
        </div>

        <div className="border border-rule rounded-md divide-y divide-rule max-h-72 overflow-y-auto">
          {loading ? (
            <p className="px-3 py-4 text-xs text-ink-muted">Loading roster...</p>
          ) : rows.length === 0 ? (
            <p className="px-3 py-4 text-xs text-ink-muted">No students on this batch yet.</p>
          ) : (
            rows.map((student) => (
              <div key={student.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                <div className="min-w-0">
                  <span className="font-semibold text-ink block truncate">{student.full_name}</span>
                  <span className="text-ink-muted font-mono tnum">
                    {student.roll_no ? `Roll ${student.roll_no}` : student.guardian_phone}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onRemove(student)}
                  className="min-h-[36px] px-2.5 rounded-md border border-rule bg-paper text-[11px] font-semibold text-terracotta-ink shrink-0"
                >
                  Remove
                </button>
              </div>
            ))
          )}
        </div>
        <p className="text-[11px] text-ink-muted leading-snug">
          Removing a student from this batch keeps their other batches, attendance and fee records intact.
        </p>
      </div>
    </div>
  );
}
