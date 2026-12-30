"use client";
import UsageBanners from "@/components/UsageBanners";
import PageHeader from "@/components/ui/PageHeader";
import { formatDate } from "@/lib/utils";
import { SELECT_CLASS } from "@/lib/uiClasses.mjs";
import { Layers, Plus, Search, ArrowRightLeft, FileText, UploadCloud, Archive, RotateCcw, ArrowUpDown, ArrowUp, ArrowDown, ChevronLeft, ChevronRight, Download } from "lucide-react";

export default function StudentDirectory({
  setShowExcelImportModal, showArchivedStudents, filterBatchId, openNewStudentModal,
  studentSearchInputRef, searchStudentInput, setSearchStudentInput, shortcutHint,
  setFilterBatchId, batches, setShowArchivedStudents, students,
  rosterTotal, unassignedTotal, studentQuickFilter, setStudentQuickFilter,
  trialState, isQuotaReached, usagePercentage, effectiveLimit,
  messagesUsedThisMonth, setShowPlanUpgradeModal, recentImports, handleRevertImport,
  revertingImportId, setSelectedStudentForProfile, setProfileModalOpen, openStudentBatches,
  setSelectedStudentForTransfer, setTransferModalOpen, setArchiveModalStudent, handleRestoreStudent,
  toggleStudentSort, studentSortField, studentSortDir, studentFilterTotal,
  studentPage, STUDENTS_PER_PAGE, setStudentPage, totalStudentPages,
}) {
  return (
    <div className="space-y-6 fade-in">
      <PageHeader
        eyebrow="Students"
        title="Students"
        sentence="Search, enroll, import via Excel, transfer batches, and archive records."
        actions={
          <>
            <button
              type="button"
              onClick={() => setShowExcelImportModal(true)}
              className="btn-secondary"
            >
              <UploadCloud className="h-4 w-4" aria-hidden="true" />
              <span>Import Excel</span>
            </button>
            <a
              href={`/api/students/export?include_archived=${showArchivedStudents}${filterBatchId ? `&batch_id=${filterBatchId}` : ""}`}
              download
              className="btn-secondary"
              title="Export the current roster as CSV"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Export CSV</span>
            </a>
            <button
              type="button"
              onClick={openNewStudentModal}
              className="btn-primary"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Enroll student</span>
            </button>
          </>
        }
      />

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 bg-surface-1 p-3.5 rounded-lg border border-light/10">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-light-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={studentSearchInputRef}
              type="text"
              aria-label="Search students by name, roll number, or guardian phone"
              placeholder="Search student by name, roll, or phone..."
              value={searchStudentInput}
              onChange={e => setSearchStudentInput(e.target.value)}
              className="field !pl-10 !pr-16"

            />
            <kbd className="hidden sm:inline-block absolute right-3 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[11px] tnum bg-surface-2 border border-light/10 rounded text-light-subtle pointer-events-none">
              {shortcutHint}
            </kbd>
          </div>

          <div className="shrink-0 sm:w-60">
            <select
              aria-label="Filter students by batch"
              value={filterBatchId}
              onChange={e => setFilterBatchId(e.target.value)}
              className={SELECT_CLASS}
            >
              <option value="">All batches</option>
              {batches.map(b => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-light-muted cursor-pointer shrink-0 min-h-[44px] px-1">
          <input
            type="checkbox"
            checked={showArchivedStudents}
            onChange={e => {
              setShowArchivedStudents(e.target.checked);
            }}
            className="h-4 w-4 rounded border-light/20 accent-accent"
          />
          <span>Show Archived Students</span>
        </label>
      </div>

      {/* One-tap Roster Clarity Filter Pills */}
      {(() => {
        const multiCountOnPage = students.filter(
          (s) => (Array.isArray(s.batch_names) ? s.batch_names.length : 0) >= 2
        ).length;
        const pausedCountOnPage = students.filter((s) => Boolean(s.whatsapp_opted_out)).length;
        const noPhoneCountOnPage = students.filter(
          (s) => !String(s.guardian_phone || "").trim()
        ).length;
        const pills = [
          { id: "all", label: "All", count: rosterTotal },
          { id: "unassigned", label: "Unassigned", count: unassignedTotal },
          { id: "multi_batch", label: "Multi-Batch", count: multiCountOnPage },
          { id: "wa_paused", label: "WA Paused (STOP)", count: pausedCountOnPage },
          { id: "no_phone", label: "No Phone", count: noPhoneCountOnPage },
        ];
        return (
          <div className="flex flex-wrap items-center gap-2">
            {pills.map((pill) => {
              const active = studentQuickFilter === pill.id;
              const warn =
                (pill.id === "unassigned" || pill.id === "wa_paused" || pill.id === "no_phone") &&
                pill.count > 0;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => {
                    setStudentQuickFilter(pill.id);
                    if (pill.id === "unassigned") setFilterBatchId("");
                  }}
                  className={`min-h-[38px] rounded-full border px-3 text-xs font-semibold inline-flex items-center gap-1.5 ${
                    active
                      ? "border-accent bg-accent text-deep"
                      : warn
                      ? "border-amber-500/35 bg-amber-500/10 text-amber-200 hover:border-amber-400"
                      : "border-light/15 bg-surface-1 text-light-muted hover:text-light hover:border-light/30"
                  }`}
                >
                  <span>{pill.label}</span>
                  <span className={`tnum ${active ? "opacity-80" : "opacity-75"}`}>
                    {pill.count}
                  </span>
                </button>
              );
            })}
          </div>
        );
      })()}

      <UsageBanners
        trialState={trialState}
        isQuotaReached={isQuotaReached}
        usagePercentage={usagePercentage}
        effectiveLimit={effectiveLimit}
        messagesUsedThisMonth={messagesUsedThisMonth}
        onUpgrade={() => setShowPlanUpgradeModal(true)}
      />

      {/* Recent roster imports, revertable while their students are untouched */}
      {recentImports.length > 0 && (
        <div className="panel p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-light-muted">
              Recent imports
            </h3>
            <span className="text-[11px] text-light-subtle">
              Undo removes only the rows that import added
            </span>
          </div>
          <div className="divide-y divide-light/10">
            {recentImports.map((item) => (
              <div
                key={item.id}
                className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-medium text-light">
                    {item.insert} new, {item.update} updated
                  </span>
                  <span className="text-light-muted"> · {formatDate(item.created_at)}</span>
                </div>
                {item.reverted_at ? (
                  <span className="text-[11px] font-semibold text-light-muted">
                    Reverted
                  </span>
                ) : item.inserted_ids.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => handleRevertImport(item.id)}
                    disabled={revertingImportId === item.id}
                    className="inline-flex items-center gap-1 px-2.5 min-h-[44px] rounded-md bg-deep border border-light/20 text-[11px] font-semibold text-danger disabled:opacity-50"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>
                      {revertingImportId === item.id ? "Reverting..." : "Revert this import"}
                    </span>
                  </button>
                ) : (
                  <span className="text-[11px] text-light-subtle">No new rows</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Mobile Stacked Cards (Attio 3px left-accent pattern) */}
      <div className="md:hidden space-y-3">
        {students.length === 0 ? (
          <div className="panel py-8 text-center text-light-muted text-xs">
            No students found matching your criteria.
          </div>
        ) : (
          students.filter(s => {
            if (studentQuickFilter === "multi_batch") return (Array.isArray(s.batch_names) ? s.batch_names.length : 0) >= 2;
            if (studentQuickFilter === "wa_paused") return Boolean(s.whatsapp_opted_out);
            if (studentQuickFilter === "no_phone") return !String(s.guardian_phone || "").trim();
            return true;
          }).map(s => {
            const isArchived = Boolean(s.deleted_at);
            const batchList = Array.isArray(s.batch_names) && s.batch_names.length > 0
              ? s.batch_names
              : s.batches?.name
              ? [s.batches.name]
              : [];
            return (
              <div
                key={s.id}
                className={`bg-surface-1 border border-light/10 border-l-[3px] rounded-[10px] p-4 space-y-3 ${
                  isArchived ? "border-l-danger opacity-75" : "border-l-accent"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedStudentForProfile(s);
                        setProfileModalOpen(true);
                      }}
                      className="text-[17px] font-extrabold tracking-[-0.02em] text-light hover:text-light text-left min-h-[44px] inline-flex items-center"
                    >
                      {s.full_name}
                    </button>
                    <div className="text-xs text-light-muted mt-0.5 flex flex-wrap items-center gap-1.5">
                      <span className="tnum">Roll: {s.roll_no || "-"}</span>
                      <span>·</span>
                      {batchList.length === 0 ? (
                        <button
                          type="button"
                          onClick={() => openStudentBatches(s)}
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold border border-amber-500/35 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
                        >
                          Unassigned · Assign
                        </button>
                      ) : (
                        <>
                          {batchList.map((bName) => (
                            <span
                              key={bName}
                              className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium bg-surface-2 border border-light/10 text-light"
                            >
                              {bName}
                            </span>
                          ))}
                          {batchList.length >= 2 && (
                            <span className="text-[10px] font-semibold text-accent">
                              Multi ({batchList.length})
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                  {isArchived && (
                    <span className="text-[11px] uppercase font-semibold px-2 py-0.5 rounded-md bg-danger-soft text-danger">
                      Archived
                    </span>
                  )}
                </div>

                <div className="text-xs tnum text-light-muted flex flex-wrap items-center gap-2">
                  <span>Guardian: {s.guardian_phone || "-"}</span>
                  {s.whatsapp_opted_out && (
                    <span
                      title="Parent replied STOP on WhatsApp. Ask them to reply START to resume alerts."
                      className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30"
                    >
                      WA Paused (STOP)
                    </span>
                  )}
                </div>

                <div className="pt-2 border-t border-light/10 flex flex-wrap items-center gap-2">
                  {!isArchived ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedStudentForProfile(s);
                          setProfileModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 px-3 min-h-[44px] bg-accent-soft text-light border border-accent/20 text-xs font-semibold rounded-md"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Profile</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedStudentForTransfer(s);
                          setTransferModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 px-3 min-h-[44px] bg-surface-2 text-light-muted border border-light-muted/20 text-xs font-semibold rounded-md"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5" />
                        <span>Transfer</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openStudentBatches(s)}
                        className="inline-flex items-center gap-1 px-3 min-h-[44px] bg-deep text-light border border-light/20 text-xs font-semibold rounded-md"
                        title="Add or remove this student from batches"
                      >
                        <Layers className="w-3.5 h-3.5" />
                        <span>Batches</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setArchiveModalStudent(s)}
                        className="ml-auto inline-flex items-center gap-1 px-3 min-h-[44px] text-light-subtle hover:text-danger hover:bg-danger-soft/50 rounded-md border border-light/10"
                        aria-label={`Remove ${s.full_name}`}
                      >
                        <Archive className="w-4 h-4" />
                        <span>Remove</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleRestoreStudent(s)}
                      className="inline-flex items-center gap-1 px-3 min-h-[44px] bg-accent-soft text-light border border-accent/20 text-xs font-semibold rounded-md"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Restore</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Ledger Table */}
      <div className="hidden md:block panel overflow-hidden">
        <div className="overflow-x-auto max-h-[65vh]">
          <table className="w-full text-left text-sm border-collapse">
            <thead className="sticky top-0 z-10 border-b border-light/10 bg-surface-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
              <tr>
                <th
                  onClick={() => toggleStudentSort("roll_no")}
                  className="py-3 px-4 cursor-pointer select-none group hover:text-light "
                >
                  <div className="flex items-center gap-1.5">
                    <span>Roll</span>
                    {studentSortField === "roll_no" ? (
                      studentSortDir === "asc" ? <ArrowUp className="w-3 h-3 text-light" /> : <ArrowDown className="w-3 h-3 text-light" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-light-subtle group-hover:text-light-muted" />
                    )}
                  </div>
                </th>
                <th
                  onClick={() => toggleStudentSort("full_name")}
                  className="py-3 px-4 cursor-pointer select-none group hover:text-light "
                >
                  <div className="flex items-center gap-1.5">
                    <span>Student Name</span>
                    {studentSortField === "full_name" ? (
                      studentSortDir === "asc" ? <ArrowUp className="w-3 h-3 text-light" /> : <ArrowDown className="w-3 h-3 text-light" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-light-subtle group-hover:text-light-muted" />
                    )}
                  </div>
                </th>
                <th
                  onClick={() => toggleStudentSort("batch")}
                  className="py-3 px-4 cursor-pointer select-none group hover:text-light "
                >
                  <div className="flex items-center gap-1.5">
                    <span>Batch</span>
                    {studentSortField === "batch" ? (
                      studentSortDir === "asc" ? <ArrowUp className="w-3 h-3 text-light" /> : <ArrowDown className="w-3 h-3 text-light" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-light-subtle group-hover:text-light-muted" />
                    )}
                  </div>
                </th>
                <th className="py-3 px-4">Guardian Contact</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light/10">
              {students.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-light-muted text-xs">
                    No students found matching your criteria.
                  </td>
                </tr>
              ) : (
                students.filter(s => {
                  if (studentQuickFilter === "multi_batch") return (Array.isArray(s.batch_names) ? s.batch_names.length : 0) >= 2;
                  if (studentQuickFilter === "wa_paused") return Boolean(s.whatsapp_opted_out);
                  if (studentQuickFilter === "no_phone") return !String(s.guardian_phone || "").trim();
                  return true;
                }).map(s => {
                  const isArchived = Boolean(s.deleted_at);
                  const batchList = Array.isArray(s.batch_names) && s.batch_names.length > 0
                    ? s.batch_names
                    : s.batches?.name
                    ? [s.batches.name]
                    : [];
                  return (
                    <tr
                      key={s.id}
                      className={`hover:bg-surface-2  ${isArchived ? "bg-deep/70 text-light-muted" : ""}`}
                    >
                      <td className="tnum px-4 py-3 text-[13px] text-light-muted">
                        {s.roll_no || "-"}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedStudentForProfile(s);
                              setProfileModalOpen(true);
                            }}
                            className="font-semibold text-light hover:text-light text-left min-h-[44px] inline-flex items-center"
                            title="View Student Profile & Ledger"
                          >
                            {s.full_name}
                          </button>
                          {isArchived && (
                            <span className="text-[11px] uppercase font-semibold px-1.5 py-0.5 rounded-md bg-danger-soft text-danger">
                              Archived
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[13px] text-light">
                        {batchList.length === 0 ? (
                          <button
                            type="button"
                            onClick={() => openStudentBatches(s)}
                            className="inline-flex min-h-[32px] items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold border border-amber-500/35 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
                            title="Assign this student to one or more batches"
                          >
                            Unassigned · Assign
                          </button>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {batchList.map((bName) => (
                              <span
                                key={bName}
                                className="inline-flex items-center rounded px-2 py-0.5 text-[11px] font-medium bg-surface-2 border border-light/10 text-light"
                              >
                                {bName}
                              </span>
                            ))}
                            {batchList.length >= 2 && (
                              <span className="text-[10px] font-semibold text-accent whitespace-nowrap">
                                Multi ({batchList.length})
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="tnum px-4 py-3 text-[13px] text-light-muted">
                        <div className="flex flex-wrap items-center gap-2">
                          <span>{s.guardian_phone}</span>
                          {s.whatsapp_opted_out && (
                            <span
                              title="Parent replied STOP on WhatsApp. Ask them to reply START to resume alerts."
                              className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30 whitespace-nowrap"
                            >
                              WA Paused (STOP)
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
                          {!isArchived ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedStudentForTransfer(s);
                                  setTransferModalOpen(true);
                                }}
                                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-light/15 bg-surface-1 px-3 text-[13px] font-medium text-light hover:bg-surface-2"
                              >
                                <ArrowRightLeft className="h-3.5 w-3.5 text-light-muted" />
                                <span>Transfer</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openStudentBatches(s)}
                                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-light/15 bg-surface-1 px-3 text-[13px] font-medium text-light hover:bg-surface-2"
                                title="Add or remove this student from batches"
                              >
                                <Layers className="h-3.5 w-3.5 text-light-muted" />
                                <span>Batches</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setArchiveModalStudent(s)}
                                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md px-3 text-[13px] font-medium text-light-muted hover:bg-danger-soft/50 hover:text-danger"
                                title="Remove student (keeps academic and fee records)"
                                aria-label={`Remove ${s.full_name}`}
                              >
                                <Archive className="h-4 w-4" />
                                <span>Remove</span>
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleRestoreStudent(s)}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-accent/20 bg-accent-soft px-3 text-[13px] font-semibold text-light hover:bg-accent/15"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>Restore</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination Controls */}
      {studentFilterTotal > 0 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 panel text-xs text-light-muted">
          <div className="tnum">
            Showing{" "}
            <span className="font-semibold text-light">
              {((studentPage - 1) * STUDENTS_PER_PAGE) + 1}
            </span>{" "}
            to{" "}
            <span className="font-semibold text-light">
              {Math.min(studentPage * STUDENTS_PER_PAGE, studentFilterTotal)}
            </span>{" "}
            of{" "}
            <span className="font-semibold text-light tnum">{studentFilterTotal}</span> students
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setStudentPage(p => Math.max(1, p - 1))}
              disabled={studentPage === 1}
              className="px-3 min-h-[44px] rounded-md border border-light/20 bg-deep text-light hover:bg-surface-2 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Prev</span>
            </button>

            <span className="px-3 py-1.5 rounded-md bg-surface-2 border border-light/10 tnum text-[11px] text-light tnum">
              {studentPage} / {totalStudentPages}
            </span>

            <button
              type="button"
              onClick={() => setStudentPage(p => Math.min(totalStudentPages, p + 1))}
              disabled={studentPage >= totalStudentPages}
              className="px-3 min-h-[44px] rounded-md border border-light/20 bg-deep text-light hover:bg-surface-2 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
