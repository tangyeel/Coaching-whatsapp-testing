"use client";
import { toast } from "@/components/Toast";
import ProgressButton from "@/components/ui/ProgressButton";
import LedgerStrip from "@/components/portal/LedgerStrip";
import { Check, Send, Award, Plus, UploadCloud, Download } from "lucide-react";

export default function Assessments({
  selectedAssessmentId, setSelectedAssessmentId, setMarksState, setMarksMessage,
  fetchAssessmentResults, assessments, excelMarksInputRef, handleExcelMarksUpload,
  handleExportMarksExcel, setShowNewAssessment, batches, marksState,
  students, marksMessage, handleSendMarksAlerts, sendingMarks,
  marksProgress, marksCooldown, handleSaveMarks, savingMarks,
}) {
  return (
    <section
      role="tabpanel"
      aria-label="Marks and assessment scoring"
      className="mt-5 space-y-5 fade-in"
    >
      <div className="flex flex-col gap-3 border-b border-light/10 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 flex-1 lg:max-w-md">
          <label
            htmlFor="assessment-select"
            className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted"
          >
            Assessment
          </label>
          <select
            id="assessment-select"
            value={selectedAssessmentId}
            onChange={(e) => {
              setSelectedAssessmentId(e.target.value);
              setMarksState({});
              setMarksMessage("");
              fetchAssessmentResults(e.target.value);
            }}
            className="field font-medium"
          >
            {assessments.length === 0 ? (
              <option value="">No assessments yet</option>
            ) : (
              assessments.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title} ({a.subject} | Max: {a.max_marks})
                </option>
              ))
            )}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => excelMarksInputRef.current?.click()}
            disabled={!selectedAssessmentId}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-light/15 px-3.5 text-xs font-semibold text-light hover:bg-surface-2 disabled:opacity-45"
          >
            <UploadCloud className="h-4 w-4" aria-hidden="true" />
            <span>Import Excel</span>
          </button>
          <input
            ref={excelMarksInputRef}
            type="file"
            accept=".xlsx,.xls"
            onChange={handleExcelMarksUpload}
            className="hidden"
          />

          <button
            type="button"
            onClick={handleExportMarksExcel}
            disabled={!selectedAssessmentId}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-light/15 px-3.5 text-xs font-semibold text-light hover:bg-surface-2 disabled:opacity-45"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export Excel</span>
          </button>

          <button
            type="button"
            onClick={() => setShowNewAssessment(true)}
            disabled={batches.length === 0}
            className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-md bg-light px-4 text-sm font-semibold text-deep hover:bg-light/90 disabled:opacity-45"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New assessment</span>
          </button>
        </div>
      </div>

      {selectedAssessmentId ? (
        (() => {
          const curAssessment = assessments.find((a) => a.id === selectedAssessmentId);
          const enteredScores = Object.values(marksState)
            .filter((v) => v !== "" && v !== undefined)
            .map(Number);
          const avgScore =
            enteredScores.length > 0
              ? (
                  enteredScores.reduce((a, b) => a + b, 0) / enteredScores.length
                ).toFixed(1)
              : 0;
          const maxScore = enteredScores.length > 0 ? Math.max(...enteredScores) : 0;
          const minScore = enteredScores.length > 0 ? Math.min(...enteredScores) : 0;
          const passCount = enteredScores.filter(
            (s) => s >= (curAssessment?.max_marks || 100) * 0.35
          ).length;
          const passRate =
            enteredScores.length > 0
              ? Math.round((passCount / enteredScores.length) * 100)
              : 0;

          return (
            <>
              <LedgerStrip
                items={[
                  {
                    label: "Class average",
                    value: (
                      <>
                        {avgScore}{" "}
                        <span className="text-base font-semibold text-light-muted">
                          / {curAssessment?.max_marks}
                        </span>
                      </>
                    ),
                  },
                  { label: "Highest score", value: maxScore },
                  { label: "Lowest score", value: minScore, tone: "muted" },
                  { label: "Pass rate (35%+)", value: `${passRate}%` },
                ]}
              />

              <div className="border-y border-light/10 md:hidden">
                {students.map((s) => {
                  const maxMarks = curAssessment?.max_marks || 100;
                  return (
                    <div
                      key={s.id}
                      className="flex min-h-[60px] items-center justify-between gap-3 border-b border-light/10 py-2 last:border-b-0"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-light">
                          {s.full_name}
                        </div>
                        <div className="tnum mt-0.5 text-[11px] text-light-muted">
                          Roll {s.roll_no ? `#${s.roll_no}` : "-"} · out of {maxMarks}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <input
                          type="number"
                          inputMode="decimal"
                          min="0"
                          max={maxMarks}
                          aria-label={`Marks for ${s.full_name} out of ${maxMarks}`}
                          value={marksState[s.id] ?? ""}
                          onChange={(e) => {
                            const val = e.target.value;
                            setMarksState((prev) => ({ ...prev, [s.id]: val }));
                          }}
                          placeholder="0"
                          className="field tnum w-20 px-2 text-center font-semibold"
                        />
                        <span className="tnum text-xs text-light-muted">/ {maxMarks}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="hidden border-y border-light/10 md:block">
                <table className="w-full text-left text-sm">
                  <thead className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                    <tr className="border-b border-light/10">
                      <th className="py-2.5 pr-4 font-semibold">Roll</th>
                      <th className="py-2.5 pr-4 font-semibold">Student</th>
                      <th className="py-2.5 pl-4 text-right font-semibold">
                        Marks obtained
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light/10">
                    {students.map((s) => {
                      const maxMarks = curAssessment?.max_marks || 100;
                      return (
                        <tr key={s.id} className="h-[52px] hover:bg-surface-2">
                          <td className="tnum py-1 pr-4 text-xs text-light-muted">
                            {s.roll_no || "-"}
                          </td>
                          <td className="py-1 pr-4 font-semibold text-light">
                            {s.full_name}
                          </td>
                          <td className="py-1 pl-4 text-right">
                            <span className="inline-flex items-center justify-end gap-2">
                              <input
                                type="number"
                                min="0"
                                max={maxMarks}
                                aria-label={`Marks for ${s.full_name} out of ${maxMarks}`}
                                value={marksState[s.id] ?? ""}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setMarksState((prev) => ({
                                    ...prev,
                                    [s.id]: val,
                                  }));
                                }}
                                placeholder="0"
                                className="field tnum w-20 px-2 text-right font-semibold"
                              />
                              <span className="tnum w-12 text-xs text-light-muted">
                                / {maxMarks}
                              </span>
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="sticky bottom-0 z-20 -mx-5 flex flex-col gap-3 border-t border-light/10 bg-deep px-5 py-3 sm:mx-0 sm:flex-row sm:items-center sm:justify-between sm:rounded-[10px] sm:border">
                <span
                  role="status"
                  className={`text-xs font-semibold ${
                    marksMessage.startsWith("Failed") ||
                    marksMessage.startsWith("Error")
                      ? "text-danger"
                      : "text-accent"
                  }`}
                >
                  {marksMessage}
                </span>
                <div className="flex w-full flex-col items-stretch gap-2 sm:w-auto sm:flex-row sm:items-center">
                  <ProgressButton
                    type="button"
                    variant="secondary"
                    icon={Send}
                    onClick={() => handleSendMarksAlerts()}
                    onError={(err) => toast.error(err.message)}
                    loading={sendingMarks}
                    loadingLabel={marksProgress ? `Sending ${marksProgress}` : "Sending"}
                    successLabel="Sent"
                    disabled={sendingMarks || marksCooldown.locked}
                    title={
                      marksCooldown.locked
                        ? `Wait ${marksCooldown.remaining}s before sending again`
                        : "Resend marks updates to scored students (saving scores already notifies newly scored students)"
                    }
                  >
                    <span>
                      {marksCooldown.locked
                        ? `Wait ${marksCooldown.remaining}s`
                        : "Resend WhatsApp marks"}
                    </span>
                  </ProgressButton>
                  <ProgressButton
                    type="button"
                    icon={Check}
                    onClick={handleSaveMarks}
                    onError={(err) => toast.error(err.message)}
                    loading={savingMarks}
                    loadingLabel="Saving"
                    successLabel="Saved"
                    disabled={savingMarks}
                  >
                    <span>Save scores</span>
                  </ProgressButton>
                </div>
              </div>
            </>
          );
        })()
      ) : (
        <div className="border-y border-light/10 py-12 text-center">
          <Award className="mx-auto h-6 w-6 text-light-subtle" aria-hidden="true" />
          <h2 className="mt-3 text-[28px] font-extrabold tracking-[-0.02em] text-light">
            No assessments yet.
          </h2>
          <p className="mt-2 text-sm text-light-muted">
            Use New assessment to add the first test for this batch.
          </p>
        </div>
      )}
    </section>
  );
}
