"use client";

import { AlertTriangle, MessageSquare, RefreshCw, Sparkles } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import TablePager from "@/components/ui/TablePager";
import { formatDate } from "@/lib/utils";

export default function DashboardMessagesTab({
  institute,
  messagesUsedThisMonth,
  effectiveLimit,
  usagePercentage,
  usageBarColor,
  isQuotaReached,
  supportEmail,
  messageJobs,
  paginatedJobs,
  safeJobPage,
  jobsPerPage,
  retryingJobId,
  onChangeJobPage,
  onRetryJob,
  onCancelJob,
  onOpenUpgrade,
}) {
  const cancelButton=job=>job.can_cancel && (
    <button type="button" onClick={()=>onCancelJob(job)}
      className="min-h-[44px] rounded-md border border-danger/30 px-3 text-xs text-danger hover:bg-danger-soft">
      Cancel queued
    </button>
  );
  return (
    <div className="space-y-6 fade-in">
      <PageHeader
        eyebrow="Messages"
        title="Messages"
        sentence="Track WhatsApp delivery jobs, manage utility templates, and monitor your yearly credit allowance."
      />

      {/* Yearly Credit Governance Meter */}
      <div className="p-5 sm:p-6 panel space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-md bg-accent-soft text-light border border-accent/20 flex items-center justify-center shrink-0">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-[22px] sm:text-[26px] font-extrabold tracking-[-0.02em] text-light">
                Yearly WhatsApp Credits &amp; Usage
              </h2>
              <p className="text-xs text-light-muted">
                Tier:{" "}
                <span className="capitalize font-semibold text-light">
                  {institute?.plan_tier || "Starter"} Plan
                </span>
                {institute?.msg_limit_override !== null &&
                  institute?.msg_limit_override !== undefined && (
                    <span className="text-light-subtle ml-1">(Custom cap)</span>
                  )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
            <div className="sm:text-right">
              <div className="tnum text-sm font-semibold text-light">
                {messagesUsedThisMonth.toLocaleString()} /{" "}
                {effectiveLimit === 0
                  ? "0 credits (Paused)"
                  : `${effectiveLimit.toLocaleString()} credits`}
              </div>
              <div className="text-[11px] text-light-muted tnum">
                {effectiveLimit > 0
                  ? `${usagePercentage}% utilized this cycle`
                  : "Outbound messaging paused"}
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenUpgrade}
              className="px-3.5 min-h-[44px] bg-light hover:bg-light/90 text-deep text-xs font-semibold rounded-md inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-deep/70" />
              <span>Request More Credits</span>
            </button>
          </div>
        </div>

        {effectiveLimit > 0 && (
          <div className="w-full bg-surface-2 rounded-full h-2 overflow-hidden border border-light/10">
            <div
              className={`h-full w-full origin-left transition-transform duration-300 ${usageBarColor}`}
              style={{
                transform: `scaleX(${Math.max(0, Math.min(1, usagePercentage / 100))})`,
              }}
            />
          </div>
        )}

        {usagePercentage >= 80 && (
          <div
            className={`p-3.5 rounded-md border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
              isQuotaReached
                ? "bg-danger-soft/50 border-danger/25 text-danger"
                : "bg-surface-2/60 border-light-muted/25 text-light-muted"
            }`}
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                {isQuotaReached
                  ? "You have reached your yearly WhatsApp credit limit. Outbound notifications are temporarily paused."
                  : `You have used ${usagePercentage}% of your yearly credit allowance (${Math.max(
                      0,
                      effectiveLimit - messagesUsedThisMonth
                    ).toLocaleString("en-IN")} credits left). Request extra credits to avoid disruption.`}
              </span>
            </div>
            <a
              href={`mailto:${supportEmail}?subject=WhatsApp Allowance Request - ${institute?.name}`}
              className="underline font-semibold hover:opacity-80 text-xs shrink-0"
            >
              Contact Account Manager
            </a>
          </div>
        )}
      </div>

      {/* Outbox Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-2 border-b border-light/10">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
            Messages
          </p>
          <h2 className="mt-1 text-[34px] font-extrabold leading-[1.04] tracking-[-0.03em] text-light sm:text-[52px]">
            Dispatch Outbox
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-light-muted">
            Auditable dispatch log of marks updates, absence alerts, and fee reminders
          </p>
        </div>
        <span className="text-xs text-light-muted">
          Announcements are paused. Only utility templates are available.
        </span>
      </div>

      <TablePager
        page={safeJobPage}
        pageSize={jobsPerPage}
        total={messageJobs.length}
        onChange={onChangeJobPage}
        noun="messages"
      />

      {/* Mobile Outbox Cards */}
      <div className="md:hidden space-y-3">
        {messageJobs.length === 0 ? (
          <div className="panel py-8 text-center text-light-muted text-xs">
            No WhatsApp message jobs recorded yet.
          </div>
        ) : (
          paginatedJobs.map((job) => (
            <div
              key={job.id}
              className="bg-surface-1 border border-light/10 border-l-[3px] border-l-accent rounded-[10px] p-4 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="tnum min-w-0 truncate text-xs font-semibold text-light">
                  {job.template_key}
                </span>
                <span className="shrink-0 px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase bg-accent-soft text-light">
                  {job.status}
                </span>
              </div>
              {job.kind === "broadcast" && job.body ? (
                <p className="truncate text-[11px] text-light-muted">{job.body}</p>
              ) : null}
              <div className="flex items-center justify-between text-xs text-light-muted tnum">
                <span>{formatDate(job.created_at)}</span>
                <span>
                  <strong className="text-light">{job.success_count}</strong> /{" "}
                  <strong className="text-danger">{job.failed_count}</strong> ({job.total_count})
                </span>
              </div>
              <div className="text-xs text-light-muted">
                Dispatched by:{" "}
                <span className="text-light font-medium">{job.creator?.full_name || "Admin"}</span>
              </div>
              {cancelButton(job)}
              {job.failed_count > 0 && job.can_retry !== false && (
                <button
                  type="button"
                  onClick={() => onRetryJob(job)}
                  disabled={retryingJobId === job.id}
                  className="w-full min-h-[44px] bg-deep hover:bg-surface-2 text-light border border-light/20 text-xs font-medium rounded-md inline-flex items-center justify-center gap-1 disabled:opacity-50"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-light" />
                  <span>
                    {retryingJobId === job.id ? "Retrying..." : `Retry ${job.failed_count} failed`}
                  </span>
                </button>
              )}
            </div>
          ))
        )}
      </div>

      {/* Desktop Outbox Table */}
      <div className="hidden md:block panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead className="bg-surface-2 text-light-muted text-[11px] uppercase tracking-wider font-semibold border-b border-light/10">
              <tr>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Template</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-center">Success / Failed</th>
                <th className="py-3 px-4">Dispatched By</th>
                <th className="py-3 px-4 text-right">Recovery</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light/10">
              {messageJobs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-light-muted text-xs">
                    No WhatsApp message jobs recorded yet.
                  </td>
                </tr>
              ) : (
                paginatedJobs.map((job) => (
                  <tr key={job.id} className="hover:bg-surface-2">
                    <td className="py-3 px-4 text-xs tnum text-light-muted">
                      {formatDate(job.created_at)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="tnum text-xs font-semibold text-light">
                        {job.template_key}
                      </div>
                      {job.kind === "broadcast" && job.body ? (
                        <div className="mt-0.5 max-w-[260px] truncate text-[11px] text-light-muted">
                          {job.body}
                        </div>
                      ) : null}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="inline-block px-2.5 py-0.5 rounded-md text-[11px] font-semibold uppercase bg-accent-soft text-light">
                        {job.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center tnum text-xs">
                      <span className="text-light font-semibold">{job.success_count}</span>
                      {" / "}
                      <span className="text-danger font-semibold">{job.failed_count}</span>
                      <span className="text-light-subtle"> ({job.total_count} total)</span>
                    </td>
                    <td className="py-3 px-4 text-xs text-light">
                      {job.creator?.full_name || "Admin"}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {cancelButton(job)}
              {job.failed_count > 0 && job.can_retry !== false ? (
                        <button
                          type="button"
                          onClick={() => onRetryJob(job)}
                          disabled={retryingJobId === job.id}
                          className="px-3 min-h-[44px] bg-deep hover:bg-surface-2 text-light border border-light/20 text-xs font-medium rounded-md inline-flex items-center gap-1 disabled:opacity-50"
                          title="Re-send only the failed recipients"
                        >
                          <RefreshCw className="w-3.5 h-3.5 text-light" />
                          <span>
                            {retryingJobId === job.id ? "Retrying..." : `Retry ${job.failed_count}`}
                          </span>
                        </button>
                      ) : job.failed_count > 0 ? (
                        <span className="text-[11px] text-danger">{job.status==="cancelled"?"Cancelled":"Check failures"}</span>
                      ) : (
                        <span className="text-[11px] text-light-subtle">{job.status==="completed"?"Processed":job.status}</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
