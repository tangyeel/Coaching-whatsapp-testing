import Link from "next/link";
import {
  ArrowRight,
  Check,
  X,
  CalendarCheck,
  Wallet,
  FileText,
  Users,
} from "lucide-react";
import MarketingNavbar from "@/components/marketing/MarketingNavbar";
import MarketingFooter from "@/components/marketing/MarketingFooter";
import InteractiveHeroDemo from "@/components/marketing/InteractiveHeroDemo";
import PricingSection from "@/components/marketing/PricingSection";
import DemoRequestSection from "@/components/marketing/DemoRequestSection";
import FaqAccordion from "@/components/marketing/FaqAccordion";
import StickyMobileCta from "@/components/marketing/StickyMobileCta";
import {
  BRAND_FACTS,
  HERO_COPY,
  THREE_STEPS,
  FEATURES,
  COMPARISON,
  HOME_FAQS,
} from "@/lib/content";

const FEATURE_ICONS = {
  attendance: CalendarCheck,
  fees: Wallet,
  marks: FileText,
  portal: Users,
};

export const metadata = {
  title: "CoachingPulse | Attendance and fee reminders on WhatsApp",
  description:
    "Coaching institutes mark attendance once and parents get absent notices, fee reminders and receipts on WhatsApp. No app to download.",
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
          acceptedAnswer: { "@type": "Answer", text: item.a },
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
        {/* 1. HERO */}
        <section
          id="hero-section"
          className="paper-grain border-b border-rule pt-10 pb-14 sm:pt-16 sm:pb-20"
        >
          <div className="max-w-6xl mx-auto px-5 sm:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-center">
              <div className="lg:col-span-6">
                <p className="text-xs font-mono font-medium tracking-wide text-stamp">
                  {HERO_COPY.eyebrow}
                </p>

                <h1 className="mt-4 font-serif text-[34px] sm:text-5xl lg:text-[54px] font-medium text-ink tracking-[-0.025em] leading-[1.06]">
                  {HERO_COPY.headlineTop}{" "}
                  <em className="italic text-stamp font-normal">
                    {HERO_COPY.headlineItalic}
                  </em>
                  .
                </h1>

                <p className="mt-5 text-base sm:text-lg text-ink-muted leading-relaxed max-w-lg">
                  {HERO_COPY.subheadline}
                </p>

                <div
                  id="hero-primary-ctas"
                  className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
                >
                  <Link
                    href={HERO_COPY.primaryCta.href}
                    className="btn-folio w-full sm:w-auto min-h-[52px] px-7 rounded-md bg-stamp hover:bg-stamp-hover text-white font-semibold text-sm flex items-center justify-center gap-2"
                  >
                    <span>{HERO_COPY.primaryCta.label}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <a
                    href={HERO_COPY.secondaryCta.href}
                    className="btn-folio w-full sm:w-auto min-h-[52px] px-6 rounded-md bg-sheet hover:bg-well text-ink border border-rule-strong font-semibold text-sm flex items-center justify-center"
                  >
                    {HERO_COPY.secondaryCta.label}
                  </a>
                </div>

                <p className="mt-4 text-xs text-ink-muted tnum">
                  {HERO_COPY.reassurance}
                </p>

                <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-xs text-ink">
                  {HERO_COPY.proofChips.map((chip) => (
                    <li key={chip} className="inline-flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-stamp" />
                      {chip}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="lg:col-span-6">
                <InteractiveHeroDemo />
              </div>
            </div>
          </div>
        </section>

        {/* 2. HOW IT WORKS */}
        <section id="how" className="py-16 sm:py-24">
          <div className="max-w-6xl mx-auto px-5 sm:px-8">
            <h2 className="font-serif text-2xl sm:text-3xl font-medium text-ink tracking-tight max-w-xl">
              Three steps, once a day.
            </h2>

            <div className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-8 sm:gap-6">
              {THREE_STEPS.map((step) => (
                <div key={step.number} className="border-t-2 border-stamp pt-4">
                  <span className="font-mono text-xs font-semibold text-stamp tnum">
                    {step.number}
                  </span>
                  <h3 className="mt-2 font-serif text-xl font-medium text-ink">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm text-ink-muted leading-relaxed">
                    {step.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 3. FEATURES */}
        <section
          id="features"
          className="py-16 sm:py-24 bg-well/50 border-y border-rule"
        >
          <div className="max-w-6xl mx-auto px-5 sm:px-8">
            <h2 className="font-serif text-2xl sm:text-3xl font-medium text-ink tracking-tight max-w-xl">
              What a coaching centre actually uses.
            </h2>

            <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 gap-5">
              {FEATURES.map((feature) => {
                const Icon = FEATURE_ICONS[feature.icon] || CalendarCheck;
                return (
                  <article
                    key={feature.title}
                    className="bg-sheet border border-rule rounded-lg p-6"
                  >
                    <Icon className="w-5 h-5 text-stamp" aria-hidden="true" />
                    <h3 className="mt-3 font-serif text-lg font-medium text-ink">
                      {feature.title}
                    </h3>
                    <p className="mt-1.5 text-sm text-ink-muted leading-relaxed">
                      {feature.body}
                    </p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. WHY WHATSAPP */}
        <section className="py-16 sm:py-24">
          <div className="max-w-6xl mx-auto px-5 sm:px-8">
            <h2 className="font-serif text-2xl sm:text-3xl font-medium text-ink tracking-tight max-w-xl">
              {COMPARISON.heading}
            </h2>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-paper border border-rule rounded-lg p-6">
                <h3 className="font-serif text-lg font-medium text-ink-muted">
                  {COMPARISON.leftTitle}
                </h3>
                <ul className="mt-4 space-y-3">
                  {COMPARISON.leftPoints.map((point) => (
                    <li key={point} className="flex items-start gap-2.5 text-sm text-ink-muted">
                      <X className="w-4 h-4 text-terracotta shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="bg-sheet border border-rule-strong rounded-lg p-6">
                <h3 className="font-serif text-lg font-medium text-ink">
                  {COMPARISON.rightTitle}
                </h3>
                <ul className="mt-4 space-y-3">
                  {COMPARISON.rightPoints.map((point) => (
                    <li key={point} className="flex items-start gap-2.5 text-sm text-ink">
                      <Check className="w-4 h-4 text-stamp shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* 5. PRICING */}
        <PricingSection />

        {/* 6. FAQ */}
        <section id="faq" className="py-16 sm:py-24 border-t border-rule">
          <div className="max-w-3xl mx-auto px-5 sm:px-8">
            <h2 className="font-serif text-2xl sm:text-3xl font-medium text-ink tracking-tight">
              Common questions
            </h2>
            <div className="mt-8">
              <FaqAccordion items={HOME_FAQS} />
            </div>
          </div>
        </section>

        {/* 7. WALKTHROUGH */}
        <DemoRequestSection />

        {/* 8. CLOSING CTA */}
        <section className="px-5 sm:px-8 pb-16">
          <div className="max-w-4xl mx-auto bg-stamp text-white rounded-xl px-6 py-12 sm:px-12 sm:py-14 text-center">
            <h2 className="font-serif text-2xl sm:text-4xl font-medium tracking-tight leading-tight">
              Set it up this week.
            </h2>
            <p className="mt-3 text-sm sm:text-base text-white/80 max-w-md mx-auto">
              {BRAND_FACTS.trialNote}. Import your students, mark one roll-call, and see the message a parent receives.
            </p>
            <Link
              href="/signup"
              className="btn-folio mt-7 inline-flex items-center justify-center gap-2 min-h-[52px] px-7 rounded-md bg-paper text-ink font-semibold text-sm hover:bg-white"
            >
              <span>Start free for 14 days</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </section>
      </main>

      <MarketingFooter />
      <StickyMobileCta />
    </div>
  );
}
