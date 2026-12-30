"use client";
import { CheckCircle2, Check, RefreshCw } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";

export default function PlatformAlerts({
  fetchAlerts, loadingAlerts, alerts, handleResolveAlert,
  instituteNameById, formatTimestamp, institutes, openQuotaModal,
}) {
  return (
    <section
      id="admin-tabpanel-alerts"
      className="space-y-4"
    >
      <PageHeader
        eyebrow="Alerts"
        title="Delivery and quota alerts"
        sentence="API failures, rejected deliveries, 80%/100% usage warnings, and client allowance requests."
        actions={
          <>
            <button
              type="button"
              onClick={fetchAlerts}
              disabled={loadingAlerts}
              className="btn-secondary"
            >
              <RefreshCw className={`h-4 w-4 ${loadingAlerts ? "animate-spin" : ""}`} aria-hidden="true" />
              <span>Reload</span>
            </button>
            {alerts.length > 0 && (
              <button
                type="button"
                onClick={() => handleResolveAlert(null, true)}
                className="btn-primary"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>Resolve all</span>
              </button>
            )}
          </>
        }
      />

      {alerts.length === 0 ? (
        <div className="panel p-8 text-center space-y-2">
          <CheckCircle2 className="w-8 h-8 text-light mx-auto" />
          <div className="text-sm font-medium text-light">No Open Delivery or Quota Alerts</div>
          <p className="text-xs text-light-muted">
            All Gupshup dispatches and institute allowances are running smoothly.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {alerts.map((al) => (
            <div
              key={al.id}
              className={`panel p-4 border-l-[3px] flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                al.severity === "critical"
                  ? "border-l-danger bg-danger-soft/20"
                  : al.severity === "info"
                  ? "border-l-accent bg-accent-soft/20"
                  : "border-l-light-muted bg-surface-2/20"
              }`}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] tnum uppercase font-semibold border ${
                      al.severity === "critical"
                        ? "bg-danger-soft text-danger border-danger/25"
                        : al.severity === "info"
                        ? "bg-accent-soft text-light border-accent/25"
                        : "bg-surface-2 text-light-muted border-light-muted/25"
                    }`}
                  >
                    {al.alert_type}
                  </span>
                  <span className="font-medium text-xs text-light">
                    {al.institute?.name || instituteNameById[al.institute_id] || "Platform"}
                  </span>
                  <span className="text-[11px] tnum text-light-subtle tnum">
                    {formatTimestamp(al.created_at)}
                  </span>
                </div>
                <p className="text-xs text-light leading-relaxed">{al.message}</p>
                {(al.recipient_phone || al.template_name || al.error_code) && (
                  <div className="text-[11px] tnum text-light-muted flex flex-wrap gap-3">
                    {al.template_name && <span>Template: {al.template_name}</span>}
                    {al.recipient_phone && <span>Phone: {al.recipient_phone}</span>}
                    {al.error_code && <span>Code: {al.error_code}</span>}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {(al.alert_type === "low_quota" ||
                  al.alert_type === "quota_exhausted" ||
                  al.alert_type === "quota_request") &&
                  al.institute_id && (
                    <button
                      type="button"
                      onClick={() => {
                        const found = institutes.find((i) => i.id === al.institute_id);
                        if (found) openQuotaModal(found);
                      }}
                      className="px-3 min-h-[44px] bg-deep hover:bg-surface-2 border border-light/20 rounded-md text-xs font-medium text-light"
                    >
                      Adjust Limit
                    </button>
                  )}
                <button
                  type="button"
                  onClick={() => handleResolveAlert(al.id, false)}
                  className="px-3 min-h-[44px] bg-deep hover:bg-surface-2 border border-light/20 rounded-md text-xs font-medium text-light"
                >
                  Resolve
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
