import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import MarketingNavbar from "@/components/marketing/MarketingNavbar";
import MarketingFooter from "@/components/marketing/MarketingFooter";
import { BRAND_FACTS } from "@/lib/content";

export const metadata = {
  title: "Privacy Policy",
  description:
    "Privacy Policy for CoachingPulse explaining institutional data handling, Meta WhatsApp Cloud API utility messaging, soft deletion, and parent rights.",
  alternates: {
    canonical: "/privacy",
  },
};

const SECTIONS = [
  { id: "section-1", title: "1. Information We Collect" },
  { id: "section-2", title: "2. How We Use Information" },
  { id: "section-3", title: "3. WhatsApp Business API & Meta Compliance" },
  { id: "section-4", title: "4. Data Retention, Soft Deletion & Rights" },
  { id: "section-5", title: "5. Contact Us & Grievance Officer" },
];

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-paper text-ink flex flex-col justify-between">
      <div>
        <MarketingNavbar />

        <main className="py-10 sm:py-16 px-4 sm:px-6 lg:px-8">
          <article className="max-w-3xl mx-auto">
            {/* Back navigation & Effective Date */}
            <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
              <Link
                href="/"
                className="inline-flex items-center gap-2 text-sm font-medium text-ink-muted hover:text-ink transition-colors min-h-[44px]"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Home</span>
              </Link>
              <span className="font-mono text-xs text-ink-muted bg-well border border-rule px-2.5 py-1 rounded">
                Effective Date: {BRAND_FACTS.effectiveLegalDate}
              </span>
            </div>

            {/* Document Header */}
            <header className="border-b border-rule-strong pb-8 mb-8">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-stamp-soft border border-stamp/20 text-stamp text-xs font-mono font-medium mb-3">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Data Protection &amp; Privacy</span>
              </div>
              <h1 className="font-serif text-3xl sm:text-4xl font-medium tracking-tight text-ink mb-3">
                Privacy Policy
              </h1>
              <p className="text-ink-muted text-sm sm:text-base leading-[1.65]">
                This Privacy Policy explains how {BRAND_FACTS.name} collects, uses, protects, and handles personal data when coaching institutes, educators, parents, and students interact with our WhatsApp automation and institute management portal.
              </p>
            </header>

            {/* Clickable Section Index */}
            <nav
              aria-label="Privacy policy sections"
              className="bg-well/60 border border-rule rounded-lg p-5 mb-8"
            >
              <span className="block text-[11px] font-mono font-semibold uppercase tracking-wider text-ink-muted mb-3">
                Document Index
              </span>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-medium">
                {SECTIONS.map((sec) => (
                  <li key={sec.id}>
                    <a
                      href={`#${sec.id}`}
                      className="text-ink hover:text-stamp underline-offset-4 hover:underline transition-colors inline-block py-1"
                    >
                      {sec.title}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>

            {/* Legal Sections */}
            <div className="space-y-6 text-sm sm:text-base text-ink leading-[1.65]">
              <section
                id="section-1"
                className="scroll-mt-24 bg-sheet border border-rule rounded-lg p-6 sm:p-8"
              >
                <h2 className="font-serif text-xl sm:text-2xl font-medium text-ink mb-3">
                  1. Information We Collect
                </h2>
                <p className="text-ink-muted mb-3">
                  When an institute onboards with us or registers student profiles, we collect only the data necessary to provide institute administration and automated communications:
                </p>
                <ul className="list-disc pl-5 space-y-2 text-ink-muted">
                  <li>
                    <strong className="text-ink font-semibold">Institute Data:</strong> Institute name, administrator name, contact phone number, billing details, and Meta WhatsApp Business credentials (stored securely on the server).
                  </li>
                  <li>
                    <strong className="text-ink font-semibold">Student &amp; Parent Data:</strong> Student full name, roll number, batch assignment, parent or guardian mobile number, and optional student email address.
                  </li>
                  <li>
                    <strong className="text-ink font-semibold">Academic &amp; Financial Records:</strong> Attendance sessions (present, absent, or late status), assessment marks, fee invoices, payment receipts, and due dates.
                  </li>
                  <li>
                    <strong className="text-ink font-semibold">Communication Logs:</strong> Timestamps, message template types, message delivery status (delivered, read, or failed), and WhatsApp message job identifiers.
                  </li>
                </ul>
              </section>

              <section
                id="section-2"
                className="scroll-mt-24 bg-sheet border border-rule rounded-lg p-6 sm:p-8"
              >
                <h2 className="font-serif text-xl sm:text-2xl font-medium text-ink mb-3">
                  2. How We Use Information
                </h2>
                <p className="text-ink-muted mb-3">
                  Data collected is strictly utilized to operate institutional features and notify authorized recipients:
                </p>
                <ul className="list-disc pl-5 space-y-2 text-ink-muted">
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
                <p className="mt-4 pt-3 border-t border-rule text-ink font-medium text-sm">
                  We never sell, rent, or monetize student or parent phone numbers to advertisers or third-party brokers.
                </p>
              </section>

              <section
                id="section-3"
                className="scroll-mt-24 bg-sheet border border-rule rounded-lg p-6 sm:p-8"
              >
                <h2 className="font-serif text-xl sm:text-2xl font-medium text-ink mb-3">
                  3. WhatsApp Business API &amp; Meta Compliance
                </h2>
                <p className="text-ink-muted mb-3">
                  Our service integrates directly with the Meta Cloud API for WhatsApp Business:
                </p>
                <ul className="list-disc pl-5 space-y-2 text-ink-muted">
                  <li>
                    Messages are sent exclusively through approved Meta message utility templates (such as attendance alerts and fee receipts).
                  </li>
                  <li>
                    Meta system tokens and phone number IDs are stored with strict database isolation (Row Level Security and service role segregation) and are never exposed to browser clients.
                  </li>
                  <li>
                    Users may opt out of automated WhatsApp communications at any time by contacting their respective coaching institute.
                  </li>
                </ul>
              </section>

              <section
                id="section-4"
                className="scroll-mt-24 bg-sheet border border-rule rounded-lg p-6 sm:p-8"
              >
                <h2 className="font-serif text-xl sm:text-2xl font-medium text-ink mb-3">
                  4. Data Retention, Soft Deletion &amp; Rights
                </h2>
                <p className="text-ink-muted mb-3">
                  Institutes maintain complete authority over their student databases:
                </p>
                <ul className="list-disc pl-5 space-y-2 text-ink-muted">
                  <li>
                    <strong className="text-ink font-semibold">Soft Deletion:</strong> Students removed from the active roster are soft-deleted with reversible recovery safeguards, preventing inadvertent data loss.
                  </li>
                  <li>
                    <strong className="text-ink font-semibold">Permanent Purge:</strong> Institutes can request permanent deletion of historical logs and student records upon written request.
                  </li>
                  <li>
                    <strong className="text-ink font-semibold">Access &amp; Correction:</strong> Parents can contact their institute administrator to update phone numbers or verify attendance history.
                  </li>
                </ul>
              </section>

              <section
                id="section-5"
                className="scroll-mt-24 bg-sheet border border-rule rounded-lg p-6 sm:p-8"
              >
                <h2 className="font-serif text-xl sm:text-2xl font-medium text-ink mb-3">
                  5. Contact Us &amp; Grievance Officer
                </h2>
                <p className="text-ink-muted mb-4">
                  Parents and students requesting access, correction, or deletion of academic or contact records should reach out directly to their respective coaching institute administrator. Institute administrators or prospective partners with privacy questions can contact our team via the{" "}
                  <Link
                    href="/#demo"
                    className="text-stamp font-medium underline underline-offset-4 hover:text-stamp-hover"
                  >
                    platform onboarding walkthrough channel
                  </Link>
                  .
                </p>
                <div className="bg-paper border border-rule rounded-md p-4 text-sm text-ink space-y-1.5">
                  <p>
                    <span className="text-ink-muted">Student &amp; Parent Inquiries:</span>{" "}
                    <strong className="font-semibold">Respective Coaching Institute Administrator</strong>
                  </p>
                  <p>
                    <span className="text-ink-muted">Platform Inquiries:</span>{" "}
                    <Link
                      href="/#demo"
                      className="text-stamp font-medium underline underline-offset-4 hover:text-stamp-hover"
                    >
                      CoachingPulse Onboarding Walkthrough Channel
                    </Link>
                  </p>
                  <p>
                    <span className="text-ink-muted">Jurisdiction:</span> India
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
