"use client";
import { useState } from "react";
import { Layers, UserPlus, ArrowRight, FileSpreadsheet, QrCode } from "lucide-react";
import { currentAcademicYear } from "@/lib/academicYear.mjs";

/**
 * Shown on Day 1 while an institute has no batches or zero students.
 * Leads with the fastest path (Excel upload auto-creates batches) and keeps
 * inline single-batch creation right below.
 */
export default function FirstRunSetup({
  hasBatches = false,
  onBatchCreated,
  onNavigate,
  onOpenExcelImport,
  onOpenPosters,
}) {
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
    <section className="space-y-6 rounded-[12px] border border-light/10 bg-surface-1 p-5 sm:p-6">
      {/* Fastest Day-1 Path: Upload Excel */}
      <div className="flex flex-col justify-between gap-4 rounded-[10px] border border-accent/30 bg-accent-soft p-4 sm:flex-row sm:items-center sm:p-5">
        <div className="flex items-start gap-3.5 min-w-0">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-accent text-deep">
            <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-accent">
              Fastest Setup (Under 3 min)
            </p>
            <h2 className="mt-1 text-lg font-extrabold tracking-[-0.02em] text-light sm:text-xl">
              Upload Student Excel (Auto-Creates Batches)
            </h2>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-light-muted sm:text-sm">
              Already have a student list? Download our sample Excel template inside the importer,
              upload your sheet, and batches are created automatically from the Batch column.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => (onOpenExcelImport ? onOpenExcelImport() : onNavigate?.("students"))}
          className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-md bg-accent px-5 text-sm font-bold text-deep hover:opacity-95"
        >
          <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
          <span>Upload Student Excel</span>
        </button>
      </div>

      {/* Manual Single-Batch Creation (when no batches exist yet) */}
      {!hasBatches && (
        <div className="border-t border-light/10 pt-5">
          <h3 className="text-base font-extrabold tracking-[-0.01em] text-light sm:text-lg">
            Or create your first batch manually
          </h3>
          <p className="mt-1 max-w-2xl text-xs text-light-muted sm:text-sm">
            Create one batch now, then enroll students one by one or share your admission QR at
            the front desk.
          </p>

          <form
            onSubmit={handleCreate}
            className="mt-4 grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_11rem_auto]"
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
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-t border-light/10 pt-4">
        <button
          type="button"
          onClick={() => onNavigate?.("students")}
          className="btn-secondary"
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          <span>Enroll student manually</span>
        </button>
        {onOpenPosters && (
          <button
            type="button"
            onClick={onOpenPosters}
            className="btn-secondary"
          >
            <QrCode className="h-4 w-4 text-accent" aria-hidden="true" />
            <span>Reception QR &amp; Parent Guide</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => onNavigate?.("batches")}
          className="inline-flex min-h-[48px] items-center gap-1.5 px-2 text-sm font-semibold text-light-muted hover:text-light"
        >
          <Layers className="h-4 w-4" aria-hidden="true" />
          <span>Manage batches</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
