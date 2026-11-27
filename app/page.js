import Link from "next/link";
import { ArrowRight, Check, ShieldCheck, Lock, Printer, FileSpreadsheet, AlertCircle } from "lucide-react";
import MarketingNavbar from "@/components/marketing/MarketingNavbar";
import MarketingFooter from "@/components/marketing/MarketingFooter";
import InteractiveHeroDemo from "@/components/marketing/InteractiveHeroDemo";
import RoleSandboxSwitcher from "@/components/marketing/RoleSandboxSwitcher";
import InteractiveFeeCalculator from "@/components/marketing/InteractiveFeeCalculator";
import PricingSection from "@/components/marketing/PricingSection";
import DemoRequestSection from "@/components/marketing/DemoRequestSection";
import FaqAccordion from "@/components/marketing/FaqAccordion";
import StickyMobileCta from "@/components/marketing/StickyMobileCta";
import {
  BRAND_FACTS,
  HERO_COPY,
  OPERATIONAL_PILLARS,
  WHATSAPP_COMPARISON,
  HOME_FAQS,
} from "@/lib/content";

export const metadata = {
  title: "CoachingPulse | WhatsApp Operations OS for Indian Coaching Institutes",
  description:
    "Daily classroom attendance roll-call, Meta WhatsApp absent alerts, 7d/2d fee reminder autopilot, and print-ready A4 report cards & fee receipts.",
  alternates: {
    canonical: "/",
  },
};

export default function HomePage() {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://coachingpulse.in";

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        name: BRAND_FACTS.name,
        url: siteUrl,
        description: BRAND_FACTS.tagline,
      },
      {
        "@type": "SoftwareApplication",
        name: BRAND_FACTS.name,
        applicationCategory: "EducationalApplication",
        operatingSystem: "Web",
        offers: {
          "@type": "AggregateOffer",
          priceCurrency: "INR",
          lowPrice: "1499",
          highPrice: "14999",
          offerCount: "4",
        },
      },
      {
        "@type": "FAQPage",
        mainEntity: HOME_FAQS.map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: {
            "@type": "Answer",
            text: item.a,
          },
        })),
      },
    ],
  };

  return (
    <div className="min-h-screen bg-paper text-ink">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <MarketingNavbar />

      <main className="pb-16 md:pb-0">
        {/* 1. HERO: Asymmetric Editorial Split on Archival Cotton Paper */}
        <section
          id="hero-section"
          className="paper-grain border-b border-rule pt-6 pb-12 sm:pt-12 sm:pb-16"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
              <div className="lg:col-span-6 space-y-5 pt-1">
                <div className="inline-flex items-center px-3 py-1 rounded bg-well border border-rule text-[11px] font-mono font-medium text-ink-muted">
                  {HERO_COPY.eyebrow}
                </div>

                <h1 className="font-serif text-[32px] sm:text-5xl lg:text-[52px] font-medium text-ink tracking-[-0.025em] leading-[1.08]">
                  {HERO_COPY.headlinePrefix}
                  <em className="italic text-stamp font-normal">{HERO_COPY.headlineItalic}</em>
                  {HERO_COPY.headlineSuffix}
                </h1>

                <p className="text-sm sm:text-base text-ink-muted leading-relaxed max-w-xl">
                  {HERO_COPY.subheadline}
                </p>

                <div
                  id="hero-primary-ctas"
                  className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1"
                >
                  <Link
                    href={HERO_COPY.primaryCta.href}
                    className="btn-folio w-full sm:w-auto min-h-[48px] px-6 rounded-md bg-stamp hover:bg-stamp-hover text-white font-semibold text-sm flex items-center justify-center gap-2"
                  >
                    <span>{HERO_COPY.primaryCta.label}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <a
                    href={HERO_COPY.secondaryCta.href}
                    className="btn-folio w-full sm:w-auto min-h-[44px] sm:min-h-[48px] px-5 rounded-md bg-sheet hover:bg-well text-ink border border-rule-strong font-semibold text-sm flex items-center justify-center"
                  >
                    {HERO_COPY.secondaryCta.label}
                  </a>
                </div>

                <p className="text-xs text-ink-muted tnum">{HERO_COPY.reassurance}</p>

                <div className="pt-3 border-t border-rule flex flex-wrap gap-2">
                  {HERO_COPY.capabilityChips.map((chip) => (
                    <span
                      key={chip}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-sheet border border-rule text-xs font-medium text-ink"
                    >
                      <Check className="w-3.5 h-3.5 text-stamp" />
                      {chip}
                    </span>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-6">
                <InteractiveHeroDemo />
              </div>
            </div>
          </div>
        </section>

        {/* 2. INTERACTIVE 4-ROLE SANDBOX */}
        <section
          id="interactive-demo"
          className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto"
        >
          <RoleSandboxSwitcher />
        </section>

        {/* 3. ASYMMETRIC STICKY OPERATIONAL LEDGER */}
        <section
          id="workflows"
          className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto border-t border-rule"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            <div className="lg:col-span-4 lg:sticky lg:top-24 space-y-4">
              <span className="text-xs font-mono font-semibold uppercase tracking-wider text-stamp block">
                Focused Daily Operations
              </span>
              <h2 className="font-serif text-3xl sm:text-4xl font-medium text-ink tracking-tight leading-tight">
                Built for coaching batches, not 50-module school bloat
              </h2>
              <p className="text-sm text-ink-muted leading-relaxed">
                Legacy campus ERPs bury coaching directors under library barcodes, bus tracking, and endless dropdowns. CoachingPulse focuses strictly on attendance, fee collection, test marks, and parent correspondence.
              </p>

              <div className="pt-2 grid grid-cols-1 gap-2 text-xs text-ink">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-stamp shrink-0" />
                  <span>Private per-institute workspaces with role isolation</span>
                </div>
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-stamp shrink-0" />
                  <span>Bulk .xlsx student roster and marks sheet import</span>
                </div>
                <div className="flex items-center gap-2">
                  <Printer className="w-4 h-4 text-stamp shrink-0" />
                  <span>A4 print-isolated receipts and academic report cards</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-8 space-y-5">
              {OPERATIONAL_PILLARS.map((pillar) => (
                <article
                  key={pillar.key}
                  className="sheet-lift bg-sheet border border-rule border-l-[3px] border-l-stamp rounded-lg p-6 sm:p-7 space-y-3"
                >
                  <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-stamp block">
                    {pillar.kicker}
                  </span>
                  <h3 className="font-serif text-2xl font-medium text-ink tracking-tight">
                    {pillar.title}
                  </h3>
                  <p className="text-sm text-ink-muted leading-relaxed">{pillar.summary}</p>
                  <ul className="pt-2 border-t border-rule grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs text-ink">
                    {pillar.details.map((d, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <Check className="w-3.5 h-3.5 text-stamp shrink-0 mt-0.5" />
                        <span>{d}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 4. WHATSAPP UTILITY VS FORCED APP COMPARISON */}
        <section className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto border-t border-rule">
          <div className="max-w-3xl mb-10">
            <span className="text-xs font-mono font-semibold uppercase tracking-wider text-stamp block mb-2">
              Official Meta Cloud Architecture
            </span>
            <h2 className="font-serif text-3xl sm:text-4xl font-medium text-ink tracking-tight">
              {WHATSAPP_COMPARISON.heading}
            </h2>
            <p className="mt-3 text-sm sm:text-base text-ink-muted leading-relaxed">
              {WHATSAPP_COMPARISON.subheading}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-paper border border-rule rounded-lg overflow-hidden">
              <div className="h-1 w-full bg-terracotta" />
              <div className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-serif text-xl font-medium text-ink">
                    {WHATSAPP_COMPARISON.appBlasterTitle}
                  </h3>
                  <AlertCircle className="w-4 h-4 text-terracotta" />
                </div>
                <ul className="space-y-3 text-sm text-ink-muted">
                  {WHATSAPP_COMPARISON.appBlasterPoints.map((pt, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <span className="text-terracotta font-mono font-bold shrink-0">x</span>
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="bg-sheet border border-rule-strong rounded-lg overflow-hidden">
              <div className="h-1 w-full bg-stamp" />
              <div className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-serif text-xl font-medium text-ink">
                    {WHATSAPP_COMPARISON.pulseTitle}
                  </h3>
                  <ShieldCheck className="w-4 h-4 text-stamp" />
                </div>
                <ul className="space-y-3 text-sm text-ink">
                  {WHATSAPP_COMPARISON.pulsePoints.map((pt, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-stamp shrink-0 mt-0.5" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* 5. TWO-SLOT STATIONERY SPECIMENS SHOWCASE (Asymmetric 4+8 layout) */}
        <section className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto border-t border-rule">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            <div className="lg:col-span-4 space-y-4">
              <span className="text-xs font-mono font-semibold uppercase tracking-wider text-stamp block">
                Print-Isolated Stationery
              </span>
              <h2 className="font-serif text-3xl font-medium text-ink tracking-tight leading-tight">
                Two white-label slots style every parent document
              </h2>
              <p className="text-sm text-ink-muted leading-relaxed">
                Upload your coaching crest once and pick your ink accent in Settings. CoachingPulse applies it across your admission link, fee receipts, and academic report cards while keeping A4 print output crisp.
              </p>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-well border border-rule text-[11px] font-mono text-ink-muted">
                Sample Specimen · Sankalp Science Academy
              </div>
            </div>

            <div className="lg:col-span-8 space-y-5">
              {/* Receipt Specimen */}
              <div className="bg-sheet border border-rule-strong rounded-lg p-6 space-y-4">
                <div className="flex justify-between items-start border-b-2 border-stamp pb-3">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-10 h-10 rounded-md bg-stamp text-white flex items-center justify-center font-serif text-lg font-medium shrink-0"
                      aria-hidden="true"
                    >
                      S
                    </div>
                    <div>
                      <h3 className="font-serif text-lg font-medium text-ink">
                        Sankalp Science Academy
                      </h3>
                      <div className="text-xs text-ink-muted">Official Fee Payment Receipt</div>
                    </div>
                  </div>
                  <span className="text-xs font-mono text-ink-subtle tnum">#REC-2026-8812</span>
                </div>
                <div className="flex flex-wrap justify-between items-center gap-3 bg-paper border border-rule rounded p-3.5 text-xs tnum">
                  <div>
                    <div className="font-medium text-ink">Ananya Roy (Roll #101)</div>
                    <div className="text-ink-muted">Batch: Class 10 Physics</div>
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-bold text-ink">₹3,499</div>
                    <div className="text-[11px] font-mono text-stamp font-semibold uppercase">
                      Paid · UPI
                    </div>
                  </div>
                </div>
                <div className="flex justify-between text-[11px] text-ink-subtle pt-2 border-t border-rule">
                  <span>A4 Print Ready</span>
                  <span>Authorized Signatory</span>
                </div>
              </div>

              {/* Report Card Specimen */}
              <div className="bg-sheet border border-rule-strong rounded-lg p-6 space-y-4">
                <div className="flex justify-between items-start border-b-2 border-ink pb-3">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-10 h-10 rounded-md bg-ink text-white flex items-center justify-center font-serif text-lg font-medium shrink-0"
                      aria-hidden="true"
                    >
                      S
                    </div>
                    <div>
                      <h3 className="font-serif text-lg font-medium text-ink">
                        Sankalp Science Academy
                      </h3>
                      <div className="text-xs text-ink-muted">Term Academic Report Card</div>
                    </div>
                  </div>
                  <span className="text-xs font-mono text-stamp font-semibold">
                    Term I · 2026
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs tnum">
                  <div className="p-3 bg-paper border border-rule border-l-[3px] border-l-stamp rounded">
                    <span className="text-[10px] text-ink-muted uppercase block">Attendance</span>
                    <span className="text-base font-bold text-stamp">92% (23/25)</span>
                  </div>
                  <div className="p-3 bg-paper border border-rule rounded">
                    <span className="text-[10px] text-ink-muted uppercase block">Physics Test</span>
                    <span className="text-base font-bold text-ink">47 / 50 (A+)</span>
                  </div>
                </div>
                <div className="border-l-2 border-stamp pl-3 text-xs font-serif italic text-ink">
                  &ldquo;Strong conceptual grasp in electrostatics; prompt assignment submission.&rdquo;
                </div>
                <div className="flex justify-between text-[11px] text-ink-subtle pt-2 border-t border-rule">
                  <span>A4 Print Ready</span>
                  <span>Authorized Signatory / Faculty</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 6. INTERACTIVE QUOTA & PLAN ESTIMATOR */}
        <InteractiveFeeCalculator />

        {/* 7. TRANSPARENT INR PRICING */}
        <PricingSection />

        {/* 8. GUIDED WALKTHROUGH FORM */}
        <DemoRequestSection />

        {/* 9. EDITORIAL SPLIT FAQ */}
        <section id="faq" className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto border-t border-rule">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-4 space-y-3">
              <span className="text-xs font-mono font-semibold uppercase tracking-wider text-stamp block">
                Technical &amp; Billing FAQ
              </span>
              <h2 className="font-serif text-3xl font-medium text-ink tracking-tight">
                Questions institute directors ask before migrating
              </h2>
              <p className="text-sm text-ink-muted leading-relaxed">
                Straight answers on Meta phone number eligibility, monthly message limits, Excel migration, and multi-tenant isolation.
              </p>
            </div>

            <div className="lg:col-span-8">
              <FaqAccordion items={HOME_FAQS} />
            </div>
          </div>
        </section>
      </main>

      <MarketingFooter />
      <StickyMobileCta />
    </div>
  );
}
