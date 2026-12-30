"use client";
import { Plus, AlertCircle, CheckCircle2, Check, RefreshCw, Phone, Mail } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";

export default function DemoRequests({
  fetchDemoRequests, loadingDemos, setDemoForm, EMPTY_DEMO_FORM,
  setShowLogDemoModal, demoWarning, demoRequests, DEMO_STATUS_META,
  handleCopyText, formatTimestamp, handleUpdateDemoStatus, onboardingLeadId,
  handleOneClickOnboard, handleConvertDemoToOnboard,
}) {
  return (
    <section
      id="admin-tabpanel-demos"
      className="space-y-4"
    >
      <PageHeader
        eyebrow="Institute enquiries"
        title="Enquiry queue"
        sentence="Inbound institute enquiries sent to your Telegram and email. Onboard any verified centre in one click."
        actions={
          <>
            <button
              type="button"
              onClick={fetchDemoRequests}
              disabled={loadingDemos}
              className="btn-secondary"
            >
              <RefreshCw className={`h-4 w-4 ${loadingDemos ? "animate-spin" : ""}`} aria-hidden="true" />
              <span>Reload</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setDemoForm(EMPTY_DEMO_FORM);
                setShowLogDemoModal(true);
              }}
              className="btn-primary"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Log enquiry</span>
            </button>
          </>
        }
      />

      {demoWarning && (
        <div className="p-3 bg-surface-2 border border-light-muted/25 rounded-lg text-xs text-light-muted flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>Enquiry queue notice: {demoWarning}</span>
        </div>
      )}

      <div className="panel overflow-hidden">
        {loadingDemos && demoRequests.length === 0 ? (
          <div className="p-8 text-center text-xs text-light-muted">Loading enquiries...</div>
        ) : demoRequests.length === 0 ? (
          <div className="p-8 text-center text-xs text-light-muted">
            No institute enquiries yet. Use &quot;Log enquiry&quot; or wait for inbound submissions from the enquiry form.
          </div>
        ) : (
          <div className="divide-y divide-light/10">
            {demoRequests.map((lead) => {
              const meta = DEMO_STATUS_META[lead.status] || DEMO_STATUS_META.new;
              return (
                <div
                  key={lead.id}
                  className={`p-4 border-l-[3px] ${meta.accent} flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-surface-2/60`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-sm text-light">
                        {lead.institute_name}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase border ${meta.badge}`}
                      >
                        {meta.label}
                      </span>
                      {lead.student_count_estimate && (
                        <span className="px-2 py-0.5 rounded-md bg-surface-2 border border-light/10 text-[11px] tnum text-light-muted tnum">
                          {lead.student_count_estimate} students
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-light-muted">
                      <span className="font-medium text-light">{lead.contact_name}</span>
                      <button
                        type="button"
                        onClick={() => handleCopyText(lead.contact_phone, "phone")}
                        className="min-h-[44px] inline-flex items-center gap-1 tnum hover:text-light"
                      >
                        <Phone className="w-3 h-3" />
                        <span>{lead.contact_phone}</span>
                      </button>
                      {lead.contact_email && (
                        <button
                          type="button"
                          onClick={() => handleCopyText(lead.contact_email, "email")}
                          className="min-h-[44px] inline-flex items-center gap-1 tnum hover:text-light"
                        >
                          <Mail className="w-3 h-3" />
                          <span>{lead.contact_email}</span>
                        </button>
                      )}
                      <span className="tnum text-[11px] text-light-subtle tnum">
                        {formatTimestamp(lead.created_at)}
                      </span>
                    </div>

                    {lead.notes && (
                      <p className="text-xs text-light-muted bg-deep border border-light/10 rounded px-2.5 py-1.5 mt-1">
                        {lead.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      aria-label={`Status for ${lead.institute_name}`}
                      value={lead.status || "new"}
                      onChange={(e) => handleUpdateDemoStatus(lead, e.target.value)}
                      className="field sm:w-auto"
                    >
                      <option value="new">New</option>
                      <option value="contacted">Contacted</option>
                      <option value="converted">Converted</option>
                      <option value="archived">Archived</option>
                    </select>

                    {lead.status === "converted" ? (
                      <span className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-accent/25 bg-accent-soft px-3 text-xs font-semibold text-accent">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Onboarded</span>
                      </span>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={onboardingLeadId === lead.id}
                          onClick={() => handleOneClickOnboard(lead)}
                          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md bg-accent px-3.5 text-xs font-bold text-deep hover:bg-accent-hover disabled:opacity-60"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {onboardingLeadId === lead.id ? "Onboarding..." : "1-Click Onboard"}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleConvertDemoToOnboard(lead)}
                          className="px-3 min-h-[44px] bg-surface-2 hover:bg-light/10 text-light border border-light/15 rounded-md text-xs font-medium"
                        >
                          Customize
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
