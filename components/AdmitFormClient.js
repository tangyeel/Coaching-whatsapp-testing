"use client";
import { useState, useEffect } from "react";
import { AlertCircle, CheckCircle2, Printer, RotateCcw } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatDate, getContrastInk } from "@/lib/utils";
import PhoneInputIN, {
  isValidIndianMobile,
  normalizeIndianPhoneDigits,
} from "@/components/ui/PhoneInputIN";

function SectionHeading({ number, children }) {
  return (
    <legend className="flex items-baseline gap-3">
      <span className="tnum text-[28px] font-extrabold leading-none text-black/20">{number}</span>
      <span className="text-[15px] font-extrabold uppercase tracking-[0.08em] text-[#0B0F0F]">
        {children}
      </span>
    </legend>
  );
}

export default function AdmitFormClient({
  slug,
  initialInstitute = undefined,
  initialBatches = undefined,
}) {
  const hasServerData = initialInstitute !== undefined;
  const [institute, setInstitute] = useState(hasServerData ? initialInstitute : null);
  const [batches, setBatches] = useState(Array.isArray(initialBatches) ? initialBatches : []);
  const [loading, setLoading] = useState(!hasServerData);
  const [loadError, setLoadError] = useState(
    hasServerData && !initialInstitute ? "Institute not found or admission link has expired." : ""
  );
  const [errorMsg, setErrorMsg] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  const [formData, setFormData] = useState({
    student_name: "",
    student_dob: "",
    parent_name: "",
    parent_phone: "",
    parent_email: "",
    address: "",
    batch_id: "",
    notes: "",
  });

  const [submitting, setSubmitting] = useState(false);
  const [submissionRecord, setSubmissionRecord] = useState(null);

  useEffect(() => {
    if (hasServerData) return;
    async function fetchInstituteData() {
      if (!slug) {
        setLoadError("Institute link is incomplete.");
        setLoading(false);
        return;
      }
      try {
        const supabase = createClient();
        const { data: inst, error } = await supabase
          .from("institutes")
          .select("id, name, slug, logo_url, banner_color, contact_phone, address")
          .eq("slug", slug)
          .single();

        if (error || !inst) {
          setLoadError("Institute not found or admission link has expired.");
          return;
        }

        setInstitute(inst);

        const { data: batchList } = await supabase
          .from("batches")
          .select("id, name, academic_year")
          .eq("institute_id", inst.id)
          .is("deleted_at", null)
          .eq("is_active", true);

        setBatches(batchList || []);
      } catch (err) {
        setLoadError("Failed to load institute admission details.");
      } finally {
        setLoading(false);
      }
    }

    fetchInstituteData();
  }, [slug, hasServerData]);

  function handlePhoneBlur(digits) {
    if (!digits) {
      setPhoneError("");
      return;
    }
    if (!isValidIndianMobile(digits)) {
      setPhoneError("Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.");
    } else {
      setPhoneError("");
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!institute) return;

    const nextErrors = {};
    if (!formData.student_name.trim()) {
      nextErrors.student_name = "Enter the student's full name.";
    }
    if (!formData.parent_name.trim()) {
      nextErrors.parent_name = "Enter the parent or guardian name.";
    }
    if (formData.parent_email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.parent_email.trim())) {
      nextErrors.parent_email = "Enter a valid email address or leave this blank.";
    }

    const cleanPhone = normalizeIndianPhoneDigits(formData.parent_phone);
    if (!isValidIndianMobile(cleanPhone)) {
      setPhoneError("Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.");
    } else {
      setPhoneError("");
    }

    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || !isValidIndianMobile(cleanPhone)) {
      return;
    }

    setSubmitting(true);
    setErrorMsg("");

    try {
      const payload = {
        ...formData,
        parent_phone: cleanPhone,
        institute_id: institute.id,
      };

      const res = await fetch("/api/admit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Submission failed");
      }

      const selectedBatch = batches.find((b) => String(b.id) === String(formData.batch_id));
      const fallbackRef = `ADM-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`;

      setSubmissionRecord({
        referenceId: data.lead_id ? String(data.lead_id).slice(0, 8).toUpperCase() : fallbackRef,
        submittedAt: new Date().toISOString(),
        student_name: formData.student_name.trim(),
        student_dob: formData.student_dob,
        parent_name: formData.parent_name.trim(),
        parent_phone: cleanPhone,
        parent_email: formData.parent_email.trim(),
        address: formData.address.trim(),
        batch_label: selectedBatch
          ? `${selectedBatch.name}${selectedBatch.academic_year ? ` (${selectedBatch.academic_year})` : ""}`
          : "General Enrollment (Counselor will assign)",
        notes: formData.notes.trim(),
      });
    } catch (err) {
      setErrorMsg(err.message || "Failed to submit admission application");
    } finally {
      setSubmitting(false);
    }
  }

  function handleResetForm() {
    setSubmissionRecord(null);
    setErrorMsg("");
    setPhoneError("");
    setFieldErrors({});
    setFormData({
      student_name: "",
      student_dob: "",
      parent_name: "",
      parent_phone: "",
      parent_email: "",
      address: "",
      batch_id: "",
      notes: "",
    });
  }

  if (loading) {
    return (
      <main id="main-content" className="min-h-screen bg-deep px-4 py-6 sm:py-10">
        <div
          className="sheet-scope mx-auto w-full max-w-[820px] overflow-hidden rounded-[10px] bg-white"
          role="status"
          aria-busy="true"
        >
          <div className="h-1.5 w-full bg-surface-3" />
          <div className="space-y-4 p-6 sm:p-10">
            <div className="flex items-center gap-4">
              <div className="skeleton h-14 w-14 shrink-0" />
              <div className="flex-1 space-y-2.5">
                <div className="skeleton h-7 w-56" />
                <div className="skeleton h-3 w-40" />
              </div>
            </div>
            <div className="h-px w-full bg-black/10" />
            <div className="skeleton h-[52px] w-full" />
            <div className="skeleton h-[52px] w-full" />
            <div className="skeleton h-[52px] w-full" />
            <span className="sr-only">Loading admission form</span>
          </div>
        </div>
      </main>
    );
  }

  if (!institute || loadError) {
    return (
      <main id="main-content" className="min-h-screen bg-deep px-5 py-16 text-center text-light">
        <div className="mx-auto max-w-xl">
          <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
            Admission desk
          </span>
          <h1 className="mt-3 text-[34px] font-extrabold leading-[1.05] tracking-[-0.03em] text-light sm:text-[48px]">
            Admission link is not active.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-light-muted sm:text-base">
            {loadError || "Please verify the admission link provided by your institute office."}
          </p>
        </div>
      </main>
    );
  }

  const accentColor = institute.banner_color || "#21CF44";
  const crestInk = getContrastInk(accentColor);
  const currentYear = new Date().getFullYear();

  const fieldWrap = "space-y-1.5";
  const labelClass = "block text-xs font-semibold text-[#0B0F0F]";
  const requiredMark = <span className="ml-0.5 text-[#B8262E]">*</span>;
  const optionalMark = <span className="ml-1.5 font-normal text-[#4B5350]">(Optional)</span>;

  return (
    <div className="min-h-screen bg-deep px-4 py-6 text-light sm:py-10 print-wrapper">
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-[820px] flex-1 print-wrapper"
      >
        <div
          className={`overflow-hidden rounded-[10px] bg-white text-[#0B0F0F] shadow-modal print:overflow-visible print:shadow-none ${
            submissionRecord ? "printable-area" : ""
          }`}
          style={{ "--sheet-accent": accentColor }}
        >
          <div className="h-1.5 w-full" style={{ backgroundColor: accentColor }} />

          {/* White-label letterhead */}
          <div className="flex flex-col justify-between gap-4 border-b border-black/10 px-5 py-6 sm:flex-row sm:items-center sm:px-10">
            <div className="flex items-center gap-4">
              {institute.logo_url ? (
                <img
                  src={institute.logo_url}
                  alt={institute.name}
                  className="h-14 w-auto max-w-[96px] shrink-0 rounded-md border border-black/10 bg-white object-contain p-1.5"
                />
              ) : (
                <div
                  className="flex h-14 w-14 shrink-0 items-center justify-center rounded-md text-2xl font-extrabold"
                  style={{ backgroundColor: accentColor, color: crestInk }}
                  aria-hidden="true"
                >
                  {institute.name?.[0]?.toUpperCase() || "S"}
                </div>
              )}

              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4B5350]">
                  Official Correspondence
                </p>
                <h1 className="mt-1 text-[28px] font-extrabold leading-[1.02] tracking-[-0.02em] text-[#0B0F0F] sm:text-[40px]">
                  {institute.name}
                </h1>
                {(institute.address || institute.contact_phone) && (
                  <p className="mt-1.5 text-xs text-[#4B5350] tnum">
                    {[
                      institute.address,
                      institute.contact_phone ? `Tel: ${institute.contact_phone}` : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}
              </div>
            </div>

            <div className="shrink-0 sm:text-right">
              <span
                className="inline-block rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em]"
                style={{ borderColor: accentColor }}
              >
                {submissionRecord ? "Admission Slip" : "Application Form"}
              </span>
              <div className="mt-1.5 text-xs text-[#4B5350] tnum">
                {submissionRecord
                  ? `Ref: #${submissionRecord.referenceId}`
                  : `Session ${currentYear}-${String(currentYear + 1).slice(-2)}`}
              </div>
            </div>
          </div>

          {submissionRecord ? (
            <div className="space-y-6 p-5 sm:p-10">
              <div className="print-keep">
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4B5350]">
                  <CheckCircle2 className="h-4 w-4 text-[#0B0F0F]" aria-hidden="true" />
                  <span>Received - Pending review</span>
                </div>
                <h2 className="mt-2 text-[26px] font-extrabold leading-[1.08] tracking-[-0.02em] text-[#0B0F0F] sm:text-[32px]">
                  Admission acknowledgement
                </h2>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#3F4644]">
                  Your application for <strong className="text-[#0B0F0F]">{submissionRecord.student_name}</strong>{" "}
                  has been logged with {institute.name}. Save or print this slip for your records.
                </p>
                <div className="mt-4 flex flex-wrap items-baseline gap-x-6 gap-y-1 border-t border-black/10 pt-4">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4B5350]">
                    Reference ID
                  </span>
                  <span className="tnum text-[22px] font-extrabold tracking-[0.04em] text-[#0B0F0F]">
                    #{submissionRecord.referenceId}
                  </span>
                  <span className="tnum text-xs text-[#4B5350]">
                    {formatDate(submissionRecord.submittedAt)}
                  </span>
                </div>
              </div>

              <div className="print-keep overflow-hidden rounded-[6px] border border-black/10">
                <div className="border-b border-black/10 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4B5350]">
                  Submitted applicant particulars
                </div>
                <dl className="divide-y divide-black/10 text-sm">
                  <div className="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-3">
                    <dt className="text-xs font-medium text-[#4B5350]">Student name</dt>
                    <dd className="font-extrabold text-[#0B0F0F] sm:col-span-2">
                      {submissionRecord.student_name}
                    </dd>
                  </div>
                  {submissionRecord.student_dob && (
                    <div className="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-3">
                      <dt className="text-xs font-medium text-[#4B5350]">Date of birth</dt>
                      <dd className="text-xs text-[#0B0F0F] tnum sm:col-span-2">
                        {formatDate(submissionRecord.student_dob)}
                      </dd>
                    </div>
                  )}
                  <div className="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-3">
                    <dt className="text-xs font-medium text-[#4B5350]">Parent / Guardian</dt>
                    <dd className="text-xs font-semibold text-[#0B0F0F] sm:col-span-2">
                      {submissionRecord.parent_name}
                    </dd>
                  </div>
                  <div className="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-3">
                    <dt className="text-xs font-medium text-[#4B5350]">WhatsApp number</dt>
                    <dd className="tnum text-xs font-semibold text-[#0B0F0F] sm:col-span-2">
                      +91 {submissionRecord.parent_phone}
                    </dd>
                  </div>
                  {submissionRecord.parent_email && (
                    <div className="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-3">
                      <dt className="text-xs font-medium text-[#4B5350]">Email address</dt>
                      <dd className="text-xs text-[#0B0F0F] sm:col-span-2">
                        {submissionRecord.parent_email}
                      </dd>
                    </div>
                  )}
                  <div className="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-3">
                    <dt className="text-xs font-medium text-[#4B5350]">Preferred batch</dt>
                    <dd className="text-xs font-semibold text-[#0B0F0F] sm:col-span-2">
                      {submissionRecord.batch_label}
                    </dd>
                  </div>
                  {submissionRecord.address && (
                    <div className="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-3">
                      <dt className="text-xs font-medium text-[#4B5350]">Address</dt>
                      <dd className="text-xs text-[#0B0F0F] sm:col-span-2">
                        {submissionRecord.address}
                      </dd>
                    </div>
                  )}
                </dl>
              </div>

              <p className="print-keep border-t border-black/10 pt-4 text-xs leading-relaxed text-[#3F4644]">
                A confirmation has been queued for your WhatsApp number{" "}
                <span className="tnum font-semibold text-[#0B0F0F]">
                  +91 {submissionRecord.parent_phone}
                </span>
                . Attendance alerts, fee receipts and report cards will also arrive on this number
                once enrollment is finalized. For schedule inquiries, contact{" "}
                <span className="font-semibold text-[#0B0F0F]">
                  {institute.contact_phone || "the institute office"}
                </span>
                .
              </p>

              <div className="no-print flex flex-col items-stretch justify-between gap-3 border-t border-black/10 pt-5 sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[6px] bg-[#0B0F0F] px-5 text-sm font-semibold text-white"
                >
                  <Printer className="h-4 w-4" aria-hidden="true" />
                  <span>Print acknowledgement</span>
                </button>

                <button
                  type="button"
                  onClick={handleResetForm}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[6px] border border-black/20 bg-white px-4 text-xs font-semibold text-[#0B0F0F] hover:bg-black/[0.04]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Submit another application</span>
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-8 p-5 sm:p-10" noValidate>
              <div className="border-b border-black/10 pb-4">
                <h2 className="text-[24px] font-extrabold leading-[1.08] tracking-[-0.02em] text-[#0B0F0F] sm:text-[28px]">
                  Application for admission
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#3F4644] sm:text-sm">
                  Complete the particulars below for official student registration with{" "}
                  {institute.name}. Fields marked with <span className="font-semibold text-[#B8262E]">*</span>{" "}
                  are required.
                </p>
              </div>

              <fieldset className="space-y-4">
                <SectionHeading number="01">Student particulars</SectionHeading>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className={fieldWrap}>
                    <label htmlFor="student_name" className={labelClass}>
                      Student full name {requiredMark}
                    </label>
                    <input
                      id="student_name"
                      name="student_name"
                      type="text"
                      required
                      autoComplete="name"
                      value={formData.student_name}
                      onChange={(e) => {
                        setFormData({ ...formData, student_name: e.target.value });
                        if (fieldErrors.student_name) {
                          setFieldErrors((prev) => ({ ...prev, student_name: "" }));
                        }
                      }}
                      placeholder="e.g. Ananya Roy"
                      aria-invalid={Boolean(fieldErrors.student_name)}
                      className="sheet-field"
                    />
                    {fieldErrors.student_name && (
                      <p className="text-xs font-medium text-[#B8262E]" role="alert">
                        {fieldErrors.student_name}
                      </p>
                    )}
                  </div>

                  <div className={fieldWrap}>
                    <label htmlFor="student_dob" className={labelClass}>
                      Date of birth
                    </label>
                    <input
                      id="student_dob"
                      name="student_dob"
                      type="date"
                      value={formData.student_dob}
                      onChange={(e) => setFormData({ ...formData, student_dob: e.target.value })}
                      className="sheet-field tnum"
                    />
                  </div>
                </div>

                <div className={fieldWrap}>
                  <label htmlFor="address" className={labelClass}>
                    Residential address
                  </label>
                  <input
                    id="address"
                    name="address"
                    type="text"
                    autoComplete="street-address"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    placeholder="House number, street, locality, city"
                    className="sheet-field"
                  />
                </div>
              </fieldset>

              <div className="border-t border-black/10" />

              <fieldset className="space-y-4">
                <SectionHeading number="02">Guardian and WhatsApp</SectionHeading>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className={fieldWrap}>
                    <label htmlFor="parent_name" className={labelClass}>
                      Parent / Guardian full name {requiredMark}
                    </label>
                    <input
                      id="parent_name"
                      name="parent_name"
                      type="text"
                      required
                      value={formData.parent_name}
                      onChange={(e) => {
                        setFormData({ ...formData, parent_name: e.target.value });
                        if (fieldErrors.parent_name) {
                          setFieldErrors((prev) => ({ ...prev, parent_name: "" }));
                        }
                      }}
                      placeholder="e.g. Subhash Roy"
                      aria-invalid={Boolean(fieldErrors.parent_name)}
                      className="sheet-field"
                    />
                    {fieldErrors.parent_name && (
                      <p className="text-xs font-medium text-[#B8262E]" role="alert">
                        {fieldErrors.parent_name}
                      </p>
                    )}
                  </div>

                  <PhoneInputIN
                    id="parent_phone"
                    name="parent_phone"
                    label="Guardian WhatsApp number"
                    required
                    variant="light"
                    accentColor={accentColor}
                    value={formData.parent_phone}
                    onChange={(digits) => {
                      setFormData({ ...formData, parent_phone: digits });
                      if (phoneError && isValidIndianMobile(digits)) {
                        setPhoneError("");
                      }
                    }}
                    onBlurValidate={handlePhoneBlur}
                    error={phoneError}
                    helperText="Used for daily attendance alerts, fee receipts and report cards."
                  />
                </div>

                <div
                  className="rounded-[6px] border border-black/10 bg-[#FAFAF8] p-3.5"
                  style={{ borderLeft: `3px solid ${accentColor}` }}
                >
                  <p className="text-xs leading-relaxed text-[#3F4644]">
                    <strong className="text-[#0B0F0F]">WhatsApp correspondence opt-in:</strong> By
                    submitting this application, you authorize {institute.name} to send admission
                    status updates, daily attendance alerts, fee receipts and exam report cards to
                    this WhatsApp mobile number.
                  </p>
                </div>

                <div className={fieldWrap}>
                  <label htmlFor="parent_email" className={labelClass}>
                    Parent email address {optionalMark}
                  </label>
                  <input
                    id="parent_email"
                    name="parent_email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    value={formData.parent_email}
                    onChange={(e) => setFormData({ ...formData, parent_email: e.target.value })}
                    placeholder="parent@example.com"
                    className="sheet-field"
                  />
                </div>
              </fieldset>

              <div className="border-t border-black/10" />

              <fieldset className="space-y-4">
                <SectionHeading number="03">Batch and notes</SectionHeading>

                <div className={fieldWrap}>
                  <label htmlFor="batch_id" className={labelClass}>
                    Preferred batch or course
                  </label>
                  <select
                    id="batch_id"
                    name="batch_id"
                    value={formData.batch_id}
                    onChange={(e) => setFormData({ ...formData, batch_id: e.target.value })}
                    className="sheet-field"
                  >
                    <option value="">General enrollment (Counselor will assign)</option>
                    {batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} {b.academic_year ? `(${b.academic_year})` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div className={fieldWrap}>
                  <label htmlFor="notes" className={labelClass}>
                    Academic background or timing preferences {optionalMark}
                  </label>
                  <textarea
                    id="notes"
                    name="notes"
                    rows={3}
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    placeholder="e.g. Current class or school, target exam, preferred morning or evening batch timing"
                    className="sheet-field"
                  />
                </div>
              </fieldset>

              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-[6px] border border-[#B8262E]/30 bg-[#FFF3F4] p-3.5 text-xs font-medium text-[#B8262E]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="sticky bottom-0 -mx-5 border-t border-black/10 bg-white/95 px-5 py-3 sm:static sm:mx-0 sm:flex sm:items-center sm:justify-between sm:gap-4 sm:border-t-black/10 sm:bg-transparent sm:px-0 sm:pb-0 sm:pt-5">
                <p className="hidden text-xs leading-relaxed text-[#4B5350] sm:block">
                  An acknowledgement slip is generated immediately after submission.
                </p>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-[6px] bg-[#0B0F0F] px-6 text-sm font-semibold text-white disabled:opacity-60 sm:min-h-[52px] sm:w-auto sm:shrink-0"
                >
                  <span>{submitting ? "Submitting..." : "Submit application"}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </main>

      <footer className="no-print mx-auto mt-5 w-full max-w-[820px] text-center text-xs text-light-muted">
        {institute.name} · Admission Desk
      </footer>
    </div>
  );
}
