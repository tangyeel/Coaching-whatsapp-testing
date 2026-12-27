"use client";

import { AlertCircle, RefreshCw } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import HoldToConfirm from "@/components/ui/HoldToConfirm";
import { BRAND_FACTS } from "@/lib/content";

export default function AdminOperatorTab({
  operatorNumbers,
  operatorForm,
  setOperatorForm,
  loadingOperator,
  savingOperator,
  removingOperatorId,
  operatorWarning,
  onReload,
  onAddNumber,
  onRemoveNumber,
  formatTimestamp,
}) {
  return (
    <section id="admin-tabpanel-operator" className="space-y-4">
      <PageHeader
        eyebrow="Operator bot"
        title="Operator WhatsApp bot"
        sentence={`Verified numbers get a menu-driven status and metrics bot on the shared ${BRAND_FACTS.name} number.`}
        actions={
          <button
            type="button"
            onClick={onReload}
            disabled={loadingOperator}
            className="btn-secondary"
          >
            <RefreshCw
              className={`h-4 w-4 ${loadingOperator ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>Reload</span>
          </button>
        }
      />

      {operatorWarning && (
        <div className="p-3 bg-surface-2 border border-light-muted/25 rounded-lg text-xs text-light-muted flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{operatorWarning}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="panel p-4 sm:p-5 space-y-3">
          <div>
            <h3 className="font-medium text-sm text-light">Verified numbers</h3>
            <p className="text-xs text-light-muted">
              Only these numbers can reach the admin bot. Other numbers keep the parent help reply.
            </p>
          </div>
          <form onSubmit={onAddNumber} className="space-y-3">
            <div>
              <label htmlFor="operator-phone" className="block text-xs font-medium text-light mb-1">
                Phone number
              </label>
              <input
                id="operator-phone"
                type="tel"
                inputMode="tel"
                placeholder="9876543210 or +91 98765 43210"
                value={operatorForm.phone}
                onChange={(e) => setOperatorForm({ ...operatorForm, phone: e.target.value })}
                className="field w-full"
              />
            </div>
            <div>
              <label htmlFor="operator-label" className="block text-xs font-medium text-light mb-1">
                Name (optional)
              </label>
              <input
                id="operator-label"
                type="text"
                placeholder="Founder, support, etc."
                value={operatorForm.label}
                onChange={(e) => setOperatorForm({ ...operatorForm, label: e.target.value })}
                className="field w-full"
              />
            </div>
            <button
              type="submit"
              disabled={savingOperator}
              className="w-full min-h-[44px] btn-solid rounded-lg text-xs font-medium disabled:opacity-50"
            >
              {savingOperator ? "Adding..." : "Add number"}
            </button>
          </form>
        </div>

        <div className="panel p-4 sm:p-5 space-y-2">
          <h3 className="font-medium text-sm text-light">Bot menu</h3>
          <p className="text-xs text-light-muted">
            Text the shared number from a verified phone. Reply with a number or keyword.
          </p>
          <ul className="text-xs text-light space-y-1.5">
            <li>
              <span className="tnum font-semibold">1 STATUS</span>: API status, webhook secrets,
              cron heartbeats, open alerts
            </li>
            <li>
              <span className="tnum font-semibold">2 METRICS</span>: client totals, students,
              credits used this year
            </li>
            <li>
              <span className="tnum font-semibold">3 CLIENTS</span>: every client with plan and
              quota usage
            </li>
            <li>
              <span className="tnum font-semibold">4 QUOTA</span>: clients near or over limit,
              paused or suspended
            </li>
            <li>
              <span className="tnum font-semibold">5 MESSAGES</span>: monthly sends, jobs, today
              count, estimated cost
            </li>
            <li>
              <span className="tnum font-semibold">6 HELP</span>: show the menu again
            </li>
          </ul>
        </div>
      </div>

      <div className="panel overflow-hidden">
        <div className="px-4 py-3 border-b border-light/10 bg-surface-2/60 flex items-center justify-between">
          <span className="text-xs font-semibold text-light">Verified list</span>
          <span className="text-xs tnum text-light-muted">{operatorNumbers.length} numbers</span>
        </div>
        {loadingOperator && operatorNumbers.length === 0 ? (
          <div className="p-8 text-center text-xs text-light-muted">
            Loading verified numbers...
          </div>
        ) : operatorNumbers.length === 0 ? (
          <div className="p-8 text-center text-xs text-light-muted">
            No verified numbers yet. Add one above to enable the admin bot on WhatsApp.
          </div>
        ) : (
          <div className="divide-y divide-light/10">
            {operatorNumbers.map((entry) => (
              <div
                key={entry.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-surface-2/60"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="tnum text-sm text-light">+91 {entry.phone}</span>
                    {entry.label && (
                      <span className="px-2 py-0.5 rounded-md bg-surface-2 border border-light/10 text-[11px] font-medium text-light">
                        {entry.label}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-light-muted mt-1">
                    Added {formatTimestamp(entry.created_at)}
                  </div>
                </div>
                <HoldToConfirm
                  onConfirm={() => onRemoveNumber(entry)}
                  disabled={removingOperatorId === entry.id}
                  className="shrink-0 px-3 text-xs"
                >
                  {removingOperatorId === entry.id ? "Removing..." : "Hold to remove"}
                </HoldToConfirm>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
