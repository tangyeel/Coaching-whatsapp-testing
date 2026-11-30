"use client";
import { useState } from "react";
import { Layers, UserPlus, ArrowRight, Sparkles } from "lucide-react";
import { currentAcademicYear } from "@/lib/academicYear.mjs";

/**
 * Shown once a self-signup institute has no batches. Enrollment needs a batch,
 * so this card creates the first one inline and then points at the roster.
 */
export default function FirstRunSetup({ onBatchCreated, onNavigate }) {
  const [name, setName] = useState("");
  const [year, setYear] = useState(() => currentAcademicYear());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleCreate(e) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/batches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), academic_year: year }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error || "Could not create the batch.");
        return;
      }
      setName("");
      onBatchCreated?.(json.data);
      onNavigate?.("students");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="panel p-5 sm:p-6 space-y-4 border-l-[3px] border-l-stamp">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-md bg-stamp-soft text-stamp-ink flex items-center justify-center shrink-0">
          <Sparkles className="w-5 h-5" />
        </div>
        <div>
          <h2 className="font-serif text-lg font-medium text-ink">Start with your first batch</h2>
          <p className="text-xs text-ink-muted mt-0.5">
            Students belong to a batch, so create one first. It takes a few seconds, then you can
            enroll students or import your roster.
          </p>
        </div>
      </div>

      <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-[1fr_11rem_auto] gap-2 items-end">
        <div>
          <label htmlFor="first-run-batch" className="block text-xs font-semibold text-ink mb-1">
            Batch name
          </label>
          <input
            id="first-run-batch"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Class 10 Morning"
            className="w-full bg-paper border border-rule-strong rounded-md px-3 min-h-[44px] text-base sm:text-sm text-ink focus:outline-none focus:border-stamp"
          />
        </div>
        <div>
          <label htmlFor="first-run-year" className="block text-xs font-semibold text-ink mb-1">
            Academic year
          </label>
          <input
            id="first-run-year"
            type="text"
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className="w-full bg-paper border border-rule-strong rounded-md px-3 min-h-[44px] text-base sm:text-sm font-mono text-ink focus:outline-none focus:border-stamp"
          />
        </div>
        <button
          type="submit"
          disabled={saving || !name.trim()}
          className="min-h-[44px] px-4 btn-solid rounded-md text-xs font-semibold disabled:opacity-50"
        >
          {saving ? "Creating..." : "Create batch"}
        </button>
      </form>

      {error && <p className="text-xs text-terracotta-ink">{error}</p>}

      <div className="flex flex-wrap gap-2 pt-1 border-t border-rule">
        <button
          type="button"
          onClick={() => onNavigate?.("students")}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-3 text-xs font-semibold text-ink bg-paper border border-rule-strong rounded-md"
        >
          <UserPlus className="w-3.5 h-3.5 text-stamp-ink" />
          Enroll or import students
        </button>
        <button
          type="button"
          onClick={() => onNavigate?.("batches")}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-3 text-xs font-semibold text-stamp-ink"
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Plan more batches</span>
          <ArrowRight className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
}
