"use client";
import { useEffect } from "react";
import { formatDate, getContrastInk } from "@/lib/utils";
import { Printer, X, GraduationCap } from "lucide-react";

export default function ReportCardModal({
  isOpen,
  onClose,
  student,
  institute,
  attendanceStats,
  assessmentResults,
}) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen || !student) return null;

  const handlePrint = () => {
    window.print();
  };

  const accentColor = institute?.banner_color || "#4F46E5";
  const crestInk = getContrastInk(accentColor);
  const netActive = Math.max(0, (attendanceStats?.total || 0) - (attendanceStats?.holidays || 0));
  const attendancePct =
    netActive > 0 ? Math.round(((attendanceStats?.present || 0) / netActive) * 100) : 100;

  let totalMax = 0;
  let totalObtained = 0;
  (assessmentResults || []).forEach((r) => {
    totalMax += Number(r.assessment?.max_marks || 0);
    totalObtained += Number(r.marks_obtained || 0);
  });
  const overallPct = totalMax > 0 ? Math.round((totalObtained / totalMax) * 100) : 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4 overflow-y-auto modal-fade print-wrapper"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-card-modal-title"
    >
      <div className="bg-sheet border border-rule-strong rounded-lg w-full max-w-3xl overflow-hidden shadow-2xl relative print-wrapper">
        {/* Modal Controls */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-rule bg-paper no-print">
          <div className="flex items-center gap-2">
            <GraduationCap className="w-4 h-4 text-stamp" />
            <h2 id="report-card-modal-title" className="text-sm font-semibold text-ink">
              Student Academic Report Card
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[44px] sm:min-h-[38px] rounded-md bg-stamp hover:bg-stamp-hover text-white text-xs font-semibold"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Report Card</span>
            </button>
            <button
              onClick={onClose}
              aria-label="Close report card modal"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-md text-ink-muted hover:text-ink hover:bg-well"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div className="p-6 sm:p-8 bg-sheet text-ink printable-area">
          <div
            className="flex flex-col sm:flex-row justify-between items-start gap-4 border-b-2 pb-5 mb-6"
            style={{ borderColor: accentColor }}
          >
            <div className="flex items-center gap-4">
              {institute?.logo_url ? (
                <img
                  src={institute.logo_url}
                  alt={institute.name || "Institute"}
                  className="h-14 w-auto max-w-[100px] object-contain rounded border border-rule p-1 bg-paper"
                />
              ) : (
                <div
                  className="h-14 w-14 rounded-md flex items-center justify-center font-serif font-medium text-2xl shrink-0"
                  style={{ backgroundColor: accentColor, color: crestInk }}
                >
                  {institute?.name?.[0]?.toUpperCase() || "I"}
                </div>
              )}
              <div>
                <h3 className="font-serif text-2xl font-medium text-ink tracking-tight">
                  {institute?.name || "Educational Institute"}
                </h3>
                <p className="text-xs text-ink-muted mt-0.5">
                  {institute?.address || "Academic Campus"}
                </p>
                {institute?.contact_phone && (
                  <p className="text-xs text-ink-muted tnum mt-0.5">
                    Contact: {institute.contact_phone}
                  </p>
                )}
              </div>
            </div>

            <div className="sm:text-right shrink-0">
              <span
                className="inline-block px-2.5 py-1 border font-mono text-[11px] font-semibold uppercase tracking-wider rounded"
                style={{ borderColor: accentColor, color: accentColor }}
              >
                Progress Report Card
              </span>
              <div className="text-xs text-ink-muted tnum mt-1.5">
                Issued: {formatDate(new Date())}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-paper p-4 rounded-md border border-rule mb-6 text-xs print-keep">
            <div>
              <span className="text-ink-subtle block font-semibold uppercase tracking-wider text-[10px]">
                Student Name
              </span>
              <span className="font-serif text-base font-medium text-ink block mt-0.5">
                {student.full_name}
              </span>
            </div>
            <div>
              <span className="text-ink-subtle block font-semibold uppercase tracking-wider text-[10px]">
                Roll No &amp; Batch
              </span>
              <span className="text-sm font-medium text-ink tnum block mt-0.5">
                {student.roll_no ? `#${student.roll_no} · ` : ""}
                {student.batches?.name || "General"}
              </span>
            </div>
            <div>
              <span className="text-ink-subtle block font-semibold uppercase tracking-wider text-[10px]">
                Guardian Correspondence
              </span>
              <span className="text-ink tnum block mt-0.5 font-mono text-[11px]">
                {student.guardian_name
                  ? `${student.guardian_name} (${student.guardian_phone})`
                  : student.guardian_phone}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6 print-keep">
            <div className="p-4 bg-paper border border-rule border-l-[3px] border-l-stamp rounded-md flex items-center justify-between">
              <div>
                <span className="text-[11px] font-semibold text-ink uppercase tracking-wider block">
                  Attendance Record
                </span>
                <span className="text-xs text-ink-muted mt-0.5 block tnum">
                  {attendanceStats?.present || 0} present of {netActive} active classes
                </span>
                <span className="text-[11px] text-ink-subtle block mt-0.5 tnum">
                  {attendanceStats?.holidays || 0} holidays excluded
                </span>
              </div>
              <div className="text-3xl font-bold text-stamp tnum">{attendancePct}%</div>
            </div>

            <div className="p-4 bg-paper border border-rule border-l-[3px] border-l-ink rounded-md flex items-center justify-between">
              <div>
                <span className="text-[11px] font-semibold text-ink uppercase tracking-wider block">
                  Aggregate Score
                </span>
                <span className="text-xs text-ink-muted mt-0.5 block tnum">
                  {totalObtained} / {totalMax} marks obtained
                </span>
                <span className="text-[11px] text-ink-subtle block mt-0.5 tnum">
                  Across {(assessmentResults || []).length} assessments
                </span>
              </div>
              <div className="text-3xl font-bold text-ink tnum">{overallPct}%</div>
            </div>
          </div>

          <div className="mb-8">
            <h3 className="text-xs font-semibold text-ink uppercase tracking-wider mb-2">
              Examination &amp; Test Ledger
            </h3>
            <table className="w-full text-xs text-left border border-rule rounded-md overflow-hidden">
              <thead className="bg-well text-ink-muted uppercase text-[10px] font-semibold border-b border-rule">
                <tr>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Assessment Title</th>
                  <th className="py-2.5 px-3">Subject</th>
                  <th className="py-2.5 px-3 text-right">Max</th>
                  <th className="py-2.5 px-3 text-right">Obtained</th>
                  <th className="py-2.5 px-3 text-center">Grade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {(assessmentResults || []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-ink-muted">
                      No assessment results recorded for this student yet.
                    </td>
                  </tr>
                ) : (
                  assessmentResults.map((r) => (
                    <tr key={r.id} className="print-keep">
                      <td className="py-2.5 px-3 text-ink-muted tnum">
                        {formatDate(r.assessment?.date)}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-ink">
                        {r.assessment?.title}
                      </td>
                      <td className="py-2.5 px-3 text-ink-muted">{r.assessment?.subject}</td>
                      <td className="py-2.5 px-3 text-right tnum text-ink-muted">
                        {r.assessment?.max_marks}
                      </td>
                      <td className="py-2.5 px-3 text-right tnum font-bold text-ink">
                        {r.marks_obtained}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="px-2 py-0.5 rounded font-mono font-semibold text-[11px] bg-paper border border-rule text-ink">
                          {r.grade || "-"}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="border-t border-rule pt-6 grid grid-cols-1 sm:grid-cols-2 gap-8 text-xs text-ink-muted print-keep">
            <div className="border-l-2 border-stamp pl-3">
              <span className="font-semibold text-ink uppercase tracking-wider text-[10px] block mb-1">
                Faculty Margin Note
              </span>
              <p className="font-serif italic text-sm text-ink leading-relaxed">
                {attendancePct >= 85 && overallPct >= 75
                  ? "Demonstrates steady attendance and strong conceptual mastery across assessments."
                  : attendancePct < 75
                  ? "Attendance is below target. Consistent class presence is advised to support test scores."
                  : "Steady progress. Continued revision and regular practice assessments will sharpen results."}
              </p>
            </div>
            <div className="flex flex-col justify-end items-end">
              <div className="border-t border-rule-strong pt-2 min-w-[180px] text-center font-medium text-ink">
                Authorized Signatory / Faculty
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
