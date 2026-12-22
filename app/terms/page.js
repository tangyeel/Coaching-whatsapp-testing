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
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-2 border border-light/10 text-light-muted text-[11px] font-semibold uppercase tracking-[0.12em] mb-3">
                <FileText className="w-3.5 h-3.5 text-accent" />
                <span>Legal Agreement</span>
              </div>
              <h1 className="font-extrabold text-[36px] sm:text-[56px] leading-[0.98] tracking-[-0.03em] text-light mb-4">
                Terms of Service
              </h1>
              <p className="text-light-muted text-sm sm:text-base leading-[1.65]">
                Please read these Terms of Service carefully before utilizing {BRAND_FACTS.name}, our multi-institute coaching platform, teacher portals, and WhatsApp messaging automation services.
              </p>
            </header>

            {/* Clickable Section Index */}
            <nav
              aria-label="Terms of service sections"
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
                  1. Acceptance of Terms
                </h2>
                <p className="text-light-muted">
                  By accessing, registering an institute, logging into the administrative portal, or dispatching communications through our APIs, you acknowledge that you have read, understood, and agreed to be legally bound by these Terms of Service and our{" "}
                  <Link href="/privacy" className="text-accent underline underline-offset-4">
                    Privacy Policy
                  </Link>
                  . If you do not agree, you must discontinue use immediately.
                </p>
              </section>

              <section
                id="section-2"
                className="scroll-mt-24 border-t border-light/10 pt-6"
              >
                <h2 className="mb-3 text-[22px] font-extrabold tracking-[-0.01em] text-light sm:text-[26px]">
                  2. Acceptable Use &amp; Educational Scope
                </h2>
                <p className="text-light-muted mb-3">
                  Our platform is exclusively intended for registered educational academies, coaching centres, schools, and independent tutors. You agree that:
                </p>
                <ul className="list-disc pl-5 space-y-2 text-light-muted">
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
                className="scroll-mt-24 border-t border-light/10 pt-6"
              >
                <h2 className="mb-3 text-[22px] font-extrabold tracking-[-0.01em] text-light sm:text-[26px]">
                  3. Subscription Plans, Quotas &amp; Billing
                </h2>
                <p className="text-light-muted mb-3">
                  Institutes subscribe to yearly plans (Starter, Growth, Pro) which define the annual allowance of outbound WhatsApp credits (1 credit per utility template, 8 credits per announcement):
                </p>
                <ul className="list-disc pl-5 space-y-2 text-light-muted">
                  <li>
                    <strong className="text-light font-semibold">Quota Cycles:</strong> Yearly credit counters reset on the plan renewal date. Unused credits do not carry forward.
                  </li>
                  <li>
                    <strong className="text-light font-semibold">Overage Protection:</strong> When an institute exhausts its yearly credit allowance, automated WhatsApp dispatches pause cleanly until renewal or until you upgrade your plan from institute settings.
                  </li>
                  <li>
                    <strong className="text-light font-semibold">Billing Cycle &amp; Taxes:</strong> Subscriptions activate on a yearly INR cycle at published plan rates, invoiced to the institute and settled by UPI or bank transfer. Applicable taxes (18% GST) apply per plan, and workspace access continues through the end of the active yearly cycle.
                  </li>
                </ul>
              </section>

              <section
                id="section-4"
                className="scroll-mt-24 border-t border-light/10 pt-6"
              >
                <h2 className="mb-3 text-[22px] font-extrabold tracking-[-0.01em] text-light sm:text-[26px]">
                  4. Disclaimer of Warranties &amp; WhatsApp Third-Party API
                </h2>
                <p className="text-light-muted">
                  While we maintain high availability and exponential backoff retry algorithms for message delivery, delivery to handsets ultimately relies on the Meta WhatsApp Cloud API and telecommunication carrier networks. We do not guarantee 100% immediate delivery in cases where recipient devices are offline, numbers are invalid, or upstream WhatsApp outages occur.
                </p>
              </section>

              <section
                id="section-5"
                className="scroll-mt-24 border-t border-light/10 pt-6"
              >
                <h2 className="mb-3 text-[22px] font-extrabold tracking-[-0.01em] text-light sm:text-[26px]">
                  5. Governing Law &amp; Jurisdiction
                </h2>
                <p className="text-light-muted">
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
