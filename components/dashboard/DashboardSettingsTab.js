"use client";

import {
  AlertCircle,
  CheckCircle2,
  Download,
  Image as ImageIcon,
  KeyRound,
  MessageSquare,
  Palette,
  RefreshCw,
  RotateCcw,
  School,
  ShieldAlert,
  Sliders,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import ToggleSquash from "@/components/ui/ToggleSquash";
import { INPUT_CLASS } from "@/lib/uiClasses.mjs";
import { formatDate, getContrastInk } from "@/lib/utils";

export default function DashboardSettingsTab({
  institute,
  settingsForm,
  setSettingsForm,
  isSavingSettings,
  onSaveSettings,
  passwordForm,
  setPasswordForm,
  changingPassword,
  onChangePassword,
  restoringChecklist,
  onRestoreChecklist,
  feeAutopilot,
  isUpdatingAutopilot,
  onToggleAutopilot,
  bannerColor,
  setBannerColor,
  logoPreview,
  onLogoSelect,
  brandingSuccess,
  isSavingBranding,
  onSaveBranding,
  onOpenTemplateEditor,
  reverifyingWhatsApp,
  onReverifyWhatsApp,
  testPhone,
  setTestPhone,
  testingConnection,
  onTestWhatsApp,
  testResult,
  waTemplates,
  waTemplatesFetched,
  loadingWaTemplates,
  onFetchWaTemplates,
  auditLogs,
  loadingAudit,
  onFetchAuditLogs,
}) {
  return (
    <div className="space-y-6 fade-in">
      <PageHeader
        eyebrow="Settings"
        title="Settings"
        sentence="Manage campus particulars, 2-slot letterhead branding, fee autopilot, account security, and WhatsApp connectivity."
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Column 1: Basic Info & Automations */}
        <div className="space-y-6">
          {/* Card 1: Basic Info */}
          <div className="panel p-5 sm:p-6 space-y-4">
            <h3 className="text-xs font-semibold text-light uppercase tracking-wider flex items-center gap-2">
              <School className="w-4 h-4 text-light" />
              <span>Basic Campus Information</span>
            </h3>

            <form onSubmit={onSaveSettings} className="space-y-4">
              <div>
                <label
                  htmlFor="settings-institute-name"
                  className="block text-xs font-medium text-light-muted mb-1"
                >
                  Institute Display Name
                </label>
                <input
                  id="settings-institute-name"
                  type="text"
                  value={settingsForm.name}
                  onChange={(e) => setSettingsForm({ ...settingsForm, name: e.target.value })}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="settings-contact-phone"
                    className="block text-xs font-medium text-light-muted mb-1"
                  >
                    Contact Phone
                  </label>
                  <input
                    id="settings-contact-phone"
                    type="text"
                    value={settingsForm.contact_phone}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, contact_phone: e.target.value })
                    }
                    placeholder="+91 9876543210"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label
                    htmlFor="settings-campus-address"
                    className="block text-xs font-medium text-light-muted mb-1"
                  >
                    Campus Address
                  </label>
                  <input
                    id="settings-campus-address"
                    type="text"
                    value={settingsForm.address}
                    onChange={(e) => setSettingsForm({ ...settingsForm, address: e.target.value })}
                    placeholder="MG Road, City"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="settings-invoice-prefix"
                    className="block text-xs font-medium text-light-muted mb-1"
                  >
                    Invoice Prefix
                  </label>
                  <input
                    id="settings-invoice-prefix"
                    type="text"
                    value={settingsForm.invoice_prefix}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        invoice_prefix: e.target.value.toUpperCase(),
                      })
                    }
                    className={`${INPUT_CLASS} tnum`}
                  />
                </div>
                <div>
                  <label
                    htmlFor="settings-receipt-prefix"
                    className="block text-xs font-medium text-light-muted mb-1"
                  >
                    Receipt Prefix
                  </label>
                  <input
                    id="settings-receipt-prefix"
                    type="text"
                    value={settingsForm.receipt_prefix}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        receipt_prefix: e.target.value.toUpperCase(),
                      })
                    }
                    className={`${INPUT_CLASS} tnum`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="settings-gstin"
                    className="block text-xs font-medium text-light-muted mb-1"
                  >
                    GSTIN
                  </label>
                  <input
                    id="settings-gstin"
                    type="text"
                    maxLength={15}
                    value={settingsForm.gstin}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, gstin: e.target.value.toUpperCase() })
                    }
                    placeholder="27AABCU9603R1ZM"
                    className={`${INPUT_CLASS} tnum`}
                  />
                </div>
                <div>
                  <label
                    htmlFor="settings-gst-rate"
                    className="block text-xs font-medium text-light-muted mb-1"
                  >
                    GST Rate (%)
                  </label>
                  <input
                    id="settings-gst-rate"
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={settingsForm.gst_rate_percent}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, gst_rate_percent: e.target.value })
                    }
                    className={`${INPUT_CLASS} tnum`}
                  />
                </div>
              </div>
              <p className="text-[11px] text-light-muted leading-snug">
                Add a GSTIN and every invoice adds GST at this rate automatically. Leave it blank
                and invoices carry no tax line at all.
              </p>

              <button
                type="submit"
                disabled={isSavingSettings}
                className="w-full min-h-[44px] bg-light hover:bg-light/90 disabled:opacity-50 text-deep font-semibold rounded-md text-xs"
              >
                {isSavingSettings ? "Saving Info..." : "Save Campus Details"}
              </button>
            </form>
          </div>

          {/* Card: Account security & full data export */}
          <div className="panel p-5 sm:p-6 space-y-4">
            <h3 className="text-xs font-semibold text-light uppercase tracking-wider flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-light" />
              <span>Account &amp; Security</span>
            </h3>

            <form onSubmit={onChangePassword} className="space-y-3">
              <div>
                <label
                  htmlFor="settings-current-password"
                  className="block text-xs font-medium text-light-muted mb-1"
                >
                  Current Password
                </label>
                <input
                  id="settings-current-password"
                  type="password"
                  autoComplete="current-password"
                  value={passwordForm.current_password}
                  onChange={(e) =>
                    setPasswordForm({ ...passwordForm, current_password: e.target.value })
                  }
                  className={INPUT_CLASS}
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="settings-new-password"
                    className="block text-xs font-medium text-light-muted mb-1"
                  >
                    New Password
                  </label>
                  <input
                    id="settings-new-password"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    value={passwordForm.new_password}
                    onChange={(e) =>
                      setPasswordForm({ ...passwordForm, new_password: e.target.value })
                    }
                    className={INPUT_CLASS}
                    required
                  />
                </div>
                <div>
                  <label
                    htmlFor="settings-confirm-password"
                    className="block text-xs font-medium text-light-muted mb-1"
                  >
                    Confirm New Password
                  </label>
                  <input
                    id="settings-confirm-password"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    value={passwordForm.confirm_password}
                    onChange={(e) =>
                      setPasswordForm({ ...passwordForm, confirm_password: e.target.value })
                    }
                    className={INPUT_CLASS}
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={changingPassword}
                className="w-full min-h-[44px] bg-deep hover:bg-surface-2 text-light font-semibold rounded-md text-xs border border-light/20 disabled:opacity-50"
              >
                {changingPassword ? "Updating..." : "Update Password"}
              </button>

              <p className="text-[11px] text-light-subtle">
                Forgot it entirely? Sign out and use{" "}
                <a
                  href="/forgot-password"
                  className="underline font-medium text-light-muted hover:text-light"
                >
                  the reset link
                </a>{" "}
                on the login screen.
              </p>
            </form>

            <div className="border-t border-light/10 pt-4 space-y-2">
              <div className="text-xs font-semibold text-light">Full data export</div>
              <p className="text-[11px] text-light-muted leading-relaxed">
                One workbook with students, batches, staff, invoices, receipts, dispatch history and
                activity. Use it for an offline backup or when closing the account.
              </p>
              <a
                href="/api/institutes/export"
                download
                className="inline-flex items-center gap-1.5 px-3 min-h-[44px] bg-surface-1 hover:bg-surface-2 text-light text-xs font-semibold rounded-md border border-light/20"
              >
                <Download className="w-3.5 h-3.5 text-light" />
                <span>Download all institute data</span>
              </a>
            </div>
          </div>

          {/* Setup checklist recovery: dismissal is not permanent */}
          <div className="panel p-5 sm:p-6 space-y-3">
            <h3 className="text-xs font-semibold text-light uppercase tracking-wider flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-light" />
              <span>Setup Checklist</span>
            </h3>
            <p className="text-xs text-light-muted leading-relaxed">
              {institute?.onboarding_dismissed_at
                ? "The guided setup path is hidden. Bring it back to finish branding, WhatsApp verification, batches, students and invoicing."
                : "The guided setup path is currently visible on Overview."}
            </p>
            <button
              type="button"
              onClick={onRestoreChecklist}
              disabled={restoringChecklist}
              className="inline-flex items-center gap-1.5 px-3 min-h-[44px] bg-deep hover:bg-surface-2 text-light text-xs font-semibold rounded-md border border-light/20 disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5 text-light" />
              <span>{restoringChecklist ? "Restoring..." : "Show setup checklist"}</span>
            </button>
          </div>

          {/* Card 2: Automations (Fee Reminder Autopilot) */}
          <div className="panel p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-light" />
                <h3 className="text-xs font-semibold text-light uppercase tracking-wider">
                  Fee Reminder Autopilot
                </h3>
              </div>

              <ToggleSquash
                checked={feeAutopilot}
                onChange={onToggleAutopilot}
                disabled={isUpdatingAutopilot}
                label="Fee reminder autopilot"
              />
            </div>

            <p className="text-xs text-light-muted leading-relaxed">
              Automatically dispatches WhatsApp fee reminders to guardians{" "}
              <strong className="text-light">7 days before</strong>,{" "}
              <strong className="text-light">2 days before</strong>, and{" "}
              <strong className="text-light">on the due date</strong> at 12:00 PM IST.
            </p>

            <div className="p-3 bg-deep rounded-md border border-light/10 text-xs text-light-muted flex items-center gap-2">
              <CheckCircle2
                className={`w-4 h-4 shrink-0 ${feeAutopilot ? "text-light" : "text-light-subtle"}`}
              />
              <span>
                {feeAutopilot
                  ? "Autopilot Active: Scheduled daily at 12:00 PM IST."
                  : "Autopilot Paused: Manual 'Reminder' dispatch only."}
              </span>
            </div>
          </div>
        </div>

        {/* Column 2: 2-Slot White-Label Branding & WhatsApp Health */}
        <div className="space-y-6">
          {/* Card 3: 2-Slot White-Label Branding */}
          <div className="panel p-5 sm:p-6 space-y-4">
            <h3 className="text-xs font-semibold text-light uppercase tracking-wider flex items-center gap-2">
              <Palette className="w-4 h-4 text-light" />
              <span>2-Slot White-Label Stationery</span>
            </h3>
            <p className="text-xs text-light-muted leading-relaxed">
              Configure your official crest logo and primary accent ink. Both propagate
              automatically to A4 fee receipts, academic report cards, and your public admission
              page.
            </p>

            {/* Live Letterhead Preview */}
            <div className="p-3.5 bg-deep border border-light/10 rounded-md">
              <div className="text-[11px] uppercase tracking-[0.12em] text-light-subtle mb-2">
                Live Letterhead Preview
              </div>
              <div
                className="sheet-scope rounded border border-black/10 border-t-4 bg-white p-3.5 text-[#0B0F0F] flex items-center justify-between gap-3"
                style={{ borderTopColor: bannerColor }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {logoPreview ? (
                    <img
                      src={logoPreview}
                      alt={`${institute?.name || "Institute"} crest preview`}
                      className="h-9 w-9 object-contain rounded border border-black/10 bg-white p-0.5 shrink-0"
                    />
                  ) : (
                    <div
                      className="h-9 w-9 rounded flex items-center justify-center font-extrabold tracking-[-0.02em] text-base shrink-0"
                      style={{
                        backgroundColor: bannerColor,
                        color: getContrastInk(bannerColor),
                      }}
                    >
                      {(settingsForm.name || institute?.name || "I")[0].toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="truncate text-sm font-extrabold tracking-[-0.02em] text-[#0B0F0F]">
                      {settingsForm.name || institute?.name || "Your Institute Name"}
                    </div>
                    <div className="truncate text-[11px] text-[#4B5350]">
                      {settingsForm.address || "Campus Stationery Header"}
                    </div>
                  </div>
                </div>
                <span
                  className="shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em]"
                  style={{
                    backgroundColor: bannerColor,
                    color: getContrastInk(bannerColor),
                  }}
                >
                  Receipt
                </span>
              </div>
            </div>

            <form onSubmit={onSaveBranding} className="space-y-4">
              {/* Slot 1: Logo Dropzone & Preview */}
              <div>
                <label
                  htmlFor="logo-upload"
                  className="block text-xs font-medium text-light-muted mb-1.5"
                >
                  Slot 1: Institute Crest / Logo
                </label>
                <div className="flex items-center gap-4">
                  <div
                    className="w-16 h-16 rounded-md border-2 border-dashed flex items-center justify-center overflow-hidden bg-deep shrink-0"
                    style={{ borderColor: bannerColor }}
                  >
                    {logoPreview ? (
                      <img
                        src={logoPreview}
                        alt={`${institute?.name || "Institute"} logo preview`}
                        className="w-full h-full object-contain p-1"
                      />
                    ) : (
                      <ImageIcon className="w-6 h-6 text-light-subtle" />
                    )}
                  </div>

                  <div className="flex-1">
                    <input
                      type="file"
                      id="logo-upload"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={onLogoSelect}
                      className="hidden"
                    />
                    <label
                      htmlFor="logo-upload"
                      className="inline-flex items-center gap-1.5 px-3.5 min-h-[44px] bg-deep hover:bg-surface-2 text-light text-xs font-semibold rounded-md border border-light/20 cursor-pointer"
                    >
                      <UploadCloud className="w-3.5 h-3.5 text-light" />
                      <span>Select Logo Image</span>
                    </label>
                    <p className="text-[11px] text-light-subtle mt-1">
                      PNG, JPG, or WebP up to 512 KB
                    </p>
                  </div>
                </div>
              </div>

              {/* Slot 2: Brand Accent Color */}
              <div>
                <label
                  htmlFor="settings-banner-color-hex"
                  className="block text-xs font-medium text-light-muted mb-1.5"
                >
                  Slot 2: Primary Accent Ink
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="color"
                    aria-label="Pick primary accent color"
                    value={bannerColor}
                    onChange={(e) => setBannerColor(e.target.value)}
                    className="w-11 h-11 rounded-md bg-transparent border border-light/10 cursor-pointer p-0.5"
                  />
                  <input
                    id="settings-banner-color-hex"
                    type="text"
                    value={bannerColor}
                    onChange={(e) => setBannerColor(e.target.value)}
                    placeholder="#21CF44"
                    className="field !w-32 tnum uppercase"
                  />
                  <span className="text-xs text-light-muted">
                    Used on letterhead rules &amp; official badges
                  </span>
                </div>
              </div>

              {brandingSuccess && (
                <div className="p-3 bg-accent-soft border border-accent/20 rounded-md text-xs text-light flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{brandingSuccess}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isSavingBranding}
                className="w-full min-h-[44px] bg-light hover:bg-light/90 disabled:opacity-50 text-deep font-semibold rounded-md text-xs"
              >
                {isSavingBranding ? "Uploading & Applying..." : "Save Institute Branding"}
              </button>
            </form>
          </div>

          {/* Card 4: WhatsApp Connection Governance & Test Tool */}
          <div className="panel p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-light uppercase tracking-wider flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-light" />
                <span>WhatsApp Dispatch Service</span>
              </h3>
              <span className="text-[11px] px-2 py-0.5 rounded-md bg-accent-soft text-light font-semibold border border-accent/20">
                Managed Service
              </span>
            </div>

            <p className="text-xs text-light-muted leading-relaxed">
              Your dedicated WhatsApp Business channel, template approvals, and delivery routing
              are provisioned and managed for you automatically.
            </p>

            <button
              type="button"
              onClick={onOpenTemplateEditor}
              className="w-full min-h-[44px] bg-deep hover:bg-surface-2 text-light text-xs font-semibold rounded-md border border-light/20 flex items-center justify-center gap-1.5"
            >
              <Sliders className="w-3.5 h-3.5 text-light" />
              <span>Customize Message Phrasing &amp; Dynamic Tags</span>
            </button>

            <div className="border-t border-light/10 pt-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span
                  className={
                    institute?.whatsapp_verified_at
                      ? "font-semibold text-light"
                      : "font-semibold text-light-muted"
                  }
                >
                  {institute?.whatsapp_verified_at ? "Delivery verified" : "Not verified yet"}
                </span>
                {institute?.whatsapp_verified_at && (
                  <button
                    type="button"
                    onClick={onReverifyWhatsApp}
                    disabled={reverifyingWhatsApp}
                    className="inline-flex items-center gap-1 px-3 min-h-[44px] bg-deep hover:bg-surface-2 text-light border border-light/20 rounded-md text-[11px] font-semibold disabled:opacity-50"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>{reverifyingWhatsApp ? "Resetting..." : "Re-verify"}</span>
                  </button>
                )}
              </div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="test-whatsapp-phone"
                  className="text-xs font-semibold text-light"
                >
                  Test WhatsApp Connection
                </label>
                <span className="text-[11px] tnum text-light-subtle">Live API Ping</span>
              </div>

              <form onSubmit={onTestWhatsApp} className="flex flex-col sm:flex-row gap-2">
                <input
                  id="test-whatsapp-phone"
                  type="text"
                  aria-label="Test WhatsApp phone number"
                  placeholder="e.g. 919876543210"
                  value={testPhone}
                  onChange={(e) => setTestPhone(e.target.value)}
                  className={`${INPUT_CLASS} tnum flex-1`}
                />
                <button
                  type="submit"
                  disabled={testingConnection}
                  className="px-4 min-h-[44px] bg-light hover:bg-light/90 text-deep text-xs font-semibold rounded-md disabled:opacity-50 shrink-0"
                >
                  {testingConnection ? "Pinging..." : "Send Test Ping"}
                </button>
              </form>

              {testResult && (
                <div
                  className={`p-3 rounded-md border text-xs flex items-start gap-2 ${
                    testResult.success
                      ? "bg-accent-soft border-accent/20 text-light"
                      : "bg-danger-soft border-danger/25 text-danger"
                  }`}
                >
                  {testResult.success ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="font-semibold">
                      {testResult.success
                        ? "WhatsApp Channel is Healthy"
                        : "Connection Test Failed"}
                    </div>
                    <div className="text-[11px] opacity-90 mt-0.5">
                      {testResult.message || testResult.error}
                    </div>
                    {testResult.messageId && (
                      <div className="text-[11px] tnum text-light-muted mt-1 break-all">
                        Msg ID: {testResult.messageId}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Card 5: WhatsApp Template Approval Monitor */}
          <div className="panel p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-light uppercase tracking-wider flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-light" />
                <span>WhatsApp Template Approvals</span>
              </h3>
              <button
                type="button"
                onClick={onFetchWaTemplates}
                disabled={loadingWaTemplates}
                className="inline-flex items-center gap-1.5 px-3 min-h-[44px] rounded-md bg-deep hover:bg-surface-2 text-light text-xs font-medium border border-light/20 disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingWaTemplates ? "animate-spin text-light" : ""}`}
                />
                <span>{loadingWaTemplates ? "Checking..." : "Refresh"}</span>
              </button>
            </div>

            <p className="text-xs text-light-muted leading-relaxed">
              Approved utility templates ready for parent notifications across attendance, marks and
              fees.
            </p>

            {!waTemplatesFetched && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={onFetchWaTemplates}
                  disabled={loadingWaTemplates}
                  className="w-full min-h-[44px] bg-deep hover:bg-surface-2 text-xs text-light font-semibold rounded-md border border-light/20"
                >
                  {loadingWaTemplates ? "Checking Template Status..." : "Check Approved Templates"}
                </button>
              </div>
            )}

            {waTemplatesFetched && (
              <div className="border-t border-light/10 pt-3 space-y-2">
                {waTemplates.length === 0 ? (
                  <div className="p-3 bg-deep rounded-md text-xs text-light-muted border border-light/10 text-center">
                    WhatsApp service is awaiting setup by your account manager.
                  </div>
                ) : (
                  <div className="divide-y divide-light/10 max-h-56 overflow-y-auto">
                    {waTemplates.map((tmpl, idx) => {
                      const isApproved = tmpl.status === "APPROVED";
                      const isPending = tmpl.status === "PENDING";
                      return (
                        <div
                          key={idx}
                          className="py-2.5 flex items-center justify-between text-xs gap-2"
                        >
                          <div className="min-w-0">
                            <div className="tnum text-light font-semibold truncate">
                              {tmpl.name}
                            </div>
                            <div className="text-[11px] text-light-subtle uppercase tnum">
                              {tmpl.category || "UTILITY"} · {tmpl.language || "en"}
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase tracking-wider shrink-0 ${
                              isApproved
                                ? "bg-accent-soft text-light border border-accent/20"
                                : isPending
                                ? "bg-surface-2 text-light-muted border border-light-muted/25"
                                : "bg-danger-soft text-danger border border-danger/25"
                            }`}
                          >
                            {tmpl.status}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Card 6: Activity trail */}
          <div className="panel p-5 sm:p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-light uppercase tracking-wider flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-light" />
                <span>Recent Activity</span>
              </h3>
              <button
                type="button"
                onClick={onFetchAuditLogs}
                disabled={loadingAudit}
                className="inline-flex items-center gap-1.5 px-3 min-h-[44px] rounded-md bg-deep hover:bg-surface-2 text-light text-xs font-medium border border-light/20 disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingAudit ? "animate-spin text-light" : ""}`}
                />
                <span>Refresh</span>
              </button>
            </div>

            <p className="text-xs text-light-muted leading-relaxed">
              Who changed what: invoices, receipts, staff access, attendance and imports.
            </p>

            {auditLogs.length === 0 ? (
              <div className="p-3 bg-deep rounded-md text-xs text-light-muted border border-light/10 text-center">
                {loadingAudit ? "Loading activity..." : "No activity recorded yet."}
              </div>
            ) : (
              <div className="divide-y divide-light/10 max-h-72 overflow-y-auto">
                {auditLogs.map((log) => (
                  <div key={log.id} className="py-2.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <span className="tnum text-[11px] font-semibold text-light break-all">
                        {log.action}
                      </span>
                      <span className="text-[11px] text-light-subtle tnum shrink-0">
                        {formatDate(log.created_at)}
                      </span>
                    </div>
                    <div className="text-light mt-0.5 break-words">
                      {log.entity_name || log.entity_type || "Record"}
                    </div>
                    <div className="text-[11px] text-light-subtle break-all">
                      {log.actor_email || "system"}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
