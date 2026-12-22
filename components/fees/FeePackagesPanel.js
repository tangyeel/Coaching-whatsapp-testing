"use client";
import { formatCurrency } from "@/lib/utils";
import { PACKAGE_PERIOD_SHORT_LABELS } from "@/lib/feePackages.mjs";
import { INPUT_CLASS, SELECT_CLASS } from "@/lib/uiClasses.mjs";

/**
 * Saved price list shared by invoices and enrollment. Presentational only: the
 * dashboard owns fetching and saving, so a copy or layout fix here cannot break
 * the fee data flow.
 */
export default function FeePackagesPanel({
  packages = [],
  form,
  onFormChange,
  onSubmit,
  onToggle,
  saving = false,
  error = "",
  gstActive = false,
  gstRate = 0,
}) {
  const activeCount = packages.filter((pkg) => pkg.is_active).length;

  return (
    <div className="panel p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold uppercase tracking-[0.08em] text-light">Fee packages</h3>
          <p className="mt-1 text-[13px] leading-relaxed text-light-muted">
            Save a price once, then apply it to one student or a whole batch. A student can still carry a custom amount instead.
          </p>
        </div>
        <span className="text-xs text-light-muted">{activeCount} active</span>
      </div>

      {packages.length > 0 && (
        <div className="divide-y divide-light/10 border border-light/10 rounded-md">
          {packages.map((pkg) => (
            <div key={pkg.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
              <div className="min-w-0">
                <span className={`font-semibold ${pkg.is_active ? "text-light" : "text-light-subtle line-through"}`}>
                  {pkg.name}
                </span>
                <span className="text-light-muted"> · {PACKAGE_PERIOD_SHORT_LABELS[pkg.period] || pkg.period}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="tnum tnum font-semibold text-light">{formatCurrency(pkg.amount_paise)}</span>
                <button
                  type="button"
                  onClick={() => onToggle(pkg)}
                  className="min-h-[44px] px-2.5 rounded-md border border-light/10 bg-deep text-[11px] font-semibold text-light"
                >
                  {pkg.is_active ? "Deactivate" : "Reactivate"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <form onSubmit={onSubmit} className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
        <div className="sm:col-span-2">
          <label htmlFor="package-name" className="mb-1.5 block text-xs font-medium text-light-muted">
            Package name
          </label>
          <input
            id="package-name"
            type="text"
            required
            value={form.name}
            onChange={(e) => onFormChange({ ...form, name: e.target.value })}
            placeholder="Class 10 Science - Monthly"
            className={INPUT_CLASS}
          />
        </div>
        <div>
          <label htmlFor="package-amount" className="mb-1.5 block text-xs font-medium text-light-muted">
            Amount (₹)
          </label>
          <input
            id="package-amount"
            type="number"
            min="1"
            step="0.01"
            required
            value={form.amount}
            onChange={(e) => onFormChange({ ...form, amount: e.target.value })}
            className={`${INPUT_CLASS} tnum tnum`}
          />
        </div>
        <div>
          <label htmlFor="package-period" className="mb-1.5 block text-xs font-medium text-light-muted">
            Billing period
          </label>
          <select
            id="package-period"
            value={form.period}
            onChange={(e) => onFormChange({ ...form, period: e.target.value })}
            className={`w-full ${SELECT_CLASS}`}
          >
            {Object.entries(PACKAGE_PERIOD_SHORT_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-4 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-light-muted">
            {gstActive
              ? `Invoices add GST at ${gstRate}% on top of this amount.`
              : "No GSTIN is set, so invoices print no tax line."}
          </span>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-4 btn-solid rounded-lg text-xs font-semibold disabled:opacity-50"
          >
            {saving ? "Saving..." : "Add package"}
          </button>
        </div>
        {error && <p className="sm:col-span-4 text-[11px] text-danger">{error}</p>}
      </form>
    </div>
  );
}
