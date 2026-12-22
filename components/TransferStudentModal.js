"use client";
import { useState, useEffect } from "react";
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

  useEffect(() => {
    setTargetBatchId("");
    setReason("");
    setConfirmed(false);
    setError("");
  }, [isOpen, student?.id]);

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
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-deep/80 p-4 modal-fade sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Transfer Student"
    >
      <div className="my-auto max-h-[90vh] w-full max-w-md overflow-y-auto rounded-[10px] border border-light/15 bg-surface-1 shadow-modal">
        <div className="flex items-center justify-between px-5 py-4 border-b border-light/10 bg-deep">
          <div className="flex items-center gap-2 text-light">
            <ArrowRightLeft className="w-4 h-4 text-light-muted" />
            <h3 className="font-semibold text-sm">Transfer Student Batch</h3>
          </div>
          <button
            onClick={onClose}
            aria-label="Close transfer modal"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-md text-light-muted hover:text-light hover:bg-surface-2"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleTransfer} className="p-5 sm:p-6 space-y-4">
          <div className="p-3 bg-surface-2 border border-light-muted/20 rounded-md flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-light-muted shrink-0 mt-0.5" />
            <p className="text-xs text-light leading-relaxed">
              Batch transfers are logged in the institute audit trail. Historical marks and attendance records remain intact.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-light-muted mb-1">Student</label>
            <div className="px-3 py-2 bg-deep border border-light/10 rounded-md text-sm font-medium text-light">
              {student.full_name} {student.roll_no ? `(#${student.roll_no})` : ""}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-light-muted mb-1">Current Batch</label>
            <div className="px-3 py-2 bg-surface-2 border border-light/10 rounded-md text-xs text-light-muted">
              {currentBatch?.name || "Unassigned Batch"}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-light mb-1">
              Destination Batch *
            </label>
            <select
              value={targetBatchId}
              onChange={(e) => setTargetBatchId(e.target.value)}
              required
              className="w-full panel px-3 min-h-[44px] text-base sm:text-sm text-light focus:outline-none focus:border-accent"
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
            <label className="block text-xs font-semibold text-light mb-1">Reason for Transfer</label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Requested morning schedule change"
              className="w-full panel px-3 min-h-[44px] text-base sm:text-sm text-light placeholder:text-light-subtle focus:outline-none focus:border-accent"
            />
          </div>

          <label className="flex items-center gap-2.5 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
              className="w-4 h-4 rounded border-light/20 accent-accent"
            />
            <span className="text-xs text-light">I confirm moving this student to the selected batch.</span>
          </label>

          {error && (
            <p className="text-xs text-danger bg-danger-soft border border-danger/20 p-2.5 rounded-md">
              {error}
            </p>
          )}

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[44px] bg-deep hover:bg-surface-2 border border-light/10 text-light text-xs font-semibold rounded-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !targetBatchId || !confirmed}
              className="flex-1 min-h-[44px] bg-light hover:bg-light/90 disabled:opacity-50 text-deep text-xs font-semibold rounded-md"
            >
              {loading ? "Transferring..." : "Confirm Transfer"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
