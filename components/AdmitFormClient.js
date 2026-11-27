"use client";
import { useState, useEffect } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Printer,
  Send,
  School,
  MessageSquare,
  RotateCcw,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatDate, getContrastInk } from "@/lib/utils";
import PhoneInputIN, { isValidIndianMobile, normalizeIndianPhoneDigits } from "@/components/ui/PhoneInputIN";

export default function AdmitFormClient({ slug }) {
  const [institute, setInstitute] = useState(null);
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [phoneError, setPhoneError] = useState("");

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
  }, [slug]);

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

    const cleanPhone = normalizeIndianPhoneDigits(formData.parent_phone);
    if (!isValidIndianMobile(cleanPhone)) {
      setPhoneError("Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.");
      return;
    }

    setPhoneError("");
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

      const data = await res.json();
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
      <div className="min-h-screen bg-paper paper-grain flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-2xl bg-sheet border border-rule rounded-lg p-8 space-y-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 skeleton shrink-0" />
            <div className="space-y-2 flex-1">
              <div className="h-6 w-56 skeleton" />
              <div className="h-4 w-40 skeleton" />
            </div>
          </div>
          <div className="h-px bg-rule" />
          <div className="h-11 w-full skeleton" />
          <div className="h-11 w-full skeleton" />
          <div className="h-11 w-full skeleton" />
        </div>
      </div>
    );
  }

  if (!institute || loadError) {
    return (
      <div className="min-h-screen bg-paper paper-grain text-ink flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md w-full bg-sheet border border-rule rounded-lg p-8 space-y-4">
          <div className="w-12 h-12 rounded-md bg-terracotta-soft text-terracotta border border-terracotta/20 flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h1 className="font-serif text-2xl font-medium text-ink">Admission Folio Unavailable</h1>
          <p className="text-sm text-ink-muted leading-relaxed">
            {loadError || "Please verify the admission link provided by your institute office."}
          </p>
        </div>
      </div>
    );
  }

  const accentColor = institute.banner_color || "#1F4E3D";
  const crestInk = getContrastInk(accentColor);
  const currentYear = new Date().getFullYear();

  return (
    <div className="min-h-screen bg-paper paper-grain text-ink flex flex-col justify-between py-6 sm:py-10 px-4 print-wrapper">
      <main className="max-w-3xl mx-auto w-full flex-1 print-wrapper">
        {/* Elevated Official Correspondence Sheet */}
        <div
          className={`bg-sheet border border-rule rounded-lg overflow-hidden shadow-sm ${
            submissionRecord ? "printable-area print:overflow-visible" : ""
          }`}
        >
          {/* 2-Slot White-Label Accent Top Rule */}
          <div className="h-1.5 w-full" style={{ backgroundColor: accentColor }} />

          {/* Official Institute Letterhead */}
          <div
            className="px-5 sm:px-9 py-6 border-b-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-sheet"
            style={{ borderColor: accentColor }}
          >
            <div className="flex items-center gap-4">
              {institute.logo_url ? (
                <img
                  src={institute.logo_url}
                  alt={institute.name}
                  className="h-14 w-auto max-w-[96px] rounded-md bg-paper border border-rule object-contain p-1.5 shrink-0"
                />
              ) : (
                <div
                  className="h-14 w-14 rounded-md flex items-center justify-center font-serif font-medium text-2xl shrink-0 border border-rule"
                  style={{ backgroundColor: accentColor, color: crestInk }}
                  aria-hidden="true"
                >
                  {institute.name?.[0]?.toUpperCase() || <School className="w-7 h-7" />}
                </div>
              )}

              <div>
                <p className="text-[11px] font-mono font-medium uppercase tracking-wider text-ink-muted">
                  Official Correspondence
                </p>
                <h1 className="font-serif text-2xl sm:text-3xl font-medium text-ink tracking-tight leading-tight">
                  {institute.name}
                </h1>
                {(institute.address || institute.contact_phone) && (
                  <p className="text-xs text-ink-muted mt-1 tnum">
                    {[institute.address, institute.contact_phone ? `Tel: ${institute.contact_phone}` : ""]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}
              </div>
            </div>

            <div className="sm:text-right shrink-0">
              <span
                className="inline-block px-2.5 py-1 border rounded text-[11px] font-mono font-semibold uppercase tracking-wider bg-paper"
                style={{ borderColor: accentColor, color: accentColor }}
              >
                {submissionRecord ? "Admission Slip" : "Application Form"}
              </span>
              <div className="text-xs font-mono text-ink-muted mt-1.5 tnum">
                {submissionRecord
                  ? `Ref: #${submissionRecord.referenceId}`
                  : `Session ${currentYear}-${String(currentYear + 1).slice(-2)}`}
              </div>
            </div>
          </div>

          {submissionRecord ? (
            /* Post-Submit Printable Admission Acknowledgement Slip */
            <div className="p-5 sm:p-9 space-y-6">
              <div className="bg-stamp-soft/70 border border-stamp/25 rounded-md p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 print-keep">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-stamp shrink-0 mt-0.5" />
                  <div>
                    <h2 className="font-serif text-xl font-medium text-ink">
                      Admission Acknowledgement Slip
                    </h2>
                    <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                      Your application for <strong>{submissionRecord.student_name}</strong> has been logged
                      with {institute.name}. Please save or print this slip for your records.
                    </p>
                  </div>
                </div>
                <div className="sm:text-right shrink-0 border-t sm:border-t-0 pt-3 sm:pt-0 border-stamp/20">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-ink-muted">
                    Status
                  </div>
                  <div className="text-xs font-semibold text-stamp mt-0.5">
                    Received · Pending Review
                  </div>
                </div>
              </div>

              {/* Recorded Particulars Ledger */}
              <div className="border border-rule rounded-md overflow-hidden print-keep">
                <div className="px-4 py-2.5 bg-paper border-b border-rule flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                    Submitted Applicant Particulars
                  </span>
                  <span className="text-xs font-mono text-ink-muted tnum">
                    {formatDate(submissionRecord.submittedAt)}
                  </span>
                </div>

                <dl className="divide-y divide-rule text-sm">
                  <div className="px-4 py-3 grid grid-cols-1 sm:grid-cols-3 gap-1">
                    <dt className="text-xs font-medium text-ink-muted">Acknowledgement ID</dt>
                    <dd className="sm:col-span-2 font-mono text-xs font-semibold text-ink tnum">
                      #{submissionRecord.referenceId}
                    </dd>
                  </div>
                  <div className="px-4 py-3 grid grid-cols-1 sm:grid-cols-3 gap-1">
                    <dt className="text-xs font-medium text-ink-muted">Student Name</dt>
                    <dd className="sm:col-span-2 font-serif text-base font-medium text-ink">
                      {submissionRecord.student_name}
                    </dd>
                  </div>
                  {submissionRecord.student_dob && (
                    <div className="px-4 py-3 grid grid-cols-1 sm:grid-cols-3 gap-1">
                      <dt className="text-xs font-medium text-ink-muted">Date of Birth</dt>
                      <dd className="sm:col-span-2 text-xs text-ink tnum">
                        {formatDate(submissionRecord.student_dob)}
                      </dd>
                    </div>
                  )}
                  <div className="px-4 py-3 grid grid-cols-1 sm:grid-cols-3 gap-1">
                    <dt className="text-xs font-medium text-ink-muted">Parent / Guardian</dt>
                    <dd className="sm:col-span-2 text-xs font-medium text-ink">
                      {submissionRecord.parent_name}
                    </dd>
                  </div>
                  <div className="px-4 py-3 grid grid-cols-1 sm:grid-cols-3 gap-1">
                    <dt className="text-xs font-medium text-ink-muted">WhatsApp Number</dt>
                    <dd className="sm:col-span-2 font-mono text-xs text-ink tnum">
                      +91 {submissionRecord.parent_phone}
                    </dd>
                  </div>
                  {submissionRecord.parent_email && (
                    <div className="px-4 py-3 grid grid-cols-1 sm:grid-cols-3 gap-1">
                      <dt className="text-xs font-medium text-ink-muted">Email Address</dt>
                      <dd className="sm:col-span-2 text-xs text-ink">{submissionRecord.parent_email}</dd>
                    </div>
                  )}
                  <div className="px-4 py-3 grid grid-cols-1 sm:grid-cols-3 gap-1">
                    <dt className="text-xs font-medium text-ink-muted">Preferred Batch</dt>
                    <dd className="sm:col-span-2 text-xs font-medium text-ink">
                      {submissionRecord.batch_label}
                    </dd>
                  </div>
                  {submissionRecord.address && (
                    <div className="px-4 py-3 grid grid-cols-1 sm:grid-cols-3 gap-1">
                      <dt className="text-xs font-medium text-ink-muted">Address</dt>
                      <dd className="sm:col-span-2 text-xs text-ink">{submissionRecord.address}</dd>
                    </div>
                  )}
                </dl>
              </div>

              <div className="bg-paper border border-rule rounded-md p-4 text-xs text-ink-muted leading-relaxed print-keep">
                <p>
                  A confirmation has been queued for your WhatsApp number{" "}
                  <span className="font-mono font-semibold text-ink tnum">
                    +91 {submissionRecord.parent_phone}
                  </span>
                  . Attendance alerts, fee receipts, and report cards will also arrive on this number
                  once enrollment is finalized.
                </p>
                <p className="mt-2">
                  For schedule inquiries, contact{" "}
                  <span className="font-semibold text-ink">
                    {institute.contact_phone || "the institute office"}
                  </span>
                  .
                </p>
              </div>

              {/* Print & Reset Controls */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-rule no-print">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center justify-center gap-2 px-5 min-h-[44px] rounded-md bg-stamp hover:bg-stamp-hover text-white text-sm font-semibold"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print Acknowledgement</span>
                </button>

                <button
                  type="button"
                  onClick={handleResetForm}
                  className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-md border border-rule bg-paper hover:bg-well text-ink text-xs font-semibold"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Submit Another Application</span>
                </button>
              </div>
            </div>
          ) : (
            /* Numbered Official Application for Admission Folio */
            <form onSubmit={handleSubmit} className="p-5 sm:p-9 space-y-8" noValidate>
              <div className="border-b border-rule pb-4">
                <h2 className="font-serif text-xl sm:text-2xl font-medium text-ink">
                  Application for Admission
                </h2>
                <p className="text-xs sm:text-sm text-ink-muted mt-1 leading-relaxed">
                  Complete the particulars below for official student registration with {institute.name}.
                  Fields marked with <span className="text-terracotta font-semibold">*</span> are required.
                </p>
              </div>

              {/* Section 01: Student Particulars */}
              <fieldset className="space-y-4">
                <legend className="flex items-center gap-2.5 text-xs font-semibold uppercase tracking-wider text-ink">
                  <span className="px-2 py-0.5 rounded bg-well border border-rule font-mono text-[11px] text-ink-muted">
                    01
                  </span>
                  <span>Student Particulars</span>
                </legend>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="student_name" className="block text-xs font-semibold text-ink">
                      Student Full Name <span className="text-terracotta">*</span>
                    </label>
                    <input
                      id="student_name"
                      name="student_name"
                      type="text"
                      required
                      autoComplete="name"
                      value={formData.student_name}
                      onChange={(e) => setFormData({ ...formData, student_name: e.target.value })}
                      placeholder="e.g. Ananya Roy"
                      className="w-full min-h-[44px] px-3 py-2 bg-sheet border border-rule rounded-md text-base sm:text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-stamp focus:ring-1 focus:ring-stamp/20"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="student_dob" className="block text-xs font-semibold text-ink">
                      Date of Birth
                    </label>
                    <input
                      id="student_dob"
                      name="student_dob"
                      type="date"
                      value={formData.student_dob}
                      onChange={(e) => setFormData({ ...formData, student_dob: e.target.value })}
                      className="w-full min-h-[44px] px-3 py-2 bg-sheet border border-rule rounded-md text-base sm:text-sm text-ink tnum focus:outline-none focus:border-stamp focus:ring-1 focus:ring-stamp/20"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="address" className="block text-xs font-semibold text-ink">
                    Residential Address
                  </label>
                  <input
                    id="address"
                    name="address"
                    type="text"
                    autoComplete="street-address"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    placeholder="House number, street, locality, city"
                    className="w-full min-h-[44px] px-3 py-2 bg-sheet border border-rule rounded-md text-base sm:text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-stamp focus:ring-1 focus:ring-stamp/20"
                  />
                </div>
              </fieldset>

              <div className="border-t border-rule" />

              {/* Section 02: Guardian & WhatsApp Correspondence */}
              <fieldset className="space-y-4">
                <legend className="flex items-center gap-2.5 text-xs font-semibold uppercase tracking-wider text-ink">
                  <span className="px-2 py-0.5 rounded bg-well border border-rule font-mono text-[11px] text-ink-muted">
                    02
                  </span>
                  <span>Guardian &amp; WhatsApp Correspondence</span>
                </legend>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="parent_name" className="block text-xs font-semibold text-ink">
                      Parent / Guardian Full Name <span className="text-terracotta">*</span>
                    </label>
                    <input
                      id="parent_name"
                      name="parent_name"
                      type="text"
                      required
                      value={formData.parent_name}
                      onChange={(e) => setFormData({ ...formData, parent_name: e.target.value })}
                      placeholder="e.g. Subhash Roy"
                      className="w-full min-h-[44px] px-3 py-2 bg-sheet border border-rule rounded-md text-base sm:text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-stamp focus:ring-1 focus:ring-stamp/20"
                    />
                  </div>

                  <PhoneInputIN
                    id="parent_phone"
                    name="parent_phone"
                    label="Guardian WhatsApp Number"
                    required
                    value={formData.parent_phone}
                    onChange={(digits) => {
                      setFormData({ ...formData, parent_phone: digits });
                      if (phoneError && isValidIndianMobile(digits)) {
                        setPhoneError("");
                      }
                    }}
                    onBlurValidate={handlePhoneBlur}
                    error={phoneError}
                    helperText="Used for daily attendance alerts, fee receipts, and report cards."
                  />
                </div>

                {/* Clear WhatsApp Opt-In Correspondence Notice */}
                <div className="bg-paper border border-rule border-l-[3px] border-l-stamp rounded-md p-3.5 flex items-start gap-3">
                  <MessageSquare className="w-4 h-4 text-stamp shrink-0 mt-0.5" />
                  <p className="text-xs text-ink-muted leading-relaxed">
                    <strong className="text-ink">WhatsApp Correspondence Opt-In:</strong> By submitting
                    this application, you authorize {institute.name} to send admission status updates,
                    daily attendance alerts, fee receipts, and exam report cards to this WhatsApp mobile
                    number.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="parent_email" className="block text-xs font-semibold text-ink">
                    Parent Email Address <span className="text-ink-subtle font-normal">(Optional)</span>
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
                    className="w-full min-h-[44px] px-3 py-2 bg-sheet border border-rule rounded-md text-base sm:text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-stamp focus:ring-1 focus:ring-stamp/20"
                  />
                </div>
              </fieldset>

              <div className="border-t border-rule" />

              {/* Section 03: Batch Selection & Notes */}
              <fieldset className="space-y-4">
                <legend className="flex items-center gap-2.5 text-xs font-semibold uppercase tracking-wider text-ink">
                  <span className="px-2 py-0.5 rounded bg-well border border-rule font-mono text-[11px] text-ink-muted">
                    03
                  </span>
                  <span>Batch Selection &amp; Academic Notes</span>
                </legend>

                <div className="space-y-1.5">
                  <label htmlFor="batch_id" className="block text-xs font-semibold text-ink">
                    Preferred Batch / Course
                  </label>
                  <select
                    id="batch_id"
                    name="batch_id"
                    value={formData.batch_id}
                    onChange={(e) => setFormData({ ...formData, batch_id: e.target.value })}
                    className="w-full min-h-[44px] px-3 py-2 bg-sheet border border-rule rounded-md text-base sm:text-sm text-ink focus:outline-none focus:border-stamp focus:ring-1 focus:ring-stamp/20"
                  >
                    <option value="">General Enrollment (Counselor will assign)</option>
                    {batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} {b.academic_year ? `(${b.academic_year})` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="notes" className="block text-xs font-semibold text-ink">
                    Academic Background or Timing Preferences{" "}
                    <span className="text-ink-subtle font-normal">(Optional)</span>
                  </label>
                  <textarea
                    id="notes"
                    name="notes"
                    rows={3}
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    placeholder="e.g. Current class/school, target exam, preferred morning or evening batch timing"
                    className="w-full px-3 py-2.5 bg-sheet border border-rule rounded-md text-base sm:text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-stamp focus:ring-1 focus:ring-stamp/20 resize-y"
                  />
                </div>
              </fieldset>

              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 p-3.5 bg-terracotta-soft border border-terracotta/25 rounded-md text-terracotta text-xs font-medium"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="pt-2 border-t border-rule flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <p className="text-xs text-ink-muted">
                  An acknowledgement slip will be generated immediately upon submission.
                </p>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full sm:w-auto min-h-[48px] px-6 py-2.5 rounded-md bg-stamp hover:bg-stamp-hover text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50 shrink-0"
                >
                  {submitting ? (
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <span>Submit Admission Application</span>
                      <Send className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </main>

      {/* Quiet Institute-Scoped Footer (Zero SaaS Marketing Chrome) */}
      <footer className="max-w-3xl mx-auto w-full pt-5 text-center text-xs text-ink-subtle no-print">
        {institute.name} · Official Student Admission Desk
      </footer>
    </div>
  );
}
