"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { CheckCircle2, ArrowRight, ChevronDown, Phone } from "lucide-react";
import { BRAND_FACTS } from "@/lib/content";
import PhoneInputIN, { isValidIndianMobile } from "@/components/ui/PhoneInputIN";
import ProgressButton from "@/components/ui/ProgressButton";
import PillGlide from "@/components/ui/PillGlide";
import Reveal from "@/components/ui/Reveal";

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
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState("");

  useEffect(() => {
    const syncPlanFromLocation = () => {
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
    };

    syncPlanFromLocation();
    window.addEventListener("hashchange", syncPlanFromLocation);
    return () => window.removeEventListener("hashchange", syncPlanFromLocation);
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

  async function submitRequest() {
    const nextErrors = {
      institute_name: validateField("institute_name", formData.institute_name),
      contact_name: validateField("contact_name", formData.contact_name),
      contact_phone: validateField("contact_phone", formData.contact_phone),
    };
    setErrors(nextErrors);

    if (Object.values(nextErrors).some(Boolean)) {
      throw new Error("Check the highlighted fields and try again.");
    }

    setSubmitError("");
    const payload = {
      ...formData,
      contact_phone: `+91${formData.contact_phone}`,
    };
    const res = await fetch("/api/demo-requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      throw new Error(data?.error || "Failed to submit walkthrough request.");
    }

    setSubmitted(true);
  }

  const inputClass = "field";

  return (
    <section id="demo" className="border-t border-light/10 py-16 sm:py-24">
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-14">
          <Reveal className="lg:col-span-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
              Walkthrough
            </p>
            <h2 className="mt-3 text-[32px] font-extrabold leading-[1.02] tracking-[-0.03em] text-light sm:text-[52px]">
              Rather see it first?
            </h2>
            <p className="mt-4 max-w-md text-base leading-relaxed text-light-muted sm:text-lg">
              Give us your institute name and mobile number. We will call at a time you
              pick and show a live roll-call.
            </p>

            <ul className="mt-8 space-y-3 border-t border-light/10 pt-6 text-sm text-light sm:text-base">
              {[
                "15 minutes, on the phone",
                "We help with your WhatsApp number setup",
                "No pressure, no card details",
              ].map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal delay={100} className="lg:col-span-7">
            <div className="rounded-[10px] border border-light/10 bg-surface-1 p-5 sm:p-8">
              {submitted ? (
                <div className="space-y-4 py-4">
                  <div className="flex h-11 w-11 items-center justify-center rounded-md border border-accent/30 bg-accent-soft text-accent">
                    <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <h3 className="text-2xl font-extrabold tracking-[-0.02em] text-light sm:text-[28px]">
                    Walkthrough request recorded for {formData.institute_name}
                  </h3>
                  <p className="text-sm leading-relaxed text-light-muted sm:text-base tnum">
                    We have logged your mobile number <strong className="text-light">+91 {formData.contact_phone}</strong>{" "}
                    ({formData.student_count_estimate} students). Want to explore the workspace right now?
                  </p>
                  <div className="flex flex-wrap gap-3 pt-2">
                    <Link
                      href="/pricing"
                      className="inline-flex min-h-[48px] items-center gap-2 rounded-md bg-light px-5 text-sm font-bold text-deep hover:bg-light/90"
                    >
                      <span>Compare plans</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    {BRAND_FACTS.supportPhone ? (
                      <a
                        href={`tel:${BRAND_FACTS.supportPhone.replace(/\s+/g, "")}`}
                        className="inline-flex min-h-[48px] items-center gap-2 rounded-md border border-light/20 bg-surface-2 px-4 text-sm font-semibold text-light hover:bg-surface-3"
                      >
                        <Phone className="h-4 w-4 text-accent" aria-hidden="true" />
                        <span className="tnum">Call {BRAND_FACTS.supportPhone}</span>
                      </a>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => {
                        setSubmitted(false);
                        setErrors({});
                        setSubmitError("");
                        setFormData({
                          institute_name: "",
                          contact_name: "",
                          contact_phone: "",
                          contact_email: "",
                          student_count_estimate: "50-200",
                          notes: "",
                        });
                      }}
                      className="inline-flex min-h-[48px] items-center rounded-md border border-light/20 bg-deep px-4 text-sm font-semibold text-light hover:bg-surface-2"
                    >
                      Submit another request
                    </button>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={(e) => e.preventDefault()}
                  noValidate
                  className="space-y-5"
                >
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label htmlFor="demo-institute" className="block text-xs font-semibold text-light">
                        Institute or coaching name *
                      </label>
                      <input
                        id="demo-institute"
                        type="text"
                        autoComplete="organization"
                        required
                        value={formData.institute_name}
                        onChange={(e) => {
                          setFormData((p) => ({ ...p, institute_name: e.target.value }));
                          if (errors.institute_name) {
                            setErrors((prev) => ({ ...prev, institute_name: "" }));
                          }
                        }}
                        onBlur={() =>
                          setErrors((e) => ({
                            ...e,
                            institute_name: validateField("institute_name", formData.institute_name),
                          }))
                        }
                        placeholder="e.g. Sankalp Science Academy"
                        aria-invalid={Boolean(errors.institute_name)}
                        className={inputClass}
                      />
                      {errors.institute_name && (
                        <p className="text-xs font-medium text-danger" role="alert">
                          {errors.institute_name}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="demo-contact-name" className="block text-xs font-semibold text-light">
                        Your full name *
                      </label>
                      <input
                        id="demo-contact-name"
                        type="text"
                        autoComplete="name"
                        required
                        value={formData.contact_name}
                        onChange={(e) => {
                          setFormData((p) => ({ ...p, contact_name: e.target.value }));
                          if (errors.contact_name) {
                            setErrors((prev) => ({ ...prev, contact_name: "" }));
                          }
                        }}
                        onBlur={() =>
                          setErrors((e) => ({
                            ...e,
                            contact_name: validateField("contact_name", formData.contact_name),
                          }))
                        }
                        placeholder="e.g. Rajesh Sharma"
                        aria-invalid={Boolean(errors.contact_name)}
                        className={inputClass}
                      />
                      {errors.contact_name && (
                        <p className="text-xs font-medium text-danger" role="alert">
                          {errors.contact_name}
                        </p>
                      )}
                    </div>
                  </div>

                  <PhoneInputIN
                    id="demo-phone"
                    name="contact_phone"
                    label="WhatsApp mobile number"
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

                  <div className="space-y-2">
                    <span id="demo-student-band-label" className="block text-xs font-semibold text-light">
                      Approximate active students
                    </span>
                    <PillGlide
                      ariaLabel="Approximate active students"
                      items={STUDENT_BANDS.map((band) => ({ value: band, label: band }))}
                      value={formData.student_count_estimate}
                      onChange={(band) =>
                        setFormData((p) => ({ ...p, student_count_estimate: band }))
                      }
                    />
                  </div>

                  <div>
                    <button
                      type="button"
                      aria-expanded={showOptional}
                      onClick={() => setShowOptional((v) => !v)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-light-muted hover:text-light"
                    >
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-150 ${
                          showOptional ? "rotate-180" : ""
                        }`}
                        aria-hidden="true"
                      />
                      <span>Add work email or specific question (optional)</span>
                    </button>

                    {showOptional && (
                      <div className="faq-panel mt-2 grid grid-cols-1 gap-3 border-t border-light/10 pt-4 sm:grid-cols-2">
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
                          className="field"
                        />
                        <input
                          id="demo-notes"
                          type="text"
                          aria-label="Batch focus or timeline note (optional)"
                          value={formData.notes}
                          onChange={(e) => setFormData((p) => ({ ...p, notes: e.target.value }))}
                          placeholder="Batch focus or timeline note"
                          className="field"
                        />
                      </div>
                    )}
                  </div>

                  {submitError && (
                    <p className="text-xs font-medium text-danger" role="alert">
                      {submitError}
                    </p>
                  )}

                  <ProgressButton
                    type="submit"
                    onClick={submitRequest}
                    onError={(err) => setSubmitError(err.message || "Unable to submit request right now.")}
                    loadingLabel="Sending"
                    successLabel="Request sent"
                    progressMs={700}
                    className="w-full"
                  >
                    Request a call
                  </ProgressButton>
                </form>
              )}
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
