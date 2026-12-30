"use client";
import { formatDate, getContrastInk, normalizePhone } from "@/lib/utils";
import { toast } from "@/components/Toast";
import { BRAND_FACTS } from "@/lib/content";
import { inferSenderMode } from "@/lib/senderMode.mjs";
import { resolveEffectiveLimit, getEffectiveUsedForCurrentMonth } from "@/lib/quota.mjs";
import { Plus, Search, KeyRound, Sliders, X, Copy, Check, AlertTriangle, IndianRupee, RefreshCw, Phone, MessageCircle, Link2, MoreHorizontal, Eye } from "lucide-react";
import LedgerStrip from "@/components/portal/LedgerStrip";
import PageHeader from "@/components/ui/PageHeader";
import OriginMenu from "@/components/ui/OriginMenu";

export default function TenantDirectory({
  fetchInstitutes, fetchAnalytics, fetchDemoRequests, fetchAuditLogs,
  auditInstituteFilter, fetchPayments, paymentInstituteFilter, fetchAlerts,
  fetchOperatorNumbers, setOnboardForm, emptyOnboardForm, setOnboardError,
  setShowOnboardModal, activeTenants, totalTenants, messagesThisMonth,
  messagesPrevMonth, msgGrowth, unresolvedAlertsCount, newDemoCount,
  totalPlatformStudents, setActiveTab, search, setSearch,
  tierFilter, setTierFilter, TENANT_FILTERS, statusFilter,
  setStatusFilter, filteredInstitutes, institutes, copiedId,
  handleCopyLoginLink, handleGenerateInviteLink, generatingInviteId, openProviderModal,
  openQuotaModal, setInspectInst, openContactModal, openPaymentModal,
  quickRenewingId, handleQuickRenew, openRenewalWhatsApp, setSuspendModalInst,
  setPurgeModalInst, setPurgeConfirmSlug,
}) {
  return (
    <section
      id="admin-tabpanel-tenants"
      className="space-y-5"
    >
      <PageHeader
        eyebrow="Global operator"
        title="Tenants"
        sentence="Every institute, plan, quota, and sender on the platform."
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                fetchInstitutes();
                fetchAnalytics();
                fetchDemoRequests();
                fetchAuditLogs(auditInstituteFilter);
                fetchPayments(paymentInstituteFilter);
                fetchAlerts();
                fetchOperatorNumbers();
                toast.info("Platform data refreshed");
              }}
              className="btn-secondary"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOnboardForm(emptyOnboardForm());
                setOnboardError("");
                setShowOnboardModal(true);
              }}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-md bg-light px-5 text-sm font-semibold text-deep hover:bg-light/90"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Onboard institute</span>
            </button>
          </>
        }
      />

      <section aria-label="Platform ledger" className="space-y-3">
        <LedgerStrip
          items={[
            {
              label: "Active tenants",
              value: activeTenants.toLocaleString("en-IN"),
              hint: `of ${totalTenants} institutes`,
            },
            {
              label: "Messages this month",
              value: messagesThisMonth.toLocaleString("en-IN"),
              hint:
                messagesPrevMonth > 0
                  ? `${msgGrowth > 0 ? "+" : ""}${msgGrowth}% vs last month`
                  : "No last-month data yet",
            },
            {
              label: "Unresolved alerts",
              value: unresolvedAlertsCount.toLocaleString("en-IN"),
              tone: unresolvedAlertsCount > 0 ? "danger" : undefined,
              hint: unresolvedAlertsCount > 0 ? "Needs review" : "All clear",
            },
            {
              label: "New enquiries",
              value: newDemoCount.toLocaleString("en-IN"),
              hint: `${totalPlatformStudents.toLocaleString("en-IN")} students platform wide`,
            },
          ]}
        />
        <div className="flex flex-wrap gap-2">
          {[
            { label: "Review alerts", tab: "alerts" },
            { label: "Enquiries", tab: "demos" },
            { label: "Payments", tab: "payments" },
          ].map((link) => (
            <button
              key={link.tab}
              type="button"
              onClick={() => setActiveTab(link.tab)}
              className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-light/15 bg-surface-1 px-4 text-[13px] font-medium text-light-muted hover:bg-surface-2 hover:text-light"
            >
              {link.label}
            </button>
          ))}
        </div>
      </section>

      {/* Search + Status/Tier Filter Toolbar */}
      <div className="panel flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:max-w-sm">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-light-muted"
              aria-hidden="true"
            />
            <input
              type="text"
              aria-label="Filter institutes by name, slug, or admin email"
              placeholder="Filter by name, slug, or admin email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="field !pl-10"
            />
          </div>

          <select
            aria-label="Filter by plan tier"
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value)}
            className="field sm:w-40"
          >
            <option value="all">All tiers</option>
            <option value="starter">Starter</option>
            <option value="growth">Growth</option>
            <option value="pro">Pro</option>
            <option value="enterprise">Enterprise (legacy)</option>
            <option value="custom">Custom</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {TENANT_FILTERS.map((f) => {
            const active = statusFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`min-h-[44px] rounded-full border px-3.5 text-[13px] font-semibold ${
                  active
                    ? "border-accent bg-accent text-deep"
                    : "border-light/15 bg-surface-1 text-light-muted hover:border-light/30 hover:text-light"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Desktop Hairline Ledger Table */}
      <div className="hidden md:block">
        <div className="overflow-x-auto border-y border-light/10">
          <table className="w-full min-w-[1140px] table-fixed border-collapse text-left">
            <colgroup>
              <col className="w-[220px]" />
              <col className="w-[240px]" />
              <col className="w-[230px]" />
              <col className="w-[170px]" />
              <col className="w-[110px]" />
              <col className="w-[130px]" />
            </colgroup>
            <thead className="border-b border-light/10 text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
              <tr>
                <th className="px-3 py-3.5 font-semibold">Institute &amp; slug</th>
                <th className="px-3 py-3.5 font-semibold">Director &amp; access</th>
                <th className="px-3 py-3.5 font-semibold">Plan &amp; yearly credits</th>
                <th className="px-3 py-3.5 font-semibold">WhatsApp API</th>
                <th className="px-3 py-3.5 text-center font-semibold">Status</th>
                <th className="px-3 py-3.5 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light/10 text-sm">
              {filteredInstitutes.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-[13px] text-light-muted">
                    {institutes.length === 0
                      ? 'No institutes registered yet. Click "Onboard Institute" to provision the first tenant.'
                      : "No institutes match the current search or filter."}
                  </td>
                </tr>
              ) : (
                filteredInstitutes.map((inst) => {
                  const hasGupshup = Boolean(
                    inst.gupshup_api_key && inst.gupshup_app_name && (inst.gupshup_source_number || inst.phone_number_id)
                  );
                  const hasMeta = Boolean(inst.whatsapp_token && inst.phone_number_id);
                  const senderMode = inferSenderMode(inst);
                  const hasWhatsApp = senderMode === "shared" || hasGupshup || hasMeta;
                  const activeProviderLabel =
                    senderMode === "shared"
                      ? BRAND_FACTS.name
                      : hasGupshup
                      ? "Own: Gupshup"
                      : hasMeta
                      ? "Own: Meta"
                      : "Needs setup";
                  const adminProfile = inst.profiles?.find((p) => p.role === "institute_admin");
                  const studentCount = inst.studentCount ?? (inst.students_count?.[0]?.count || 0);
                  const batchCount = inst.batchCount ?? (inst.batches_count?.[0]?.count || 0);

                  const effectiveLimit =
                    inst.effectiveLimit ?? resolveEffectiveLimit(inst);
                  const used = getEffectiveUsedForCurrentMonth(inst);
                  const leftover = inst.remaining ?? Math.max(0, effectiveLimit - used);
                  const usagePct =
                    effectiveLimit > 0 ? Math.min(100, Math.round((used / effectiveLimit) * 100)) : 100;

                  const barColor =
                    usagePct >= 100
                      ? "bg-danger"
                      : usagePct >= 80
                      ? "bg-light-muted"
                      : "bg-accent";

                  const isCopied = copiedId === inst.id;

                  return (
                    <tr key={inst.id} className="hover:bg-surface-2/70">
                      <td className="px-3 py-4 align-middle">
                        <div className="flex items-center gap-2.5">
                          {inst.logo_url ? (
                            <img
                              src={inst.logo_url}
                              alt={`${inst.name || "Institute"} logo`}
                              className="h-9 w-9 shrink-0 rounded-md border border-light/10 bg-deep object-contain p-0.5"
                            />
                          ) : (
                            <div
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-light/15 text-sm font-extrabold"
                              style={{
                                backgroundColor: inst.banner_color || "#21CF44",
                                color: getContrastInk(inst.banner_color || "#21CF44"),
                              }}
                            >
                              {inst.name?.[0] || "I"}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="max-w-[240px] truncate text-[15px] font-semibold leading-snug text-light">
                              {inst.name}
                            </div>
                            <div className="tnum mt-0.5 truncate text-xs text-light-muted">
                              {inst.slug}
                            </div>
                            <div className="tnum text-xs text-light-muted">
                              {batchCount} batches · {studentCount} students
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-4 align-middle">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="tnum min-w-0 flex-1 truncate text-[13px] text-light"
                            title={inst.contact_email || adminProfile?.email || "Unassigned"}
                          >
                            {inst.contact_email || adminProfile?.email || "Unassigned"}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyLoginLink(inst)}
                            title="Copy Portal Login URL"
                            aria-label={`Copy Portal Login URL for ${inst.name}`}
                            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-md text-light-muted hover:bg-surface-2 hover:text-light"
                          >
                            {isCopied ? (
                              <Check className="w-3.5 h-3.5 text-light" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleGenerateInviteLink(inst, false)}
                            disabled={generatingInviteId === inst.id}
                            title="Generate & Copy 1-Click Admin Password Setup Link"
                            aria-label={`Generate setup invite link for ${inst.name}`}
                            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-md text-accent hover:bg-accent-soft disabled:opacity-50"
                          >
                            <Link2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-light-muted">
                          {inst.contact_person && (
                            <span className="text-light font-medium">{inst.contact_person}</span>
                          )}
                          {(inst.contact_whatsapp || inst.contact_phone) && (
                            <a
                              href={`https://wa.me/${normalizePhone(inst.contact_whatsapp || inst.contact_phone)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="tnum text-light hover:underline inline-flex items-center gap-0.5"
                              title="Message contact on WhatsApp"
                            >
                              <MessageCircle className="w-3 h-3" />
                              {inst.contact_whatsapp || inst.contact_phone}
                            </a>
                          )}
                          {!inst.contact_whatsapp && !inst.contact_phone && (
                            <span className="text-light-subtle tnum">
                              Since {formatDate(inst.created_at)}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="min-w-[230px] px-3 py-4 align-middle">
                        <div className="mb-1.5 flex items-center justify-between gap-3">
                          <span className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-semibold capitalize text-light">
                              {inst.plan_tier || "starter"}
                            </span>
                            {inst.msg_limit_override !== null &&
                              inst.msg_limit_override !== undefined && (
                                <span className="text-xs text-light-muted">(Custom)</span>
                              )}
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                                inst.billing_status === "stopped" || inst.billing_status === "paused"
                                  ? "border-danger/25 bg-danger-soft text-danger"
                                  : inst.billing_status === "trial" || inst.auto_renew === false
                                  ? "border-light/15 bg-surface-2 text-light-muted"
                                  : "border-accent/25 bg-accent-soft text-accent"
                              }`}
                            >
                              {inst.billing_status === "stopped"
                                ? "Stopped"
                                : inst.billing_status === "paused"
                                ? "Paused"
                                : inst.billing_status === "trial"
                                ? "Trial"
                                : inst.auto_renew === false
                                ? "Manual"
                                : "Auto-Renew"}
                            </span>
                          </span>
                        </div>
                        {effectiveLimit > 0 ? (
                          <>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-3">
                              <div
                                className={`h-full w-full origin-left transition-transform duration-150 ${barColor}`}
                                style={{
                                  transform: `scaleX(${Math.max(0, Math.min(1, usagePct / 100))})`,
                                }}
                              />
                            </div>
                            <div className="tnum mt-1.5 flex items-center justify-between gap-3 text-xs text-light-muted">
                              <span>
                                <strong className="font-semibold text-light">
                                  {used.toLocaleString("en-IN")}
                                </strong>{" "}
                                / {effectiveLimit.toLocaleString("en-IN")} used
                              </span>
                              <span>{leftover.toLocaleString("en-IN")} left</span>
                            </div>
                          </>
                        ) : (
                          <div className="text-xs font-medium text-danger">
                            Outbound paused (limit 0)
                          </div>
                        )}
                        {inst.current_period_end && (
                          <div className="tnum mt-1 text-xs text-light-muted">
                            Renews {formatDate(inst.current_period_end)}
                          </div>
                        )}
                      </td>

                      <td className="px-3 py-4 align-middle">
                        <button
                          type="button"
                          onClick={() => openProviderModal(inst)}
                          title="Configure Gupshup / Meta WhatsApp Gateway"
                          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-md border px-2.5 text-xs font-semibold ${
                            hasWhatsApp
                              ? "border-accent/20 bg-accent-soft text-light hover:border-accent/40"
                              : "border-light/15 bg-surface-2 text-light-muted hover:border-light/30 hover:text-light"
                          }`}
                        >
                          <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{activeProviderLabel}</span>
                        </button>
                        <div className="tnum mt-1 max-w-[140px] truncate text-xs text-light-muted">
                          {senderMode === "shared"
                            ? "shared number"
                            : inst.gupshup_app_name || inst.phone_number_id || "not set"}
                        </div>
                      </td>

                      <td className="px-3 py-4 text-center align-middle">
                        <div className="inline-flex flex-col items-center gap-1.5">
                          <span
                            className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold uppercase ${
                              inst.is_active
                                ? "border-accent/25 bg-accent-soft text-accent"
                                : "border-danger/25 bg-danger-soft text-danger"
                            }`}
                          >
                            {inst.is_active ? "Active" : "Suspended"}
                          </span>
                          {inst.isDormant && inst.is_active && (
                            <span className="inline-block px-1.5 py-0.5 rounded text-[11px] font-medium bg-surface-2 text-light-muted border border-light-muted/20">
                              Dormant
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-3 py-4 text-right align-middle">
                        <OriginMenu
                          label={`Actions for ${inst.name}`}
                          align="end"
                          items={[
                            {
                              label: "Plan and quota",
                              icon: Sliders,
                              onSelect: () => openQuotaModal(inst),
                            },
                            {
                              label: "Inspect (read-only)",
                              icon: Eye,
                              onSelect: () => setInspectInst(inst),
                            },
                            {
                              label: "Contact details",
                              icon: Phone,
                              onSelect: () => openContactModal(inst),
                            },
                            {
                              label: "Record payment",
                              icon: IndianRupee,
                              onSelect: () => openPaymentModal(inst),
                            },
                            {
                              label:
                                quickRenewingId === inst.id
                                  ? "Renewing..."
                                  : "Quick renew 1 yr",
                              icon: RefreshCw,
                              onSelect: () => handleQuickRenew(inst),
                            },
                            {
                              label: "WhatsApp reminder",
                              icon: MessageCircle,
                              onSelect: () => openRenewalWhatsApp(inst),
                            },
                            {
                              label: inst.is_active ? "Suspend institute" : "Reactivate institute",
                              icon: AlertTriangle,
                              danger: inst.is_active,
                              separatorBefore: true,
                              onSelect: () => setSuspendModalInst(inst),
                            },
                            {
                              label: "Permanently purge",
                              icon: X,
                              danger: true,
                              onSelect: () => {
                                setPurgeModalInst(inst);
                                setPurgeConfirmSlug("");
                              },
                            },
                          ]}
                          trigger={
                            <button
                              type="button"
                              aria-label={`Actions for ${inst.name}`}
                              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-light/15 bg-surface-1 px-3 text-[13px] font-semibold text-light hover:bg-surface-2"
                            >
                              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                              <span>Actions</span>
                            </button>
                          }
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Narrow Viewport Stacked Card Fallback (390px) */}
      <div className="md:hidden space-y-2.5">
        {filteredInstitutes.length === 0 ? (
          <div className="panel p-6 text-center text-xs text-light-muted">
            {institutes.length === 0
              ? 'No institutes registered yet. Tap "Onboard Institute" to provision one.'
              : "No institutes match the current search or filter."}
          </div>
        ) : (
          filteredInstitutes.map((inst) => {
            const hasGupshup = Boolean(
              inst.gupshup_api_key && inst.gupshup_app_name && (inst.gupshup_source_number || inst.phone_number_id)
            );
            const hasMeta = Boolean(inst.whatsapp_token && inst.phone_number_id);
            const senderMode = inferSenderMode(inst);
            const hasWhatsApp = senderMode === "shared" || hasGupshup || hasMeta;
            const adminProfile = inst.profiles?.find((p) => p.role === "institute_admin");
            const studentCount = inst.studentCount ?? (inst.students_count?.[0]?.count || 0);
            const batchCount = inst.batchCount ?? (inst.batches_count?.[0]?.count || 0);
            const effectiveLimit =
              inst.effectiveLimit ?? resolveEffectiveLimit(inst);
            const used = getEffectiveUsedForCurrentMonth(inst);
            const leftover = inst.remaining ?? Math.max(0, effectiveLimit - used);
            const usagePct =
              effectiveLimit > 0 ? Math.min(100, Math.round((used / effectiveLimit) * 100)) : 100;
            const barColor =
              usagePct >= 100
                ? "bg-danger"
                : usagePct >= 80
                ? "bg-light-muted"
                : "bg-accent";

            return (
              <div
                key={inst.id}
                className={`bg-surface-1 border border-light/10 border-l-[3px] rounded-[10px] p-4 space-y-3 ${
                  inst.is_active ? "border-l-accent" : "border-l-danger"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium text-light text-sm truncate">{inst.name}</div>
                    <div className="text-[11px] tnum text-light-muted mt-0.5">
                      {inst.slug} · {batchCount}b · {studentCount}s
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span
                      className={`shrink-0 px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase border ${
                        inst.is_active
                          ? "bg-accent-soft text-light border-accent/20"
                          : "bg-danger-soft text-danger border-danger/20"
                      }`}
                    >
                      {inst.is_active ? "Active" : "Suspended"}
                    </span>
                    {inst.isDormant && inst.is_active && (
                      <span className="inline-block px-1.5 py-0.5 rounded text-[11px] font-medium bg-surface-2 text-light-muted border border-light-muted/20">
                        Dormant
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs bg-deep border border-light/10 rounded-md px-2.5 py-2">
                  <span className="tnum text-light truncate">
                    {adminProfile?.email || "Unassigned"}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyLoginLink(inst)}
                    className="min-h-[44px] min-w-[44px] px-2 text-xs font-medium text-light shrink-0 inline-flex items-center justify-center gap-1"
                  >
                    {copiedId === inst.id ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Link</span>
                      </>
                    )}
                  </button>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="capitalize font-medium text-light">
                      {inst.plan_tier || "starter"} tier
                    </span>
                    <span className="tnum text-[11px] text-light-muted tnum">
                      {used.toLocaleString("en-IN")} /{" "}
                      {effectiveLimit === 0 ? "0 (Paused)" : effectiveLimit.toLocaleString("en-IN")}
                    </span>
                  </div>
                  {effectiveLimit > 0 && (
                    <div className="w-full bg-surface-2 rounded-full h-1.5 overflow-hidden border border-light/10">
                      <div
                        className={`h-full w-full origin-left ${barColor}`}
                        style={{
                          transform: `scaleX(${Math.max(0, Math.min(1, usagePct / 100))})`,
                        }}
                      />
                    </div>
                  )}
                  <div className="flex items-center justify-between text-[11px] text-light-muted mt-1 tnum">
                    <span>
                      Leftover: <strong className="text-light">{leftover.toLocaleString("en-IN")}</strong>
                      {inst.current_period_end
                        ? ` · Renews ${formatDate(inst.current_period_end)}`
                        : ""}
                    </span>
                    <span>
                      {inst.billing_status === "stopped"
                        ? "Stopped"
                        : inst.billing_status === "paused"
                        ? "Paused"
                        : inst.billing_status === "trial"
                        ? inst.trial_ends_at
                          ? `Trial ends ${formatDate(inst.trial_ends_at)}`
                          : "Trial"
                        : inst.auto_renew === false
                        ? "Manual"
                        : "Auto-Renew"}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => openQuotaModal(inst)}
                    className="min-h-[44px] px-2 rounded-md text-xs font-medium bg-deep border border-light/20 text-light inline-flex items-center justify-center gap-1"
                  >
                    <Sliders className="w-3 h-3" />
                    <span>Plan &amp; Cycle</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openContactModal(inst)}
                    className="min-h-[44px] px-2 rounded-md text-xs font-medium bg-deep border border-light/20 text-light inline-flex items-center justify-center gap-1"
                  >
                    <Phone className="w-3 h-3" />
                    <span>Contact</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openPaymentModal(inst)}
                    className="min-h-[44px] px-2 rounded-md text-xs font-medium bg-accent-soft text-light border border-accent/20 inline-flex items-center justify-center gap-1"
                  >
                    <IndianRupee className="w-3 h-3" />
                    <span>Pay</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleQuickRenew(inst)}
                    disabled={quickRenewingId === inst.id}
                    className="min-h-[44px] px-2 rounded-md text-xs font-medium bg-accent/15 text-accent border border-accent/30 inline-flex items-center justify-center gap-1 disabled:opacity-50"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>{quickRenewingId === inst.id ? "..." : "Renew 1y"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openRenewalWhatsApp(inst)}
                    className="min-h-[44px] px-2 rounded-md text-xs font-medium bg-surface-2 text-light border border-light/15 inline-flex items-center justify-center gap-1"
                  >
                    <MessageCircle className="w-3 h-3" />
                    <span>WA Remind</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setInspectInst(inst)}
                    className="min-h-[44px] px-2 rounded-md text-xs font-medium bg-deep text-light border border-light/20 inline-flex items-center justify-center gap-1"
                  >
                    <Eye className="w-3 h-3 text-accent" />
                    <span>Inspect</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openProviderModal(inst)}
                    className={`min-h-[44px] px-2 rounded-md text-xs font-medium border inline-flex items-center justify-center gap-1 ${
                      hasWhatsApp
                        ? "bg-accent-soft text-light border-accent/20"
                        : "bg-surface-2 text-light-muted border-light-muted/20"
                    }`}
                  >
                    <KeyRound className="w-3 h-3" />
                    <span>
                      {senderMode === "shared"
                        ? BRAND_FACTS.name
                        : hasGupshup
                        ? "Gupshup"
                        : hasMeta
                        ? "Meta"
                        : "Creds"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleGenerateInviteLink(inst, false)}
                    disabled={generatingInviteId === inst.id}
                    className="min-h-[44px] px-2 rounded-md text-xs font-medium bg-deep border border-light/20 text-light inline-flex items-center justify-center gap-1 disabled:opacity-50"
                  >
                    <Link2 className="w-3 h-3" />
                    <span>Setup Link</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSuspendModalInst(inst)}
                    className={`min-h-[44px] px-2 rounded-md text-xs font-medium border ${
                      inst.is_active
                        ? "bg-danger-soft/70 text-danger border-danger/20"
                        : "bg-accent-soft text-light border-accent/20"
                    }`}
                  >
                    {inst.is_active ? "Suspend" : "Activate"}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
