"use client";
import { X } from "lucide-react";
import useDialogKeys from "@/components/ui/useDialogKeys";
import { INPUT_CLASS } from "@/lib/uiClasses.mjs";

/**
 * Academic year rollover plan: rename each cloned batch and untick the students
 * who left. The dashboard keeps the plan state; this only renders and reports
 * intent, so a rollover fix stays in one route.
 */
export default function RolloverPlanModal({
  open,
  preview,
  loadingPreview = false,
  plan = [],
  year,
  onYearChange,
  onRename,
  onToggleStudent,
  moveStudents,
  onMoveStudentsChange,
  archivePrevious,
  onArchivePreviousChange,
  deactivateLeavers = false,
  onDeactivateLeaversChange,
  error = "",
  submitting = false,
  onSubmit,
  onClose,
}) {
  useDialogKeys(Boolean(open), onClose);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rollover-modal-title"
      className="fixed inset-0 z-50 bg-ink/50 modal-fade flex items-center justify-center p-4"
    >
      <div className="panel-strong w-full max-w-lg p-6 space-y-4 shadow-sheet-lg">
        <div className="flex items-center justify-between border-b border-rule pb-3">
          <h3 id="rollover-modal-title" className="font-serif text-lg font-medium text-ink">
            Roll over academic year
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-ink-muted hover:text-ink hover:bg-well rounded-md"
            aria-label="Close rollover modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-ink-muted leading-relaxed">
          Creates a copy of each active batch in the new year. Attendance, marks and invoices
          stay attached to the old batches, so history is never lost.
        </p>

        <div className="p-3.5 bg-paper border border-rule rounded-md text-xs text-ink space-y-1">
          {loadingPreview ? (
            <span className="text-ink-muted">Checking what will change...</span>
          ) : preview ? (
            <>
              <p className="font-semibold tnum">
                {preview.batches_to_create} batches will be created,{" "}
                {preview.students_to_move} students moved,{" "}
                {preview.batches_to_archive} archived.
              </p>
              {preview.already_current > 0 && (
                <p className="text-[11px] text-ink-muted tnum">
                  {preview.already_current} active batches are already in this year.
                </p>
              )}
              {preview.allowed === false && (
                <p className="text-[11px] text-terracotta-ink">{preview.error}</p>
              )}
            </>
          ) : (
            <span className="text-ink-muted">
              Enter a year to preview the batches and students affected.
            </span>
          )}
        </div>

        <form onSubmit={onSubmit} className="space-y-3">
          <div>
            <label htmlFor="rollover-year" className="block text-xs font-medium text-ink-muted mb-1">
              New academic year
            </label>
            <input
              id="rollover-year"
              type="text"
              required
              placeholder="2027-2028"
              value={year}
              onChange={(e) => onYearChange(e.target.value)}
              className={`${INPUT_CLASS} font-mono`}
            />
          </div>

          {plan.length > 0 && (
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {plan.map((batch) => (
                <div key={batch.id} className="p-3 bg-paper border border-rule rounded-md space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
                    <span>Was {batch.original_name}</span>
                    <span className="tnum">
                      {batch.students.filter((student) => student.carry).length}/{batch.students.length} continuing
                    </span>
                  </div>
                  <div>
                    <label htmlFor={`rollover-name-${batch.id}`} className="block text-[11px] font-medium text-ink-muted mb-1">
                      Name for the new year
                    </label>
                    <input
                      id={`rollover-name-${batch.id}`}
                      type="text"
                      value={batch.name}
                      onChange={(e) => onRename(batch.id, e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  {moveStudents && batch.students.length > 0 && (
                    <div className="max-h-40 overflow-y-auto divide-y divide-rule border-t border-rule">
                      {batch.students.map((student) => (
                        <label key={student.id} className="flex items-center gap-2 py-2 text-xs text-ink cursor-pointer min-h-[44px]">
                          <input
                            type="checkbox"
                            checked={student.carry}
                            onChange={() => onToggleStudent(batch.id, student.id)}
                            className="rounded border-rule-strong text-stamp-ink focus:ring-stamp"
                          />
                          <span className="flex-1 min-w-0 truncate">{student.full_name}</span>
                          {student.roll_no && (
                            <span className="text-ink-subtle font-mono tnum">{student.roll_no}</span>
                          )}
                        </label>
                      ))}
                    </div>
                  )}
                  {moveStudents && (
                    <p className="text-[11px] text-ink-muted leading-snug">
                      Untick anyone who left. They are removed from this batch only. Their other
                      batches, attendance and fee records stay untouched.
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          <label className="flex items-start gap-2 text-xs text-ink cursor-pointer min-h-[44px]">
            <input
              type="checkbox"
              checked={moveStudents}
              onChange={(e) => onMoveStudentsChange(e.target.checked)}
              className="mt-0.5 rounded border-rule-strong text-stamp-ink focus:ring-stamp"
            />
            <span>
              Move active students into the new batches
              <span className="block text-[11px] text-ink-muted mt-0.5">
                Turn off if you want to reorganise students yourself afterwards.
              </span>
            </span>
          </label>

          {moveStudents && (
            <label className="flex items-start gap-2 text-xs text-ink cursor-pointer min-h-[44px]">
              <input
                type="checkbox"
                checked={deactivateLeavers}
                onChange={(e) => onDeactivateLeaversChange(e.target.checked)}
                className="mt-0.5 rounded border-rule-strong text-stamp-ink focus:ring-stamp"
              />
              <span>
                Also mark the unticked students as left the institute
                <span className="block text-[11px] text-ink-muted mt-0.5">
                  Off by default. Leave this off when a child simply moves to another batch.
                </span>
              </span>
            </label>
          )}

          <label className="flex items-start gap-2 text-xs text-ink cursor-pointer min-h-[44px]">
            <input
              type="checkbox"
              checked={archivePrevious}
              onChange={(e) => onArchivePreviousChange(e.target.checked)}
              className="mt-0.5 rounded border-rule-strong text-stamp-ink focus:ring-stamp"
            />
            <span>
              Archive the previous year&apos;s batches
              <span className="block text-[11px] text-ink-muted mt-0.5">
                Hidden from the roster; all records stay available.
              </span>
            </span>
          </label>

          {error && (
            <p className="p-3 bg-terracotta-soft border border-terracotta/25 rounded-md text-xs text-terracotta-ink">
              {error}
            </p>
          )}

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[44px] bg-paper hover:bg-well text-ink border border-rule-strong rounded-lg text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !String(year || "").trim()}
              className="flex-1 min-h-[44px] btn-solid rounded-lg text-xs font-semibold disabled:opacity-50"
            >
              {submitting ? "Rolling over..." : "Roll over batches"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
