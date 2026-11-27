"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { CheckCircle2, AlertCircle, Send, ChevronDown, ArrowRight } from "lucide-react";
import PhoneInputIN, { isValidIndianMobile } from "@/components/ui/PhoneInputIN";

const STUDENT_BANDS = ["Under 50", "50-200", "200-500", "500+"];

export default function DemoRequestSection({ preselectedPlan = "" }) {
  const [formData, setFormData] = useState({
    institute_name: "",
    contact_name: "",
    contact_phone: "",
    contact_email: "",
    student_count_estimate: "50-200",
    notes: preselectedPlan ? `Interested in ${preselectedPlan} plan` : "",
  });

  const [showOptional, setShowOptional] = useState(Boolean(preselectedPlan));
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState("");

  useEffect(() => {
    let urlPlan = "";
    try {
      const searchParams = new URLSearchParams(window.location.search);
      urlPlan = searchParams.get("plan") || "";
      if (!urlPlan && window.location.hash.includes("?plan=")) {
        urlPlan = new URLSearchParams(window.location.hash.split("?")[1]).get("plan") || "";
      }
    } catch {}
    const planLabel = preselectedPlan || urlPlan;
    if (planLabel) {
      setShowOptional(true);
      setFormData((prev) => ({
        ...prev,
        notes: `Interested in ${planLabel} plan`,
      }));
    }
  }, [preselectedPlan]);

  function validateField(name, val) {
    if (name === "institute_name") {
      return val.trim().length >= 2 ? "" : "Enter your institute or tuition name.";
    }
    if (name === "contact_name") {
      return val.trim().length >= 2 ? "" : "Enter your full name.";
    }
    if (name === "contact_phone") {
      return isValidIndianMobile(val)
        ? ""
        : "Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.";
    }
    return "";
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const nextErrors = {
      institute_name: validateField("institute_name", formData.institute_name),
      contact_name: validateField("contact_name", formData.contact_name),
      contact_phone: validateField("contact_phone", formData.contact_phone),
    };
    setErrors(nextErrors);

    if (Object.values(nextErrors).some(Boolean)) {
      return;
    }

    setLoading(true);
    setSubmitError("");

    try {
      const payload = {
        ...formData,
        contact_phone: `+91${formData.contact_phone}`,
      };
      const res = await fetch("/api/demo-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data?.error || "Failed to submit walkthrough request.");
      }

      setSubmitted(true);
    } catch (err) {
      setSubmitError(err.message || "Unable to submit request right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section
      id="demo"
      className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto border-t border-rule"
    >
      <div className="bg-sheet border border-rule-strong rounded-lg p-6 sm:p-10 shadow-sm">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5 space-y-5">
            <span className="text-xs font-mono font-semibold uppercase tracking-wider text-stamp block">
              Guided 15-Minute Walkthrough
            </span>
            <h2 className="font-serif text-3xl sm:text-4xl font-medium text-ink tracking-tight leading-tight">
              Walk through your batch structure before switching
            </h2>
            <p className="text-sm text-ink-muted leading-relaxed">
              Share your institute name and WhatsApp mobile number. We will confirm your Meta Business number readiness, preview Excel student import, and walk through fee autopilot rules.
            </p>

            <ul className="space-y-3 pt-2 text-sm text-ink">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-stamp shrink-0 mt-1" />
                <span>Live demonstration of Teacher Roll-Call &amp; Parent Auto-Desk</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-stamp shrink-0 mt-1" />
                <span>Meta WhatsApp Cloud API phone number &amp; OTP guidance</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-stamp shrink-0 mt-1" />
                <span>Review custom fee receipt &amp; report card letterhead</span>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-7 bg-paper border border-rule rounded-lg p-5 sm:p-7">
            {submitted ? (
              <div className="py-6 space-y-4">
                <div className="w-11 h-11 rounded-md bg-stamp-soft text-stamp flex items-center justify-center border border-stamp/20">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <h3 className="font-serif text-2xl font-medium text-ink">
                  Walkthrough request recorded for {formData.institute_name}
                </h3>
                <p className="text-sm text-ink-muted leading-relaxed tnum">
                  We have logged your mobile number <strong>+91 {formData.contact_phone}</strong>{" "}
                  ({formData.student_count_estimate} students). Want to explore the workspace right now?
                </p>
                <div className="flex flex-wrap gap-3 pt-2">
                  <Link
                    href="/signup"
                    className="btn-folio inline-flex items-center gap-2 px-5 min-h-[44px] rounded-md bg-stamp hover:bg-stamp-hover text-white text-xs sm:text-sm font-semibold"
                  >
                    <span>Start 14-Day Trial Now</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setSubmitted(false)}
                    className="px-4 min-h-[44px] rounded-md border border-rule bg-sheet text-xs font-semibold text-ink hover:bg-well"
                  >
                    Submit Another Request
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="demo-institute" className="block text-xs font-semibold text-ink">
                      Institute / Coaching Name *
                    </label>
                    <input
                      id="demo-institute"
                      type="text"
                      autoComplete="organization"
                      required
                      value={formData.institute_name}
                      onChange={(e) =>
                        setFormData((p) => ({ ...p, institute_name: e.target.value }))
                      }
                      onBlur={() =>
                        setErrors((e) => ({
                          ...e,
                          institute_name: validateField("institute_name", formData.institute_name),
                        }))
                      }
                      placeholder="e.g. Sankalp Science Academy"
                      className={`w-full bg-sheet border rounded-md px-3 min-h-[44px] text-base sm:text-sm text-ink placeholder:text-ink-subtle focus:outline-none ${
                        errors.institute_name
                          ? "border-terracotta"
                          : "border-rule focus:border-stamp"
                      }`}
                    />
                    {errors.institute_name && (
                      <p className="text-xs text-terracotta" role="alert">
                        {errors.institute_name}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="demo-contact-name" className="block text-xs font-semibold text-ink">
                      Your Full Name *
                    </label>
                    <input
                      id="demo-contact-name"
                      type="text"
                      autoComplete="name"
                      required
                      value={formData.contact_name}
                      onChange={(e) =>
                        setFormData((p) => ({ ...p, contact_name: e.target.value }))
                      }
                      onBlur={() =>
                        setErrors((e) => ({
                          ...e,
                          contact_name: validateField("contact_name", formData.contact_name),
                        }))
                      }
                      placeholder="e.g. Rajesh Sharma"
                      className={`w-full bg-sheet border rounded-md px-3 min-h-[44px] text-base sm:text-sm text-ink placeholder:text-ink-subtle focus:outline-none ${
                        errors.contact_name
                          ? "border-terracotta"
                          : "border-rule focus:border-stamp"
                      }`}
                    />
                    {errors.contact_name && (
                      <p className="text-xs text-terracotta" role="alert">
                        {errors.contact_name}
                      </p>
                    )}
                  </div>
                </div>

                <PhoneInputIN
                  id="demo-phone"
                  name="contact_phone"
                  required
                  value={formData.contact_phone}
                  onChange={(digits) =>
                    setFormData((p) => ({ ...p, contact_phone: digits }))
                  }
                  onBlurValidate={(digits) =>
                    setErrors((e) => ({
                      ...e,
                      contact_phone: validateField("contact_phone", digits),
                    }))
                  }
                  error={errors.contact_phone}
                  helperText="Used only to share your walkthrough link and a sample WhatsApp alert. No spam calls."
                />

                <div className="space-y-1.5">
                  <span id="demo-student-band-label" className="block text-xs font-semibold text-ink">
                    Approximate Active Students
                  </span>
                  <div
                    role="group"
                    aria-labelledby="demo-student-band-label"
                    className="grid grid-cols-2 sm:grid-cols-4 gap-2"
                  >
                    {STUDENT_BANDS.map((band) => {
                      const active = formData.student_count_estimate === band;
                      return (
                        <button
                          key={band}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            setFormData((p) => ({ ...p, student_count_estimate: band }))
                          }
                          className={`min-h-[44px] px-2 rounded-md border text-xs font-semibold tnum ${
                            active
                              ? "bg-stamp text-white border-stamp"
                              : "bg-sheet text-ink border-rule hover:bg-well"
                          }`}
                        >
                          {band}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <button
                    type="button"
                    aria-expanded={showOptional}
                    onClick={() => setShowOptional((v) => !v)}
                    className="inline-flex items-center gap-1 min-h-[44px] sm:min-h-[32px] text-xs font-medium text-ink-muted hover:text-ink"
                  >
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${
                        showOptional ? "rotate-180" : ""
                      }`}
                    />
                    <span>Add work email or specific question (optional)</span>
                  </button>

                  {showOptional && (
                    <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-rule animate-fade-in">
                      <input
                        id="demo-contact-email"
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        aria-label="Work email (optional)"
                        value={formData.contact_email}
                        onChange={(e) =>
                          setFormData((p) => ({ ...p, contact_email: e.target.value }))
                        }
                        placeholder="Work email (optional)"
                        className="w-full bg-sheet border border-rule rounded-md px-3 min-h-[44px] text-base sm:text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-stamp"
                      />
                      <input
                        id="demo-notes"
                        type="text"
                        aria-label="Batch focus or timeline note (optional)"
                        value={formData.notes}
                        onChange={(e) =>
                          setFormData((p) => ({ ...p, notes: e.target.value }))
                        }
                        placeholder="Batch focus or timeline note"
                        className="w-full bg-sheet border border-rule rounded-md px-3 min-h-[44px] text-base sm:text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-stamp"
                      />
                    </div>
                  )}
                </div>

                {submitError && (
                  <div
                    className="p-3 bg-terracotta-soft border border-terracotta/25 rounded-md text-xs text-terracotta flex items-center gap-2"
                    role="alert"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{submitError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="btn-folio w-full min-h-[48px] bg-stamp hover:bg-stamp-hover disabled:opacity-50 text-white font-semibold text-sm rounded-md flex items-center justify-center gap-2"
                >
                  <Send className="w-4 h-4" />
                  <span>{loading ? "Submitting Request..." : "Book 15-Min Walkthrough"}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
