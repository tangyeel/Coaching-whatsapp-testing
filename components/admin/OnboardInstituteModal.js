"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Eye, EyeOff, X } from "lucide-react";
import IconSwap from "@/components/ui/IconSwap";
import PillGlide from "@/components/ui/PillGlide";
import ProgressButton from "@/components/ui/ProgressButton";
import useDialogKeys from "@/components/ui/useDialogKeys";
import { PLANS } from "@/lib/plans";
import { BRAND_FACTS } from "@/lib/content";
import { advanceBillingYear } from "@/lib/quota.mjs";

const STEPS = [
  { value: "0", label: "01 Institute" },
  { value: "1", label: "02 Admin" },
  { value: "2", label: "03 Sender" },
  { value: "3", label: "04 Plan" },
];

const FIELD_LABEL =
  "mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted";

/**
 * Four-step onboarding wizard. All fields and the payload keys stay the same
 * as the single-form version. Next advances without losing data.
 */
export default function OnboardInstituteModal({
  isOpen,
  onClose,
  initialForm,
  submitting = false,
  error = "",
  onSubmit,
}) {
  const [step, setStep] = useState(0);
  const [form, setForm] = useState(initialForm);
  const [showPassword, setShowPassword] = useState(false);
  const [stepError, setStepError] = useState("");

  useDialogKeys(isOpen, onClose);

  useEffect(() => {
    if (isOpen) {
      setForm(initialForm);
      setStep(0);
      setStepError("");
      setShowPassword(false);
    }
    // Reset only when the modal opens, so typing does not reset the wizard.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  const set = (patch) => setForm((prev) => ({ ...prev, ...patch }));
  const tier = PLANS[form.plan_tier] || PLANS.starter;
  const priceLine =
    form.plan_tier === "custom"
      ? "Custom deal"
      : `₹${(tier?.price_inr || 0).toLocaleString("en-IN")}/year`;

  function nextStep() {
    setStepError("");
    if (step === 0 && !form.name.trim()) {
      setStepError("Enter the institute name to continue.");
      return;
    }
    if (step === 1) {
      if (!form.admin_name.trim()) {
        setStepError("Enter the admin name to continue.");
        return;
      }
      if (!form.email.trim()) {
        setStepError("Enter the admin email to continue.");
        return;
      }
      if (!form.password || form.password.length < 6) {
        setStepError("The temporary password must be at least 6 characters.");
        return;
      }
    }
    setStep((prev) => Math.min(3, prev + 1));
  }

  function submit() {
    setStepError("");
    if (!form.name.trim()) {
      setStepError("Enter the institute name.");
      setStep(0);
      return false;
    }
    if (!form.admin_name.trim() || !form.email.trim()) {
      setStepError("Enter the admin name and email.");
      setStep(1);
      return false;
    }
    if (!form.password || form.password.length < 6) {
      setStepError("The temporary password must be at least 6 characters.");
      setStep(1);
      return false;
    }
    return onSubmit?.(form);
  }

  const webhookUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/whatsapp/webhook`
      : "/api/whatsapp/webhook";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboard-modal-title"
      className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-deep/80 p-0 modal-fade sm:items-center sm:p-4"
    >
      <div className="max-h-[94vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-t-[14px] border border-light/15 bg-surface-1 p-5 shadow-modal sm:my-8 sm:rounded-[10px] sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
              Global operator
            </p>
            <h2
              id="onboard-modal-title"
              className="mt-1 text-[28px] font-extrabold leading-tight tracking-[-0.02em] text-light"
            >
              Onboard institute
            </h2>
            <p className="mt-1 text-sm text-light-muted">
              Creates the tenant, its director account, and the sender setup.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="-mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-light-muted hover:bg-surface-2 hover:text-light"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <PillGlide
          items={STEPS}
          value={String(step)}
          onChange={(value) => {
            const target = Number(value);
            if (target <= step) setStep(target);
          }}
          ariaLabel="Onboarding steps"
        />

        {(stepError || error) && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-md border border-danger/30 bg-danger-soft px-3 py-2.5 text-xs font-medium text-danger"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{stepError || error}</span>
          </div>
        )}

        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (step < 3) nextStep();
          }}
          className="space-y-4"
        >
          {step === 0 && (
            <div className="space-y-3">
              <div>
                <label htmlFor="onboard-name" className={FIELD_LABEL}>
                  Institute name
                </label>
                <input
                  id="onboard-name"
                  type="text"
                  required
                  placeholder="e.g. Sankalp Science Academy"
                  value={form.name}
                  onChange={(e) => set({ name: e.target.value })}
                  className="field"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="onboard-contact" className={FIELD_LABEL}>
                    Contact person
                  </label>
                  <input
                    id="onboard-contact"
                    type="text"
                    placeholder="e.g. Rajesh Sharma"
                    value={form.contact_person}
                    onChange={(e) => set({ contact_person: e.target.value })}
                    className="field"
                  />
                </div>
                <div>
                  <label htmlFor="onboard-whatsapp" className={FIELD_LABEL}>
                    Contact WhatsApp
                  </label>
                  <input
                    id="onboard-whatsapp"
                    type="text"
                    placeholder="+91 9876543210"
                    value={form.contact_whatsapp}
                    onChange={(e) => set({ contact_whatsapp: e.target.value })}
                    className="field tnum"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="onboard-email" className={FIELD_LABEL}>
                    Contact email
                  </label>
                  <input
                    id="onboard-email"
                    type="email"
                    placeholder="Defaults to admin email"
                    value={form.contact_email}
                    onChange={(e) => set({ contact_email: e.target.value })}
                    className="field"
                  />
                </div>
                <div>
                  <label htmlFor="onboard-phone" className={FIELD_LABEL}>
                    Office phone
                  </label>
                  <input
                    id="onboard-phone"
                    type="text"
                    placeholder="+91 9876543210"
                    value={form.contact_phone}
                    onChange={(e) => set({ contact_phone: e.target.value })}
                    className="field tnum"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="onboard-address" className={FIELD_LABEL}>
                  Campus city / address
                </label>
                <input
                  id="onboard-address"
                  type="text"
                  placeholder="e.g. Pune, MH"
                  value={form.address}
                  onChange={(e) => set({ address: e.target.value })}
                  className="field"
                />
              </div>
              <div>
                <label htmlFor="onboard-notes" className={FIELD_LABEL}>
                  Operator notes
                </label>
                <textarea
                  id="onboard-notes"
                  rows={2}
                  placeholder="Internal notes, not shown to the institute"
                  value={form.operator_notes}
                  onChange={(e) => set({ operator_notes: e.target.value })}
                  className="field"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="onboard-inv" className={FIELD_LABEL}>
                    Invoice prefix
                  </label>
                  <input
                    id="onboard-inv"
                    type="text"
                    placeholder="INV"
                    value={form.invoice_prefix}
                    onChange={(e) => set({ invoice_prefix: e.target.value })}
                    className="field uppercase"
                  />
                </div>
                <div>
                  <label htmlFor="onboard-rec" className={FIELD_LABEL}>
                    Receipt prefix
                  </label>
                  <input
                    id="onboard-rec"
                    type="text"
                    placeholder="REC"
                    value={form.receipt_prefix}
                    onChange={(e) => set({ receipt_prefix: e.target.value })}
                    className="field uppercase"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-3">
              <p className="text-sm text-light-muted">
                This account signs in as the institute director.
              </p>
              <div>
                <label htmlFor="onboard-admin-name" className={FIELD_LABEL}>
                  Admin full name
                </label>
                <input
                  id="onboard-admin-name"
                  type="text"
                  required
                  placeholder="Rajesh Sharma"
                  value={form.admin_name}
                  onChange={(e) => set({ admin_name: e.target.value })}
                  className="field"
                />
              </div>
              <div>
                <label htmlFor="onboard-admin-email" className={FIELD_LABEL}>
                  Admin email
                </label>
                <input
                  id="onboard-admin-email"
                  type="email"
                  required
                  placeholder="director@institute.in"
                  value={form.email}
                  onChange={(e) => set({ email: e.target.value })}
                  className="field"
                />
              </div>
              <div>
                <label htmlFor="onboard-admin-password" className={FIELD_LABEL}>
                  Temporary password
                </label>
                <div className="relative">
                  <input
                    id="onboard-admin-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    placeholder="Min. 6 characters"
                    value={form.password}
                    onChange={(e) => set({ password: e.target.value })}
                    className="field pr-12"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-1 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-light-muted hover:text-light"
                  >
                    <IconSwap first={Eye} second={EyeOff} active={showPassword} size={16} />
                  </button>
                </div>
                <p className="mt-1 text-xs text-light-subtle">
                  The director must set a permanent password on first sign-in.
                </p>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              <div>
                <span className={FIELD_LABEL}>WhatsApp sender</span>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    aria-pressed={form.whatsapp_sender_mode === "shared"}
                    onClick={() => set({ whatsapp_sender_mode: "shared" })}
                    className={`min-h-[56px] rounded-md border px-3 py-2.5 text-left text-xs ${
                      form.whatsapp_sender_mode === "shared"
                        ? "border-accent bg-accent-soft text-light"
                        : "border-light/15 text-light-muted hover:bg-surface-2"
                    }`}
                  >
                    <span className="block text-sm font-semibold text-light">
                      Shared {BRAND_FACTS.name} number
                    </span>
                    <span className="mt-0.5 block text-[11px]">
                      Server credentials only. No fields here.
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={form.whatsapp_sender_mode === "custom"}
                    onClick={() => set({ whatsapp_sender_mode: "custom" })}
                    className={`min-h-[56px] rounded-md border px-3 py-2.5 text-left text-xs ${
                      form.whatsapp_sender_mode === "custom"
                        ? "border-accent bg-accent-soft text-light"
                        : "border-light/15 text-light-muted hover:bg-surface-2"
                    }`}
                  >
                    <span className="block text-sm font-semibold text-light">
                      Own number
                    </span>
                    <span className="mt-0.5 block text-[11px]">
                      Gupshup or Meta Cloud API
                    </span>
                  </button>
                </div>
              </div>

              {form.whatsapp_sender_mode === "custom" ? (
                <>
                  <div>
                    <label htmlFor="onboard-provider" className={FIELD_LABEL}>
                      Own number provider
                    </label>
                    <select
                      id="onboard-provider"
                      value={form.whatsapp_provider}
                      onChange={(e) => set({ whatsapp_provider: e.target.value })}
                      className="field"
                    >
                      <option value="gupshup">Gupshup App (per institute)</option>
                      <option value="meta">Meta Cloud API (direct)</option>
                    </select>
                  </div>

                  {form.whatsapp_provider === "gupshup" ? (
                    <>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label htmlFor="onboard-gupshup-app" className={FIELD_LABEL}>
                            Gupshup app name
                          </label>
                          <input
                            id="onboard-gupshup-app"
                            type="text"
                            placeholder="coachingpulse_apex"
                            value={form.gupshup_app_name}
                            onChange={(e) => set({ gupshup_app_name: e.target.value })}
                            className="field"
                          />
                        </div>
                        <div>
                          <label htmlFor="onboard-gupshup-number" className={FIELD_LABEL}>
                            Source WhatsApp number
                          </label>
                          <input
                            id="onboard-gupshup-number"
                            type="text"
                            placeholder="919876543210"
                            value={form.gupshup_source_number}
                            onChange={(e) => set({ gupshup_source_number: e.target.value })}
                            className="field tnum"
                          />
                        </div>
                      </div>
                      <div>
                        <label htmlFor="onboard-gupshup-key" className={FIELD_LABEL}>
                          Gupshup API key
                        </label>
                        <input
                          id="onboard-gupshup-key"
                          type="password"
                          placeholder="sk_..."
                          value={form.gupshup_api_key}
                          onChange={(e) => set({ gupshup_api_key: e.target.value })}
                          className="field"
                        />
                      </div>
                      <p className="break-all rounded-md border border-light/10 bg-surface-2 px-3 py-2 text-[11px] text-light-muted">
                        Webhook URL: <span className="tnum text-light">{webhookUrl}</span>
                      </p>
                    </>
                  ) : (
                    <>
                      <div>
                        <label htmlFor="onboard-meta-token" className={FIELD_LABEL}>
                          Permanent Meta access token
                        </label>
                        <input
                          id="onboard-meta-token"
                          type="password"
                          placeholder="EAAB..."
                          value={form.whatsapp_token}
                          onChange={(e) => set({ whatsapp_token: e.target.value })}
                          className="field"
                        />
                      </div>
                      <div>
                        <label htmlFor="onboard-meta-phone" className={FIELD_LABEL}>
                          Phone number ID
                        </label>
                        <input
                          id="onboard-meta-phone"
                          type="text"
                          placeholder="1092837465..."
                          value={form.phone_number_id}
                          onChange={(e) => set({ phone_number_id: e.target.value })}
                          className="field tnum"
                        />
                      </div>
                    </>
                  )}
                </>
              ) : (
                <p className="rounded-md border border-light/10 bg-surface-2 px-3 py-2.5 text-xs text-light-muted">
                  Sends from the shared {BRAND_FACTS.name} number using the server credentials
                  (META_WHATSAPP_TOKEN and META_PHONE_NUMBER_ID). The institute can switch
                  to its own number later.
                </p>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="onboard-plan" className={FIELD_LABEL}>
                    Plan tier
                  </label>
                  <select
                    id="onboard-plan"
                    value={form.plan_tier}
                    onChange={(e) => set({ plan_tier: e.target.value })}
                    className="field"
                  >
                    <option value="starter">Starter (12,000 credits)</option>
                    <option value="growth">Growth (36,000 credits)</option>
                    <option value="pro">Pro (100,000 credits)</option>
                    <option value="custom">Custom deal</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="onboard-limit" className={FIELD_LABEL}>
                    Custom limit
                  </label>
                  <input
                    id="onboard-limit"
                    type="number"
                    min={0}
                    placeholder="Blank for plan default"
                    value={form.msg_limit_override}
                    onChange={(e) => set({ msg_limit_override: e.target.value })}
                    className="field tnum"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="onboard-start" className={FIELD_LABEL}>
                    Cycle start
                  </label>
                  <input
                    id="onboard-start"
                    type="date"
                    value={form.current_period_start}
                    onChange={(e) => {
                      const start = e.target.value;
                      set({
                        current_period_start: start,
                        current_period_end:
                          advanceBillingYear(start) || form.current_period_end,
                      });
                    }}
                    className="field tnum"
                  />
                </div>
                <div>
                  <label htmlFor="onboard-end" className={FIELD_LABEL}>
                    Renewal
                  </label>
                  <input
                    id="onboard-end"
                    type="date"
                    value={form.current_period_end}
                    onChange={(e) => set({ current_period_end: e.target.value })}
                    className="field tnum"
                  />
                </div>
              </div>

              <div className="space-y-1 rounded-md border border-light/10 bg-surface-2 px-3.5 py-3 text-xs text-light-muted">
                <p>
                  <span className="font-semibold text-light">{form.name || "Institute"}</span> will
                  be created on{" "}
                  <span className="font-semibold text-light">{priceLine}</span>
                  {form.plan_tier !== "custom" ? " plus 18% GST" : ""}.
                </p>
                <p>
                  Director: <span className="text-light">{form.admin_name || "-"}</span> (
                  {form.email || "-"})
                </p>
                <p>
                  Sender:{" "}
                  <span className="text-light">
                    {form.whatsapp_sender_mode === "shared"
                      ? `Shared ${BRAND_FACTS.name} number`
                      : form.whatsapp_provider === "gupshup"
                      ? "Own number via Gupshup"
                      : "Own number via Meta Cloud API"}
                  </span>
                </p>
                <p className="tnum">
                  Credits:{" "}
                  <span className="text-light">
                    {Number(form.msg_limit_override || tier?.credits || 0).toLocaleString("en-IN")}{" "}
                    credits/year
                  </span>
                </p>
              </div>
            </div>
          )}

          <div className="flex gap-2.5 border-t border-light/10 pt-4">
            {step > 0 ? (
              <button
                type="button"
                onClick={() => setStep((prev) => Math.max(0, prev - 1))}
                className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-md border border-light/15 px-4 text-sm font-semibold text-light hover:bg-surface-2"
              >
                Back
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-md border border-light/15 px-4 text-sm font-semibold text-light hover:bg-surface-2"
              >
                Cancel
              </button>
            )}

            {step < 3 ? (
              <button
                type="submit"
                className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-md bg-light px-4 text-sm font-semibold text-deep hover:bg-light/90"
              >
                Next
              </button>
            ) : (
              <ProgressButton
                type="submit"
                className="flex-1"
                onClick={submit}
                loading={submitting}
                loadingLabel="Provisioning"
                successLabel="Provisioned"
              >
                Provision institute
              </ProgressButton>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
