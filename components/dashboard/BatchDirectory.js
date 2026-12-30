"use client";
import UsageBanners from "@/components/UsageBanners";
import PageHeader from "@/components/ui/PageHeader";
import { currentAcademicYear, nextAcademicYear } from "@/lib/academicYear.mjs";
import { Plus, Archive, RotateCcw, RefreshCw, Copy, Check, QrCode } from "lucide-react";

export default function BatchDirectory({
  institute, handleCopyAdmitLink, copiedAdmitLink, setPostersInitialTab,
  setShowPostersModal, showArchivedBatches, setShowArchivedBatches, fetchBatches,
  activeBatchList, setRolloverYear, setRolloverError, setShowRolloverModal,
  setShowNewBatchModal, trialState, isQuotaReached, usagePercentage,
  effectiveLimit, messagesUsedThisMonth, setShowPlanUpgradeModal, batches,
  openBatchMembers, setSelectedBatchForAssign, setSelectedTeacherIdToAssign, setShowAssignTeacherModal,
  setArchiveModalBatch, handleRestoreBatch,
}) {
  return (
    <div className="space-y-6 fade-in">
      <PageHeader
        eyebrow="Batches"
        title="Batches"
        sentence="Manage coaching cohorts, assign faculty, and share your public admission link."
        actions={
          <>
            {institute?.slug && (
              <>
                <button
                  type="button"
                  onClick={handleCopyAdmitLink}
                  className="btn-secondary"
                >
                  {copiedAdmitLink ? <Check className="h-4 w-4 text-accent" aria-hidden="true" /> : <Copy className="h-4 w-4 text-light-muted" aria-hidden="true" />}
                  <span className="tnum">/admit/{institute.slug}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPostersInitialTab("qr");
                    setShowPostersModal(true);
                  }}
                  className="btn-secondary"
                >
                  <QrCode className="h-4 w-4 text-accent" aria-hidden="true" />
                  <span>QR &amp; Parent Guide</span>
                </button>
              </>
            )}

            <label className="flex min-h-[44px] cursor-pointer items-center gap-2 px-1 text-xs text-light-muted">
              <input
                type="checkbox"
                checked={showArchivedBatches}
                onChange={e => {
                  setShowArchivedBatches(e.target.checked);
                  fetchBatches(e.target.checked);
                }}
                className="h-4 w-4 rounded border-light/20 accent-accent"
              />
              <span>Show Archived</span>
            </label>

            <button
              type="button"
              onClick={() => {
                const base = activeBatchList[0]?.academic_year || currentAcademicYear();
                setRolloverYear(nextAcademicYear(base));
                setRolloverError("");
                setShowRolloverModal(true);
              }}
              className="btn-secondary"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Roll over year</span>
            </button>

            <button
              type="button"
              onClick={() => setShowNewBatchModal(true)}
              className="btn-primary"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New batch</span>
            </button>
          </>
        }
      />

      <UsageBanners
        trialState={trialState}
        isQuotaReached={isQuotaReached}
        usagePercentage={usagePercentage}
        effectiveLimit={effectiveLimit}
        messagesUsedThisMonth={messagesUsedThisMonth}
        onUpgrade={() => setShowPlanUpgradeModal(true)}
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {batches.map(b => {
          const isArchived = Boolean(b.deleted_at);
          return (
            <div
              key={b.id}
              className={`space-y-4 rounded-[12px] border p-5 ${
                isArchived
                  ? "border-danger/30 border-l-[3px] border-l-danger bg-deep opacity-80"
                  : "border-light/10 bg-surface-1"
              }`}
            >
              <div className="flex justify-between items-start gap-2">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-[22px] sm:text-[26px] font-extrabold tracking-[-0.02em] text-light">{b.name}</h3>
                    {isArchived && (
                      <span className="text-[11px] uppercase font-semibold px-2 py-0.5 bg-danger-soft text-danger rounded">
                        Archived
                      </span>
                    )}
                  </div>
                  <span className="text-xs tnum text-light-muted tnum">
                    {b.academic_year || "2026-2027"}
                  </span>
                </div>
                <span className="tnum shrink-0 rounded-full border border-accent/20 bg-accent-soft px-2.5 py-1 text-[13px] font-semibold text-light">
                  {b.student_count || 0} students
                </span>
              </div>

              <div className="space-y-3 border-t border-light/10 pt-4">
                <div className="min-w-0">
                  <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                    Assigned teachers
                  </span>
                  <span className="block text-[13px] leading-relaxed text-light">
                    {b.assigned_teachers?.length > 0
                      ? b.assigned_teachers.map(t => t.full_name).join(", ")
                      : <span className="text-light-muted">No teacher assigned</span>}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {!isArchived ? (
                    <>
                      <button
                        type="button"
                        onClick={() => openBatchMembers(b)}
                        className="inline-flex min-h-[44px] items-center rounded-md border border-light/15 bg-surface-1 px-3.5 text-[13px] font-semibold text-light hover:bg-surface-2"
                      >
                        Students
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedBatchForAssign(b);
                          setSelectedTeacherIdToAssign("");
                          setShowAssignTeacherModal(true);
                        }}
                        className="inline-flex min-h-[44px] items-center rounded-md border border-light/15 bg-surface-1 px-3.5 text-[13px] font-semibold text-light hover:bg-surface-2"
                      >
                        Assign teacher
                      </button>
                      <button
                        type="button"
                        onClick={() => setArchiveModalBatch(b)}
                        className="ml-auto inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-light-muted hover:bg-danger-soft/50 hover:text-danger"
                        title="Archive batch"
                        aria-label={`Archive ${b.name}`}
                      >
                        <Archive className="h-4 w-4" />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleRestoreBatch(b)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-accent/20 bg-accent-soft px-3.5 text-[13px] font-semibold text-light hover:bg-accent/15"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Restore batch</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
