"use client";
import { useState } from "react";
import { MessageSquare, Send, X, AlertCircle, CheckCircle2, Users } from "lucide-react";
import useDialogKeys from "@/components/ui/useDialogKeys";
import useSendCooldown from "@/components/ui/useSendCooldown";
import { SAFE_SEND_CHUNK_SIZE, splitIntoChunks } from "@/lib/chunkedSend.mjs";

export default function BroadcastModal({
  isOpen,
  onClose,
  batches,
  students,
  quotaRemaining,
  onBroadcastSent,
}) {
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  // Announcements are the largest paid send on the site, so the button refuses
  // a second tap for five seconds after the first one finishes.
  const cooldown = useSendCooldown(5);
  const [progress, setProgress] = useState(null);
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");

  useDialogKeys(isOpen, onClose);

  if (!isOpen) return null;

  const eligibleStudents = (students || []).filter((s) => {
    if (s.deleted_at || !s.is_active) return false;
    const phone = s.guardian_phone || s.student_phone;
    if (!phone || phone.replace(/\D/g, "").length < 10) return false;
    // A child who attends two subjects belongs to both batch audiences.
    if (selectedBatchId && !(s.batch_ids || [s.batch_id]).includes(selectedBatchId)) return false;
    return true;
  });

  const targetCount = eligibleStudents.length;
  const isQuotaExhausted =
    quotaRemaining !== null && quotaRemaining !== undefined && quotaRemaining <= 0;
  const isOverQuota =
    quotaRemaining !== null &&
    quotaRemaining !== undefined &&
    (quotaRemaining <= 0 || targetCount > quotaRemaining);

  async function handleSend(e) {
    e.preventDefault();
    if (!message.trim()) {
      setErrorMsg("Please enter an announcement message.");
      return;
    }

    if (targetCount === 0) {
      setErrorMsg("No active students with valid phone numbers in this batch.");
      return;
    }

    if (isQuotaExhausted) {
      setErrorMsg(
        "Monthly WhatsApp quota is exhausted (0 remaining). Upgrade your plan to send announcements."
      );
      return;
    }

    if (isOverQuota) {
      setErrorMsg(
        `Quota exceeded. You need ${targetCount} messages, but only have ${quotaRemaining} remaining.`
      );
      return;
    }

    setSending(true);
    setErrorMsg("");
    setResult(null);
    setProgress({ processed: 0, total: targetCount });

    let totalSent = 0;
    let totalFailed = 0;

    try {
      const recipientPayloads = eligibleStudents.map((s) => ({
        student_id: s.id,
        full_name: s.full_name,
        phone: s.guardian_phone || s.student_phone,
      }));

      const chunks = splitIntoChunks(recipientPayloads, SAFE_SEND_CHUNK_SIZE);
      let broadcastId = null;

      // Dispatch sequentially in chunks of 40 so every Vercel Hobby request finishes in ~2-4s
      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        const isFinalChunk = i === chunks.length - 1;

        const res = await fetch("/api/messages/broadcast", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            batch_id: selectedBatchId || null,
            subject: subject.trim(),
            message: message.trim(),
            recipients: chunk,
            total_recipients: recipientPayloads.length,
            is_final_chunk: isFinalChunk,
            ...(broadcastId ? { broadcast_id: broadcastId } : {}),
          }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          throw new Error(data?.error || "Failed to dispatch broadcast");
        }

        if (data.broadcast_id) broadcastId = data.broadcast_id;
        totalSent += data.sentCount || 0;
        totalFailed += data.failedCount || 0;
        setProgress({
          processed: Math.min(targetCount, (i + 1) * SAFE_SEND_CHUNK_SIZE),
          total: targetCount,
        });
      }

      setResult({ sentCount: totalSent, failedCount: totalFailed });
      if (onBroadcastSent) onBroadcastSent(totalSent);
    } catch (err) {
      if (totalSent > 0 && onBroadcastSent) onBroadcastSent(totalSent);
      setErrorMsg(
        totalSent > 0
          ? `${err.message} (${totalSent} sent before error)`
          : (err.message || "Failed to dispatch broadcast.")
      );
    } finally {
      setSending(false);
      setProgress(null);
      cooldown.start();
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4 modal-fade"
      role="dialog"
      aria-modal="true"
      aria-label="Broadcast WhatsApp Announcement"
    >
      <div className="panel-strong w-full max-w-lg overflow-hidden shadow-sheet-lg">
        <div className="flex items-center justify-between px-5 py-4 border-b border-rule bg-paper">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-md bg-stamp-soft text-stamp-ink flex items-center justify-center border border-stamp/20">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-ink">
                Broadcast WhatsApp Announcement
              </h3>
              <p className="text-xs text-ink-muted">
                Dispatch circular to parent WhatsApp numbers in selected batch
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close broadcast modal"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-md text-ink-muted hover:text-ink hover:bg-well"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6">
          {result ? (
            <div className="text-center py-6 space-y-4">
              <div className="w-12 h-12 bg-stamp-soft text-stamp-ink rounded-full flex items-center justify-center mx-auto border border-stamp/20">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h4 className="font-serif text-xl font-medium text-ink">
                Announcement Dispatched
              </h4>
              <p className="text-xs text-ink-muted max-w-xs mx-auto leading-relaxed tnum">
                Delivered to <strong className="text-ink">{result.sentCount}</strong> parent
                WhatsApp numbers
                {result.failedCount > 0 && (
                  <span className="text-ochre-ink font-medium">
                    {" "}
                    ({result.failedCount} failed)
                  </span>
                )}
                .
              </p>
              <button
                onClick={onClose}
                className="px-6 min-h-[44px] bg-well hover:bg-rule text-ink text-xs font-semibold rounded-md border border-rule"
              >
                Return to Messages
              </button>
            </div>
          ) : (
            <form onSubmit={handleSend} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">
                  Target Batch
                </label>
                <select
                  value={selectedBatchId}
                  onChange={(e) => setSelectedBatchId(e.target.value)}
                  className="w-full panel px-3 min-h-[44px] text-base sm:text-sm text-ink focus:outline-none focus:border-stamp"
                >
                  <option value="">All Batches (Entire Institute)</option>
                  {(batches || []).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.academic_year || "Current Session"})
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-3 bg-paper rounded-md border border-rule flex items-center justify-between text-xs tnum">
                <div className="flex items-center gap-2 text-ink">
                  <Users className="w-4 h-4 text-stamp-ink" />
                  <span>
                    Recipients: <strong>{targetCount}</strong> students
                  </span>
                </div>
                <div className="text-ink-muted">
                  Remaining Quota:{" "}
                  <span
                    className={
                      isOverQuota ? "text-terracotta-ink font-bold" : "text-stamp-ink font-bold"
                    }
                  >
                    {quotaRemaining ?? "Unlimited"}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink mb-1">
                  Subject Heading
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. Saturday Mock Test Schedule"
                  className="w-full panel px-3 min-h-[44px] text-base sm:text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-stamp"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-ink">
                    Message Body *
                  </label>
                  <span className="text-[11px] font-mono text-ink-subtle tnum">
                    {message.length}/1000
                  </span>
                </div>
                <textarea
                  rows={4}
                  required
                  maxLength={1000}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Write your notice to parents clearly..."
                  className="w-full panel p-3 text-base sm:text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-stamp resize-none"
                />
              </div>

              {errorMsg && (
                <div className="flex items-center gap-2 p-3 bg-terracotta-soft border border-terracotta/25 rounded-md text-terracotta-ink text-xs">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={sending}
                  className="px-4 min-h-[44px] text-xs font-semibold text-ink-muted hover:text-ink rounded-md border border-rule bg-paper"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={sending || cooldown.locked || targetCount === 0 || isOverQuota}
                  className="px-5 min-h-[44px] bg-stamp hover:bg-stamp-hover disabled:opacity-50 text-white font-semibold text-xs rounded-md flex items-center gap-2 tnum"
                  title={
                    cooldown.locked
                      ? `Wait ${cooldown.remaining}s before sending again`
                      : `Send this announcement to ${targetCount} guardians`
                  }
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {sending
                      ? `Dispatching (${progress?.processed || 0}/${targetCount})...`
                      : cooldown.locked
                      ? `Wait ${cooldown.remaining}s`
                      : `Send Announcement (${targetCount})`}
                  </span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
