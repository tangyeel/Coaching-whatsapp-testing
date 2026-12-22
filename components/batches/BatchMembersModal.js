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
      className="fixed inset-0 z-50 bg-deep/80 modal-fade flex items-center justify-center p-4"
    >
      <div className="w-full rounded-[10px] border border-light/15 bg-surface-1 max-w-lg p-6 space-y-4 shadow-modal">
        <div className="flex items-center justify-between border-b border-light/10 pb-3">
          <div>
            <h3 id="batch-members-title" className="text-[22px] font-extrabold tracking-[-0.02em] text-light">
              {batch.name} roster
            </h3>
            <p className="text-xs text-light-muted mt-0.5">
              A student can belong to several batches. Adding here does not remove them from another subject.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-light-muted hover:text-light hover:bg-surface-2 rounded-md shrink-0"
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

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSearchSubmit();
          }}
          className="flex items-center gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-light-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              aria-label="Search this batch roster"
              placeholder="Search this batch..."
              value={search}
              onChange={(e) => {
                const next = e.target.value;
                onSearchChange(next);
                if (next === "") onSearchSubmit("");
              }}
              className={`${INPUT_CLASS} pl-9`}
            />
          </div>
          <button
            type="submit"
            className="min-h-[48px] px-4 rounded-md border border-light/15 bg-surface-2 text-xs font-semibold text-light hover:bg-surface-3 shrink-0"
          >
            Search
          </button>
        </form>

        <div className="border border-light/10 rounded-md divide-y divide-light/10 max-h-72 overflow-y-auto">
          {loading ? (
            <p className="px-3 py-4 text-xs text-light-muted">Loading roster...</p>
          ) : rows.length === 0 ? (
            <p className="px-3 py-4 text-xs text-light-muted">No students on this batch yet.</p>
          ) : (
            rows.map((student) => (
              <div key={student.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                <div className="min-w-0">
                  <span className="font-semibold text-light block truncate">{student.full_name}</span>
                  <span className="text-light-muted tnum tnum">
                    {student.roll_no ? `Roll ${student.roll_no}` : student.guardian_phone}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onRemove(student)}
                  className="min-h-[44px] px-3 rounded-md border border-light/10 bg-deep text-[11px] font-semibold text-danger shrink-0"
                >
                  Remove
                </button>
              </div>
            ))
          )}
        </div>
        <p className="text-[11px] text-light-muted leading-snug">
          Removing a student from this batch keeps their other batches, attendance and fee records intact.
        </p>
      </div>
    </div>
  );
}
