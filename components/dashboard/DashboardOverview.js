"use client";
import UsageBanners from "@/components/UsageBanners";
import LedgerStrip from "@/components/portal/LedgerStrip";
import PageHeader from "@/components/ui/PageHeader";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Plus, ChevronRight } from "lucide-react";

export default function DashboardOverview({
  todayStr, institute, overdueInvoices, setFeeFilterBatchId,
  setFeeFilterStatus, setActiveTab, openNewStudentModal, trialState,
  isQuotaReached, usagePercentage, effectiveLimit, messagesUsedThisMonth,
  setShowPlanUpgradeModal, activeBatchList, rosterTotal, fetchBatches,
  showArchivedBatches, setShowExcelImportModal, setPostersInitialTab, setShowPostersModal,
  students, batches, invoices, setInstitute,
  totalStudents, totalBatches, totalRevenueCollectedPaise, totalTeachers,
  totalRevenueDuePaise, totalOverdueBalancePaise, dueSoonInvoices, totalDueSoonBalancePaise,
  unassignedCount, openNewInvoiceModal, setShowNewBatchModal, setShowNewTeacherModal,
  FirstRunSetup, OnboardingChecklist,
}) {
  return (
    <div className="space-y-8 fade-in">
      <PageHeader
        eyebrow={`Today · ${formatDate(todayStr)}`}
        title={institute?.name || "Director overview"}
        sentence="Attendance, fees, and WhatsApp messages for your institute in one view."
        actions={
          overdueInvoices.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                setFeeFilterBatchId("");
                setFeeFilterStatus("overdue");
                setActiveTab("fees");
              }}
              className="inline-flex min-h-[48px] items-center justify-center rounded-md bg-light px-5 text-sm font-semibold text-deep hover:bg-light/90"
            >
              Collect overdue fees
            </button>
          ) : (
            <button
              type="button"
              onClick={openNewStudentModal}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-md bg-light px-5 text-sm font-semibold text-deep hover:bg-light/90"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add student</span>
            </button>
          )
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

      {(!activeBatchList.length || rosterTotal === 0) && (
        <FirstRunSetup
          hasBatches={activeBatchList.length > 0}
          onBatchCreated={() => fetchBatches(showArchivedBatches)}
          onNavigate={(tab) => setActiveTab(tab)}
          onOpenExcelImport={() => setShowExcelImportModal(true)}
          onOpenPosters={() => {
            setPostersInitialTab("qr");
            setShowPostersModal(true);
          }}
        />
      )}

      <OnboardingChecklist
        institute={institute}
        students={students}
        studentCount={rosterTotal}
        batches={batches}
        invoices={invoices}
        onNavigate={(tab) => setActiveTab(tab)}
        onInstituteUpdate={(patch) => setInstitute((prev) => ({ ...prev, ...patch }))}
      />

      <LedgerStrip
        items={[
          {
            label: "Active students",
            value: totalStudents.toLocaleString("en-IN"),
            hint: `Across ${totalBatches} active batches`,
          },
          {
            label: "Fees collected",
            value: formatCurrency(totalRevenueCollectedPaise),
            hint: `${totalBatches} batches · ${totalTeachers} teachers`,
          },
          {
            label: "Dues outstanding",
            value: formatCurrency(
              Math.max(0, totalRevenueDuePaise - totalRevenueCollectedPaise)
            ),
            tone:
              totalRevenueDuePaise - totalRevenueCollectedPaise > 0
                ? "danger"
                : undefined,
            hint: `${overdueInvoices.length} overdue ${
              overdueInvoices.length === 1 ? "invoice" : "invoices"
            }`,
          },
          {
            label: "Credits left this year",
            value:
              effectiveLimit === 0
                ? "Paused"
                : Math.max(0, effectiveLimit - messagesUsedThisMonth).toLocaleString(
                    "en-IN"
                  ),
            tone:
              isQuotaReached || usagePercentage >= 80 ? "danger" : undefined,
            hint: `${messagesUsedThisMonth.toLocaleString("en-IN")} of ${
              effectiveLimit === 0 ? "0" : effectiveLimit.toLocaleString("en-IN")
            } used`,
          },
        ]}
      />

      {(() => {
        const items = [];
        if (overdueInvoices.length > 0) {
          items.push({
            key: "overdue",
            title: `${overdueInvoices.length} overdue ${
              overdueInvoices.length === 1 ? "invoice" : "invoices"
            }`,
            detail: `${formatCurrency(totalOverdueBalancePaise)} unpaid`,
            actionLabel: "Open fees",
            tone: "danger",
            onClick: () => {
              setFeeFilterBatchId("");
              setFeeFilterStatus("overdue");
              setActiveTab("fees");
            },
          });
        }
        if (dueSoonInvoices.length > 0) {
          items.push({
            key: "due",
            title: `${dueSoonInvoices.length} ${
              dueSoonInvoices.length === 1 ? "invoice" : "invoices"
            } due in 7 days`,
            detail: `${formatCurrency(totalDueSoonBalancePaise)} coming due`,
            actionLabel: "Open fees",
            onClick: () => {
              setFeeFilterBatchId("");
              setFeeFilterStatus("");
              setActiveTab("fees");
            },
          });
        }
        if (isQuotaReached || usagePercentage >= 80) {
          items.push({
            key: "quota",
            title: isQuotaReached
              ? "WhatsApp quota is used up"
              : `WhatsApp quota at ${usagePercentage}%`,
            detail:
              effectiveLimit === 0
                ? "Messaging is paused because the yearly credit limit is 0."
                : `${Math.max(
                    0,
                    effectiveLimit - messagesUsedThisMonth
                  ).toLocaleString("en-IN")} credits left this year.`,
            actionLabel: "Open messages",
            tone: "danger",
            onClick: () => setActiveTab("messages"),
          });
        }
        if (unassignedCount > 0) {
          items.push({
            key: "unassigned",
            title: `${unassignedCount} ${
              unassignedCount === 1 ? "student is" : "students are"
            } not in a batch`,
            detail: "Assign a batch so they show up in roll-call and fees.",
            actionLabel: "Open students",
            onClick: () => setActiveTab("students"),
          });
        }

        return (
          <section className="space-y-3">
            <div className="flex items-end justify-between gap-3">
              <h2 className="text-[22px] font-extrabold tracking-[-0.02em] text-light sm:text-[28px]">
                Needs attention
              </h2>
              <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                {items.length === 0 ? "Clear" : `${items.length} open`}
              </span>
            </div>
            {items.length === 0 ? (
              <p className="border-y border-light/10 py-6 text-sm text-light-muted">
                Nothing pending today.
              </p>
            ) : (
              <div className="border-y border-light/10">
                {items.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={item.onClick}
                    className="flex min-h-[56px] w-full items-center justify-between gap-4 border-b border-light/10 px-1 text-left last:border-b-0 hover:bg-surface-2"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span
                        aria-hidden="true"
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          item.tone === "danger" ? "bg-danger" : "bg-light-muted"
                        }`}
                      />
                      <span className="min-w-0">
                        <span className="block text-[15px] font-semibold leading-snug text-light">
                          {item.title}
                        </span>
                        <span className="mt-0.5 block text-[13px] leading-snug text-light-muted">
                          {item.detail}
                        </span>
                      </span>
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 text-[13px] font-semibold text-light">
                      <span>{item.actionLabel}</span>
                      <ChevronRight className="h-4 w-4 text-light-muted" aria-hidden="true" />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        );
      })()}

      <section className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <h2 className="text-[22px] font-extrabold tracking-[-0.02em] text-light sm:text-[28px]">
            Today by batch
          </h2>
          <button
            type="button"
            onClick={() => setActiveTab("batches")}
            className="min-h-[44px] text-xs font-semibold text-light-muted hover:text-light"
          >
            All batches
          </button>
        </div>
        {activeBatchList.length === 0 ? (
          <p className="border-y border-light/10 py-6 text-sm text-light-muted">
            No active batches yet.
          </p>
        ) : (
          <div className="overflow-x-auto border-y border-light/10">
            <table className="w-full text-left text-sm">
              <thead className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                <tr className="border-b border-light/10">
                  <th className="py-2.5 pr-4 font-semibold">Batch</th>
                  <th className="py-2.5 pr-4 font-semibold">Academic year</th>
                  <th className="py-2.5 pl-4 text-right font-semibold">Students</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light/10">
                {activeBatchList.slice(0, 8).map((b) => (
                  <tr key={b.id} className="h-[52px] hover:bg-surface-2">
                    <td className="pr-4 font-semibold text-light">{b.name}</td>
                    <td className="tnum pr-4 text-[13px] text-light-muted">
                      {b.academic_year || "-"}
                    </td>
                    <td className="tnum pl-4 text-right font-semibold text-light">
                      {(b.student_count ?? 0).toLocaleString("en-IN")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="flex flex-wrap items-center gap-2 border-t border-light/10 pt-5">
        <button type="button" onClick={openNewStudentModal} className="btn-secondary">
          Add student
        </button>
        <button type="button" onClick={openNewInvoiceModal} className="btn-secondary">
          Create invoice
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("messages")}
          className="btn-secondary"
        >
          Send message
        </button>
        <button
          type="button"
          onClick={() => setShowExcelImportModal(true)}
          className="btn-secondary"
        >
          Import Excel
        </button>
        <button
          type="button"
          onClick={() => setShowNewBatchModal(true)}
          className="btn-secondary"
        >
          Create batch
        </button>
        <button
          type="button"
          onClick={() => setShowNewTeacherModal(true)}
          className="btn-secondary"
        >
          Add teacher
        </button>
      </section>
    </div>
  );
}
