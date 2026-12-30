"use client";
import ReportPeriod from "@/components/ReportPeriod";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { formatDate, getContrastInk } from "@/lib/utils";
import { Printer, X, GraduationCap } from "lucide-react";
import useDialogKeys from "@/components/ui/useDialogKeys";

export default function ReportCardModal({
  isOpen,
  onClose,
  student,
  institute,
  attendanceStats,
  assessmentResults, period, onPeriod,
}) {
  useDialogKeys(isOpen, onClose);

  useEffect(() => {
    if (!isOpen || typeof document === "undefined") return undefined;
    document.body.dataset.printModal = "true";
    return () => {
      delete document.body.dataset.printModal;
    };
  }, [isOpen]);

  if (!isOpen || !student || typeof document === "undefined") return null;

  const handlePrint = () => {
    window.print();
  };

  const accentColor = institute?.banner_color || "#21CF44";
  const crestInk = getContrastInk(accentColor);
  const netActive = Math.max(0, (attendanceStats?.total || 0) - (attendanceStats?.holidays || 0));
  const attendancePct =
    netActive > 0 ? Math.round(((attendanceStats?.present || 0) / netActive) * 100) : null;

  let totalMax = 0;
  let totalObtained = 0;
  (assessmentResults || []).forEach((r) => {
    totalMax += Number(r.assessment?.max_marks || 0);
    totalObtained += Number(r.marks_obtained || 0);
  });
  const overallPct = totalMax > 0 ? Math.round((totalObtained / totalMax) * 100) : 0;

  const batchLabel =
    Array.isArray(student.batch_names) && student.batch_names.length > 0
      ? student.batch_names.join(", ")
      : student.batches?.name || "General";

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-deep/80 p-4 modal-fade print-wrapper sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-card-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="relative my-auto flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-[10px] border border-light/15 bg-surface-1 shadow-modal print-wrapper">
        {/* Modal Controls */}
        <div className="no-print flex shrink-0 items-center justify-between border-b border-light/10 bg-surface-1 px-5 py-4">
          <div className="flex min-w-0 items-center gap-2">
            <GraduationCap className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
            <h2 id="report-card-modal-title" className="truncate text-sm font-semibold text-light">
              Student Academic Report Card
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="btn-solid inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Print Report Card</span>
              <span className="sm:hidden">Print</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close report card modal"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-light-muted hover:bg-surface-2 hover:text-light"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        {onPeriod && <ReportPeriod value={period} onApply={onPeriod}/>}
        <div className="sheet-scope overflow-y-auto bg-surface-1 p-6 text-light sm:p-8 printable-area">
          <div
            className="mb-6 flex flex-col items-start justify-between gap-4 border-b-2 pb-5 sm:flex-row"
            style={{ borderColor: accentColor }}
          >
            <div className="flex items-center gap-4">
              {institute?.logo_url ? (
                <img
                  src={institute.logo_url}
                  alt={`${institute.name || "Institute"} logo`}
                  className="h-14 w-auto max-w-[100px] rounded border border-light/10 bg-surface-2 object-contain p-1"
                />
              ) : (
                <div
                  className="flex h-14 w-14 shrink-0 items-center justify-center rounded-md text-2xl font-extrabold tracking-[-0.02em]"
                  style={{ backgroundColor: accentColor, color: crestInk }}
                >
                  {institute?.name?.[0]?.toUpperCase() || "I"}
                </div>
              )}
              <div>
                <h3 className="text-2xl font-extrabold tracking-[-0.02em] text-light">
                  {institute?.name || "Educational Institute"}
                </h3>
                <p className="mt-0.5 text-xs text-light-muted">
                  {institute?.address || "Academic Campus"}
                </p>
                {institute?.contact_phone && (
                  <p className="tnum mt-0.5 text-xs text-light-muted">
                    Contact: {institute.contact_phone}
                  </p>
                )}
              </div>
            </div>

            <div className="shrink-0 sm:text-right">
              <span
                className="tnum inline-block rounded border border-l-[3px] bg-surface-2 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-light"
                style={{ borderColor: accentColor }}
              >
                Progress Report Card {period && Array.from(new URLSearchParams(period).values()).join(" – ")}
              </span>
              <div className="tnum mt-1.5 text-xs text-light-muted">
                Issued: {formatDate(new Date())}
              </div>
            </div>
          </div>

          <div className="mb-6 grid grid-cols-1 gap-4 rounded-md border border-light/10 bg-surface-2 p-4 text-xs print-keep sm:grid-cols-3">
            <div>
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-light-subtle">
                Student Name
              </span>
              <span className="mt-0.5 block text-base font-extrabold tracking-[-0.02em] text-light">
                {student.full_name}
              </span>
            </div>
            <div>
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-light-subtle">
                Roll No &amp; Batch
              </span>
              <span className="tnum mt-0.5 block text-sm font-medium text-light">
                {student.roll_no ? `#${student.roll_no} · ` : ""}
                {batchLabel}
              </span>
            </div>
            <div>
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-light-subtle">
                Guardian Correspondence
              </span>
              <span className="tnum mt-0.5 block text-[11px] text-light">
                {student.guardian_name
                  ? `${student.guardian_name} (${student.guardian_phone})`
                  : student.guardian_phone}
              </span>
            </div>
          </div>

          <div className="mb-6 grid grid-cols-1 gap-4 print-keep sm:grid-cols-2">
            <div className="flex items-center justify-between rounded-md border border-light/10 border-l-[3px] border-l-accent bg-surface-2 p-4">
              <div>
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-light">
                  Attendance Record
                </span>
                <span className="tnum mt-0.5 block text-xs text-light-muted">
                  {attendanceStats?.present || 0} present of {netActive} active classes
                </span>
                <span className="tnum mt-0.5 block text-[11px] text-light-subtle">
                  {attendanceStats?.holidays || 0} holidays excluded
                </span>
              </div>
              <div className="tnum text-3xl font-bold text-light">{attendancePct === null ? "—" : attendancePct+"%"}</div>
            </div>

            <div className="flex items-center justify-between rounded-md border border-light/10 border-l-[3px] border-l-light bg-surface-2 p-4">
              <div>
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-light">
                  Aggregate Score
                </span>
                <span className="tnum mt-0.5 block text-xs text-light-muted">
                  {totalObtained} / {totalMax} marks obtained
                </span>
                <span className="tnum mt-0.5 block text-[11px] text-light-subtle">
                  Across {(assessmentResults || []).length} assessments
                </span>
              </div>
              <div className="tnum text-3xl font-bold text-light">{overallPct}%</div>
            </div>
          </div>

          <div className="mb-8">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-light">
              Examination &amp; Test Ledger
            </h3>
            <div className="overflow-x-auto rounded-md border border-light/10">
              <table className="w-full min-w-[520px] text-left text-xs">
                <thead className="border-b border-light/10 bg-surface-2 text-[11px] font-semibold uppercase text-light-muted">
                  <tr>
                    <th className="px-3 py-2.5">Date</th>
                    <th className="px-3 py-2.5">Assessment Title</th>
                    <th className="px-3 py-2.5">Subject</th>
                    <th className="px-3 py-2.5 text-right">Max</th>
                    <th className="px-3 py-2.5 text-right">Obtained</th>
                    <th className="px-3 py-2.5 text-center">Grade</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light/10">
                  {(assessmentResults || []).length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-light-muted">
                        No assessment results recorded for this student yet.
                      </td>
                    </tr>
                  ) : (
                    assessmentResults.map((r) => (
                      <tr key={r.id} className="print-keep">
                        <td className="tnum px-3 py-2.5 text-light-muted">
                          {formatDate(r.assessment?.date)}
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-light">
                          {r.assessment?.title}
                        </td>
                        <td className="px-3 py-2.5 text-light-muted">{r.assessment?.subject}</td>
                        <td className="tnum px-3 py-2.5 text-right text-light-muted">
                          {r.assessment?.max_marks}
                        </td>
                        <td className="tnum px-3 py-2.5 text-right font-bold text-light">
                          {r.marks_obtained}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <span className="tnum rounded-md border border-light/10 bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-light">
                            {r.grade || "-"}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-8 border-t border-light/10 pt-6 text-xs text-light-muted print-keep sm:grid-cols-2">
            <div className="border-l-2 border-accent pl-3">
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-light">
                Faculty Margin Note
              </span>
              <p className="text-sm font-medium leading-relaxed text-light">
                {attendancePct === null ? "No attendance recorded." : attendancePct >= 85 && overallPct >= 75
                  ? "Demonstrates steady attendance and strong conceptual mastery across assessments."
                  : attendancePct < 75
                  ? "Attendance is below target. Consistent class presence is advised to support test scores."
                  : "Steady progress. Continued revision and regular practice assessments will sharpen results."}
              </p>
            </div>
            <div className="flex flex-col items-end justify-end">
              <div className="min-w-[180px] border-t border-light/20 pt-2 text-center font-medium text-light">
                Authorized Signatory / Faculty
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
