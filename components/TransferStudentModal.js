"use client";
import { useState } from "react";
import { ArrowRightLeft, AlertTriangle, X } from "lucide-react";
import useDialogKeys from "@/components/ui/useDialogKeys";

export default function TransferStudentModal({
  isOpen,
  onClose,
  student,
  batches,
  onTransferSuccess,
}) {
  const [targetBatchId, setTargetBatchId] = useState("");
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useDialogKeys(isOpen, onClose);

  if (!isOpen || !student) return null;

  const currentBatch = batches.find((b) => b.id === student.batch_id);
  const availableBatches = batches.filter((b) => b.id !== student.batch_id);

  async function handleTransfer(e) {
    e.preventDefault();
    if (!targetBatchId) {
      setError("Please select a destination batch.");
      return;
    }
    if (!confirmed) {
      setError("Please check the transfer confirmation box.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/students/transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          student_id: student.id,
          to_batch_id: targetBatchId,
          reason: reason || "Routine batch transfer",
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error || "Failed to transfer student");
        setLoading(false);
        return;
      }

      onTransferSuccess?.();
      onClose();
    } catch (err) {
      setError(err.message || "An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4 modal-fade"
      role="dialog"
      aria-modal="true"
      aria-label="Transfer Student"
    >
      <div className="panel-strong w-full max-w-md overflow-hidden shadow-sheet-lg">
        <div className="flex items-center justify-between px-5 py-4 border-b border-rule bg-paper">
          <div className="flex items-center gap-2 text-ink">
            <ArrowRightLeft className="w-4 h-4 text-ochre-ink" />
            <h3 className="font-semibold text-sm">Transfer Student Batch</h3>
          </div>
          <button
            onClick={onClose}
            aria-label="Close transfer modal"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-md text-ink-muted hover:text-ink hover:bg-well"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleTransfer} className="p-5 sm:p-6 space-y-4">
          <div className="p-3 bg-ochre-soft border border-ochre/20 rounded-md flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-ochre-ink shrink-0 mt-0.5" />
            <p className="text-xs text-ink leading-relaxed">
              Batch transfers are logged in the institute audit trail. Historical marks and attendance records remain intact.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">Student</label>
            <div className="px-3 py-2 bg-paper border border-rule rounded-md text-sm font-medium text-ink">
              {student.full_name} {student.roll_no ? `(#${student.roll_no})` : ""}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">Current Batch</label>
            <div className="px-3 py-2 bg-well border border-rule rounded-md text-xs text-ink-muted">
              {currentBatch?.name || "Unassigned Batch"}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-1">
              Destination Batch *
            </label>
            <select
              value={targetBatchId}
              onChange={(e) => setTargetBatchId(e.target.value)}
              required
              className="w-full panel px-3 min-h-[44px] text-base sm:text-sm text-ink focus:outline-none focus:border-stamp"
            >
              <option value="">Select target batch...</option>
              {availableBatches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.academic_year || "Current Session"})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-1">Reason for Transfer</label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Requested morning schedule change"
              className="w-full panel px-3 min-h-[44px] text-base sm:text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-stamp"
            />
          </div>

          <label className="flex items-center gap-2.5 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
              className="w-4 h-4 rounded border-rule-strong accent-stamp"
            />
            <span className="text-xs text-ink">I confirm moving this student to the selected batch.</span>
          </label>

          {error && (
            <p className="text-xs text-terracotta-ink bg-terracotta-soft border border-terracotta/20 p-2.5 rounded-md">
              {error}
            </p>
          )}

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[44px] bg-paper hover:bg-well border border-rule text-ink text-xs font-semibold rounded-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !targetBatchId || !confirmed}
              className="flex-1 min-h-[44px] bg-stamp hover:bg-stamp-hover disabled:opacity-50 text-white text-xs font-semibold rounded-md"
            >
              {loading ? "Transferring..." : "Confirm Transfer"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
