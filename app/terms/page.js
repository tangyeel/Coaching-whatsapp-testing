import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";
import MarketingNavbar from "@/components/marketing/MarketingNavbar";
import MarketingFooter from "@/components/marketing/MarketingFooter";
import { BRAND_FACTS } from "@/lib/content";

export const metadata = {
  title: "Terms of Service",
  description:
    "Terms of Service and subscription agreement for CoachingPulse multi-institute portal, teacher roll-call, and Meta WhatsApp automation.",
  alternates: {
    canonical: "/terms",
  },
};

const SECTIONS = [
  { id: "section-1", title: "1. Acceptance of Terms" },
  { id: "section-2", title: "2. Acceptable Use & Educational Scope" },
  { id: "section-3", title: "3. Subscription Plans, Quotas & Billing" },
  { id: "section-4", title: "4. Disclaimer of Warranties & WhatsApp Third-Party API" },
  { id: "section-5", title: "5. Governing Law & Jurisdiction" },
];

export default function TermsOfServicePage() {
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
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-well border border-rule text-ink-muted text-xs font-mono font-medium mb-3">
                <FileText className="w-3.5 h-3.5 text-stamp" />
                <span>Legal Agreement</span>
              </div>
              <h1 className="font-serif text-3xl sm:text-4xl font-medium tracking-tight text-ink mb-3">
                Terms of Service
              </h1>
              <p className="text-ink-muted text-sm sm:text-base leading-[1.65]">
                Please read these Terms of Service carefully before utilizing {BRAND_FACTS.name}, our multi-institute coaching platform, teacher portals, and WhatsApp messaging automation services.
              </p>
            </header>

            {/* Clickable Section Index */}
            <nav
              aria-label="Terms of service sections"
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
                  1. Acceptance of Terms
                </h2>
                <p className="text-ink-muted">
                  By accessing, registering an institute, logging into the administrative portal, or dispatching communications through our APIs, you acknowledge that you have read, understood, and agreed to be legally bound by these Terms of Service and our{" "}
                  <Link href="/privacy" className="text-stamp underline underline-offset-4">
                    Privacy Policy
                  </Link>
                  . If you do not agree, you must discontinue use immediately.
                </p>
              </section>

              <section
                id="section-2"
                className="scroll-mt-24 bg-sheet border border-rule rounded-lg p-6 sm:p-8"
              >
                <h2 className="font-serif text-xl sm:text-2xl font-medium text-ink mb-3">
                  2. Acceptable Use &amp; Educational Scope
                </h2>
                <p className="text-ink-muted mb-3">
                  Our platform is exclusively intended for registered educational academies, coaching centres, schools, and independent tutors. You agree that:
                </p>
                <ul className="list-disc pl-5 space-y-2 text-ink-muted">
                  <li>
                    Messages dispatched must strictly pertain to student attendance, performance assessments, scheduled test results, fee notices, and legitimate academic updates.
                  </li>
                  <li>
                    You will not broadcast unsolicited commercial promotions, unauthorized bulk advertisements, political messaging, or illegal materials.
                  </li>
                  <li>
                    You are solely responsible for ensuring that parent contact numbers provided have consented to receiving operational messages from your institute.
                  </li>
                  <li>
                    Any violation of Meta Business Messaging policies may lead to immediate suspension of your WhatsApp integration.
                  </li>
                </ul>
              </section>

              <section
                id="section-3"
                className="scroll-mt-24 bg-sheet border border-rule rounded-lg p-6 sm:p-8"
              >
                <h2 className="font-serif text-xl sm:text-2xl font-medium text-ink mb-3">
                  3. Subscription Plans, Quotas &amp; Billing
                </h2>
                <p className="text-ink-muted mb-3">
                  Institutes subscribe to tiered plans (Starter, Growth, Pro, Enterprise) which define the monthly allowance of outbound WhatsApp messages:
                </p>
                <ul className="list-disc pl-5 space-y-2 text-ink-muted">
                  <li>
                    <strong className="text-ink font-semibold">Quota Cycles:</strong> Monthly message counters reset on the 1st of each calendar month. Unused messages do not carry forward.
                  </li>
                  <li>
                    <strong className="text-ink font-semibold">Overage Protection:</strong> When an institute exhausts its monthly allowance, automated WhatsApp dispatches pause cleanly until the monthly reset on the 1st of the calendar month or until you upgrade your plan from institute settings.
                  </li>
                  <li>
                    <strong className="text-ink font-semibold">Billing Cycle &amp; Taxes:</strong> Subscriptions activate on a 30-day INR cycle via Razorpay checkout (UPI, NetBanking, or Cards) at published plan rates. Applicable taxes (18% GST) apply per plan, and workspace access continues through the end of the active 30-day cycle.
                  </li>
                </ul>
              </section>

              <section
                id="section-4"
                className="scroll-mt-24 bg-sheet border border-rule rounded-lg p-6 sm:p-8"
              >
                <h2 className="font-serif text-xl sm:text-2xl font-medium text-ink mb-3">
                  4. Disclaimer of Warranties &amp; WhatsApp Third-Party API
                </h2>
                <p className="text-ink-muted">
                  While we maintain high availability and exponential backoff retry algorithms for message delivery, delivery to handsets ultimately relies on the Meta WhatsApp Cloud API and telecommunication carrier networks. We do not guarantee 100% immediate delivery in cases where recipient devices are offline, numbers are invalid, or upstream WhatsApp outages occur.
                </p>
              </section>

              <section
                id="section-5"
                className="scroll-mt-24 bg-sheet border border-rule rounded-lg p-6 sm:p-8"
              >
                <h2 className="font-serif text-xl sm:text-2xl font-medium text-ink mb-3">
                  5. Governing Law &amp; Jurisdiction
                </h2>
                <p className="text-ink-muted">
                  These Terms shall be governed by and construed in accordance with the laws of India. Any disputes arising under or in connection with these terms shall be subject to the exclusive jurisdiction of the courts of India.
                </p>
              </section>
            </div>
          </article>
        </main>
      </div>

      <MarketingFooter />
    </div>
  );
}
