"use client";

import { AlertCircle, RefreshCw } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";

export default function AdminAuditTab({
  auditLogs,
  loadingAudit,
  auditWarning,
  auditInstituteFilter,
  institutes,
  instituteNameById,
  onFilterChange,
  onReload,
  formatTimestamp,
}) {
  return (
    <section id="admin-tabpanel-audit" className="space-y-4">
      <PageHeader
        eyebrow="Audit log"
        title="Audit trail"
        sentence="Recent administrative actions across tenants and platform settings."
        actions={
          <>
            <select
              aria-label="Filter audit logs by institute"
              value={auditInstituteFilter}
              onChange={(e) => onFilterChange(e.target.value)}
              className="field sm:w-52"
            >
              <option value="">All Institutes</option>
              {institutes.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  {inst.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={onReload}
              disabled={loadingAudit}
              className="btn-secondary shrink-0"
            >
              <RefreshCw
                className={`h-4 w-4 ${loadingAudit ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>Reload</span>
            </button>
          </>
        }
      />

      {auditWarning && (
        <div className="p-3 bg-surface-2 border border-light-muted/25 rounded-lg text-xs text-light-muted flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>Audit log notice: {auditWarning}</span>
        </div>
      )}

      {/* Mobile Audit Log Cards */}
      <div className="space-y-2.5 md:hidden">
        {loadingAudit && auditLogs.length === 0 ? (
          <div className="panel p-6 text-center text-xs text-light-muted">
            Loading audit records...
          </div>
        ) : auditLogs.length === 0 ? (
          <div className="panel p-6 text-center text-xs text-light-muted">
            No audit log entries found for this filter.
          </div>
        ) : (
          auditLogs.map((log) => (
            <div
              key={log.id}
              className="rounded-[10px] border border-light/10 bg-surface-1 p-4 space-y-2 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-block rounded-md border border-light/10 bg-surface-2 px-2 py-0.5 tnum text-[11px] text-light">
                  {log.action}
                </span>
                <span className="tnum shrink-0 text-[11px] text-light-muted">
                  {formatTimestamp(log.created_at)}
                </span>
              </div>
              <div>
                <div className="font-semibold text-light">
                  {log.entity_name || log.entity_type || "-"}
                </div>
                {log.entity_id ? (
                  <div className="tnum truncate text-[11px] text-light-subtle">
                    {log.entity_id}
                  </div>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-light/10 pt-2 text-[11px] text-light-muted">
                <span className="tnum truncate">{log.actor_email || "-"}</span>
                <span className="shrink-0">
                  {log.institute_id
                    ? instituteNameById[log.institute_id] || log.institute_id
                    : "Platform"}
                </span>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="hidden panel overflow-hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="border-b border-light/10 text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
              <tr>
                <th className="py-2.5 px-4">Timestamp</th>
                <th className="py-2.5 px-4">Action</th>
                <th className="py-2.5 px-4">Entity</th>
                <th className="py-2.5 px-4">Actor</th>
                <th className="py-2.5 px-4">Institute</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light/10 text-[13px]">
              {loadingAudit && auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-light-muted">
                    Loading audit records...
                  </td>
                </tr>
              ) : auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-light-muted">
                    No audit log entries found for this filter.
                  </td>
                </tr>
              ) : (
                auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-surface-2/80 min-h-[44px]">
                    <td className="py-2.5 px-4 tnum text-[11px] text-light-muted whitespace-nowrap">
                      {formatTimestamp(log.created_at)}
                    </td>
                    <td className="py-2.5 px-4">
                      <span className="inline-block px-2 py-0.5 rounded-md bg-surface-2 border border-light/10 tnum text-[11px] text-light">
                        {log.action}
                      </span>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-light">
                        {log.entity_name || log.entity_type || "-"}
                      </div>
                      {log.entity_id && (
                        <div className="tnum text-[11px] text-light-subtle">{log.entity_id}</div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 tnum text-[11px] text-light-muted">
                      {log.actor_email || "-"}
                    </td>
                    <td className="py-2.5 px-4 text-light-muted">
                      {log.institute_id
                        ? instituteNameById[log.institute_id] || (
                            <span className="tnum text-[11px]">{log.institute_id}</span>
                          )
                        : "Platform"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
