import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import MarketingNavbar from "@/components/marketing/MarketingNavbar";
import MarketingFooter from "@/components/marketing/MarketingFooter";
import CookieSettingsTrigger from "@/components/CookieSettingsTrigger";
import { BRAND_FACTS } from "@/lib/content";

export const metadata = {
  title: "Privacy Policy",
  description:
    `Privacy Policy for ${BRAND_FACTS.name} explaining institutional data handling, Meta WhatsApp Cloud API utility messaging, soft deletion, and parent rights.`,
  alternates: {
    canonical: "/privacy",
  },
};

const SECTIONS = [
  { id: "section-1", title: "1. Information We Collect" },
  { id: "section-2", title: "2. How We Use Information" },
  { id: "section-3", title: "3. WhatsApp Business API, Opt-In & Opt-Out" },
  { id: "section-4", title: "4. Data Retention, Deletion Requests & Rights" },
  { id: "section-5", title: "5. Cookies, Local Storage & Analytics" },
  { id: "section-6", title: "6. Contact Us, Legal Entity & Grievance Officer" },
];

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-deep text-light flex flex-col justify-between">
      <div>
        <MarketingNavbar />

        <main id="main-content" className="py-10 sm:py-16 px-4 sm:px-6 lg:px-8">
          <article className="max-w-4xl mx-auto">
            {/* Back navigation & Effective Date */}
            <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
              <Link
                href="/"
                className="inline-flex items-center gap-2 text-sm font-semibold text-light-muted hover:text-light min-h-[44px]"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Home</span>
              </Link>
              <span className="tnum text-xs font-semibold text-light-muted bg-surface-2 border border-light/10 px-2.5 py-1 rounded-full">
                Effective Date: {BRAND_FACTS.effectiveLegalDate}
              </span>
            </div>

            {/* Document Header */}
            <header className="mb-10 border-b border-light/10 pb-8">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-accent-soft border border-accent/25 text-accent text-[11px] font-semibold uppercase tracking-[0.12em] mb-3">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Data Protection &amp; Privacy</span>
              </div>
              <h1 className="font-extrabold text-[36px] sm:text-[56px] leading-[0.98] tracking-[-0.03em] text-light mb-4">
                Privacy Policy
              </h1>
              <p className="text-light-muted text-sm sm:text-base leading-[1.65]">
                {BRAND_FACTS.name} is a software product operated by {BRAND_FACTS.legalEntity}. This Privacy Policy explains how {BRAND_FACTS.name} collects, uses, protects, and handles personal data when coaching institutes, educators, parents, and students interact with our WhatsApp automation and institute management portal.
              </p>
            </header>

            {/* Clickable Section Index */}
            <nav
              aria-label="Privacy policy sections"
              className="mb-10 border-y border-light/10 py-5"
            >
              <span className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted mb-3">
                Document Index
              </span>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-medium">
                {SECTIONS.map((sec) => (
                  <li key={sec.id}>
                    <a
                      href={`#${sec.id}`}
                      className="inline-flex min-h-[44px] items-center text-light hover:text-accent underline-offset-4 hover:underline"
                    >
                      {sec.title}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>

            {/* Legal Sections */}
            <div className="space-y-6 text-sm sm:text-base text-light leading-[1.65]">
              <section
                id="section-1"
                className="scroll-mt-24 border-t border-light/10 pt-6"
              >
                <h2 className="mb-3 text-[22px] font-extrabold tracking-[-0.01em] text-light sm:text-[26px]">
                  1. Information We Collect
                </h2>
                <p className="text-light-muted mb-3">
                  When an institute onboards with us or registers student profiles, we collect only the data necessary to provide institute administration and automated communications:
                </p>
                <ul className="list-disc pl-5 space-y-2 text-light-muted">
                  <li>
                    <strong className="text-light font-semibold">Institute Data:</strong> Institute name, administrator name, contact phone number, billing details, and Meta WhatsApp Business credentials (stored securely on the server).
                  </li>
                  <li>
                    <strong className="text-light font-semibold">Student &amp; Parent Data:</strong> Student full name, roll number, batch assignment, parent or guardian mobile number, and optional student email address.
                  </li>
                  <li>
                    <strong className="text-light font-semibold">Academic &amp; Financial Records:</strong> Attendance sessions (present, absent, or late status), assessment marks, fee invoices, payment receipts, and due dates.
                  </li>
                  <li>
                    <strong className="text-light font-semibold">Communication Logs:</strong> Timestamps, message template types, message delivery status (delivered, read, or failed), and WhatsApp message job identifiers.
                  </li>
                </ul>
              </section>

              <section
                id="section-2"
                className="scroll-mt-24 border-t border-light/10 pt-6"
              >
                <h2 className="mb-3 text-[22px] font-extrabold tracking-[-0.01em] text-light sm:text-[26px]">
                  2. How We Use Information
                </h2>
                <p className="text-light-muted mb-3">
                  Data collected is strictly utilized to operate institutional features and notify authorized recipients:
                </p>
                <ul className="list-disc pl-5 space-y-2 text-light-muted">
                  <li>
                    Dispatching absent alerts directly to verified parent WhatsApp numbers when attendance is marked.
                  </li>
                  <li>
                    Delivering periodic fee reminders, automated payment receipts, and examination scorecards.
                  </li>
                  <li>
                    Enabling multi-tenant isolation so each institute can only view and manage its own students and batches.
                  </li>
                  <li>
                    Maintaining system health, quota governance, and platform audit trails.
                  </li>
                </ul>
                <p className="mt-4 pt-3 border-t border-light/10 text-light font-semibold text-sm">
                  We never sell, rent, or monetize student or parent phone numbers to advertisers or third-party brokers.
                </p>
              </section>

              <section
                id="section-3"
                className="scroll-mt-24 border-t border-light/10 pt-6"
              >
                <h2 className="mb-3 text-[22px] font-extrabold tracking-[-0.01em] text-light sm:text-[26px]">
                  3. WhatsApp Business API, Opt-In &amp; Opt-Out
                </h2>
                <p className="text-light-muted mb-3">
                  WhatsApp notifications are delivered via the official Meta WhatsApp Business API (through Meta-approved Business Solution Providers) under {BRAND_FACTS.legalEntity}&apos;s Meta Business Portfolio, displaying {BRAND_FACTS.name} (or the institute&apos;s own verified display name on applicable plans) to parents:
                </p>
                <ul className="list-disc pl-5 space-y-2 text-light-muted">
                  <li>
                    Messages are sent exclusively through approved Meta message utility templates (such as attendance alerts, test reports, and fee receipts).
                  </li>
                  <li>
                    Meta system tokens and phone number IDs are stored with strict database isolation (Row Level Security and service role segregation) and are never exposed to browser clients.
                  </li>
                  <li>
                    <strong className="text-light font-semibold">Parent Opt-In:</strong> Coaching institutes obtain parent or guardian consent to receive attendance, marks, fee receipt, and academic updates on WhatsApp during student admission or registration.
                  </li>
                  <li>
                    <strong className="text-light font-semibold">Opt-Out (STOP):</strong> Parents can opt out of automated WhatsApp messages at any time by replying <strong className="text-light font-semibold">STOP</strong> on WhatsApp, notifying their coaching institute administrator, or emailing{" "}
                    <a
                      href={`mailto:${BRAND_FACTS.supportEmail}`}
                      className="text-accent font-medium underline underline-offset-4 hover:text-accent-hover"
                    >
                      {BRAND_FACTS.supportEmail}
                    </a>
                    .
                  </li>
                </ul>
              </section>

              <section
                id="section-4"
                className="scroll-mt-24 border-t border-light/10 pt-6"
              >
                <h2 className="mb-3 text-[22px] font-extrabold tracking-[-0.01em] text-light sm:text-[26px]">
                  4. Data Retention, Deletion Requests &amp; Rights
                </h2>
                <p className="text-light-muted mb-3">
                  Institutes maintain complete authority over their student databases:
                </p>
                <ul className="list-disc pl-5 space-y-2 text-light-muted">
                  <li>
                    <strong className="text-light font-semibold">Soft Deletion:</strong> Students removed from the active roster are soft-deleted with reversible recovery safeguards, preventing inadvertent data loss.
                  </li>
                  <li>
                    <strong className="text-light font-semibold">Data Deletion Request:</strong> Parents or institute administrators can request permanent deletion of student or guardian data by contacting their institute admin or emailing{" "}
                    <a
                      href={`mailto:${BRAND_FACTS.supportEmail}`}
                      className="text-accent font-medium underline underline-offset-4 hover:text-accent-hover"
                    >
                      {BRAND_FACTS.supportEmail}
                    </a>{" "}
                    with the subject &quot;Data Deletion Request&quot; along with the student name, phone number, and institute name. Verified requests are processed within 30 days.
                  </li>
                  <li>
                    <strong className="text-light font-semibold">Access &amp; Correction:</strong> Parents can contact their institute administrator to update phone numbers or verify attendance history.
                  </li>
                </ul>
              </section>

              <section
                id="section-5"
                className="scroll-mt-24 border-t border-light/10 pt-6"
              >
                <h2 className="mb-3 text-[22px] font-extrabold tracking-[-0.01em] text-light sm:text-[26px]">
                  5. Cookies, Local Storage &amp; Analytics
                </h2>
                <p className="text-light-muted mb-3">
                  We minimize browser storage and never run third-party advertising trackers:
                </p>
                <ul className="list-disc pl-5 space-y-2 text-light-muted">
                  <li>
                    <strong className="text-light font-semibold">Essential Storage:</strong> Required for Supabase sign-in sessions, security protections, and saving your cookie consent selection.
                  </li>
                  <li>
                    <strong className="text-light font-semibold">Optional Analytics:</strong> Privacy-friendly pageview analytics stay completely disabled until you explicitly opt in through our Cookie Settings banner or modal.
                  </li>
                </ul>
                <div className="mt-4">
                  <CookieSettingsTrigger
                    label="Open Cookie Settings"
                    className="inline-flex min-h-[44px] items-center rounded-md border border-light/20 bg-surface-1 px-4 text-sm font-semibold text-light hover:border-accent/40 hover:bg-surface-2"
                  />
                </div>
              </section>

              <section
                id="section-6"
                className="scroll-mt-24 border-t border-light/10 pt-6"
              >
                <h2 className="mb-3 text-[22px] font-extrabold tracking-[-0.01em] text-light sm:text-[26px]">
                  6. Contact Us, Legal Entity &amp; Grievance Officer
                </h2>
                <p className="text-light-muted mb-4">
                  Parents and students requesting access, correction, or deletion of academic or contact records should reach out directly to their respective coaching institute administrator or email our privacy desk below. Institute administrators or prospective partners can also reach us via the{" "}
                  <Link
                    href="/#demo"
                    className="text-accent font-medium underline underline-offset-4 hover:text-accent-hover"
                  >
                    platform onboarding walkthrough channel
                  </Link>
                  .
                </p>
                <div className="bg-surface-2 border border-light/10 rounded-[10px] p-4 text-sm text-light space-y-1.5">
                  <p>
                    <span className="text-light-muted">Legal Entity:</span>{" "}
                    <strong className="font-semibold">{BRAND_FACTS.legalEntity}</strong>
                  </p>
                  <p>
                    <span className="text-light-muted">Product:</span>{" "}
                    <strong className="font-semibold">{BRAND_FACTS.name}</strong>
                  </p>
                  <p>
                    <span className="text-light-muted">Support &amp; Privacy Email:</span>{" "}
                    <a
                      href={`mailto:${BRAND_FACTS.supportEmail}`}
                      className="text-accent font-medium underline underline-offset-4 hover:text-accent-hover"
                    >
                      {BRAND_FACTS.supportEmail}
                    </a>
                  </p>
                  {BRAND_FACTS.supportPhone ? (
                    <p>
                      <span className="text-light-muted">Phone:</span>{" "}
                      <a
                        href={`tel:${BRAND_FACTS.supportPhone.replace(/\s+/g, "")}`}
                        className="text-light font-medium underline underline-offset-4 hover:text-accent"
                      >
                        {BRAND_FACTS.supportPhone}
                      </a>
                    </p>
                  ) : null}
                  <p>
                    <span className="text-light-muted">Registered Address:</span>{" "}
                    {BRAND_FACTS.businessAddress}
                  </p>
                  {BRAND_FACTS.udyamNumber ? (
                    <p>
                      <span className="text-light-muted">Udyam Registration:</span>{" "}
                      <span className="tnum font-medium">{BRAND_FACTS.udyamNumber}</span>
                    </p>
                  ) : null}
                  <p>
                    <span className="text-light-muted">Jurisdiction:</span> India
                  </p>
                  <p>
                    <span className="text-light-muted">Platform Inquiries:</span>{" "}
                    <Link
                      href="/#demo"
                      className="text-accent font-medium underline underline-offset-4 hover:text-accent-hover"
                    >
                      {BRAND_FACTS.name} Onboarding Walkthrough Channel
                    </Link>
                  </p>
                </div>
              </section>
            </div>
          </article>
        </main>
      </div>

      <MarketingFooter />
    </div>
  );
}
