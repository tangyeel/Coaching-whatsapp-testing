"use client";
import { useState } from "react";
import { Layers, UserPlus, ArrowRight } from "lucide-react";
import { currentAcademicYear } from "@/lib/academicYear.mjs";

/**
 * Shown once a self-signup institute has no batches. Enrollment needs a batch,
 * so this block creates the first one inline and then points at the roster.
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
    <section className="border-y border-light/10 py-6">
      <h2 className="text-[28px] font-extrabold leading-tight tracking-[-0.02em] text-light sm:text-[36px]">
        Start with your first batch.
      </h2>
      <p className="mt-2 max-w-2xl text-sm text-light-muted">
        Students belong to a batch, so create one first. It takes a few seconds, then you can
        enroll students or import your roster.
      </p>

      <form
        onSubmit={handleCreate}
        className="mt-5 grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_11rem_auto]"
      >
        <div>
          <label
            htmlFor="first-run-batch"
            className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted"
          >
            Batch name
          </label>
          <input
            id="first-run-batch"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Class 10 Morning"
            className="field"
          />
        </div>
        <div>
          <label
            htmlFor="first-run-year"
            className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted"
          >
            Academic year
          </label>
          <input
            id="first-run-year"
            type="text"
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className="field tnum"
          />
        </div>
        <button
          type="submit"
          disabled={saving || !name.trim()}
          className="btn-primary"
        >
          {saving ? "Creating..." : "Create batch"}
        </button>
      </form>

      {error && (
        <p className="mt-2 text-sm text-danger" role="alert">
          {error}
        </p>
      )}

      <div className="mt-5 flex flex-wrap gap-2 border-t border-light/10 pt-4">
        <button
          type="button"
          onClick={() => onNavigate?.("students")}
          className="btn-secondary"
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          <span>Enroll or import students</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate?.("batches")}
          className="inline-flex min-h-[48px] items-center gap-1.5 px-2 text-sm font-semibold text-light-muted hover:text-light"
        >
          <Layers className="h-4 w-4" aria-hidden="true" />
          <span>Plan more batches</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
