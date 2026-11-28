import Link from "next/link";
import {
  ArrowRight,
  Check,
  X,
  CalendarCheck,
  Wallet,
  FileText,
  Users,
  Sparkles,
} from "lucide-react";
import MarketingNavbar from "@/components/marketing/MarketingNavbar";
import MarketingFooter from "@/components/marketing/MarketingFooter";
import InteractiveHeroDemo from "@/components/marketing/InteractiveHeroDemo";
import PricingSection from "@/components/marketing/PricingSection";
import DemoRequestSection from "@/components/marketing/DemoRequestSection";
import FaqAccordion from "@/components/marketing/FaqAccordion";
import StickyMobileCta from "@/components/marketing/StickyMobileCta";
import Reveal from "@/components/ui/Reveal";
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

      <main id="main-content" tabIndex={-1} className="pb-16 md:pb-0">
        {/* 1. HERO */}
        <section
          id="hero-section"
          className="hero-canvas relative overflow-hidden border-b border-rule pt-10 pb-16 sm:pt-16 sm:pb-24"
        >
          <div aria-hidden="true" className="hero-aurora pointer-events-none absolute inset-0" />
          <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0 opacity-70" />

          <div className="relative z-10 max-w-6xl mx-auto px-5 sm:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
              <div className="lg:col-span-6">
                <p className="hero-rise inline-flex items-center gap-2 rounded-full border border-stamp bg-stamp px-3 py-1.5 text-[11px] font-mono font-medium tracking-wide text-white shadow-[0_10px_22px_-16px_rgba(79,70,229,0.95)]">
                  <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-white" aria-hidden="true" />
                  {HERO_COPY.eyebrow}
                </p>

                <h1
                  className="hero-rise mt-5 font-serif text-[36px] sm:text-5xl lg:text-[56px] font-medium text-ink tracking-[-0.03em] leading-[1.04]"
                  style={{ animationDelay: "70ms" }}
                >
                  {HERO_COPY.headlineTop}{" "}
                  <em className="italic font-normal bg-gradient-to-r from-stamp via-iris to-stamp bg-clip-text text-transparent">
                    {HERO_COPY.headlineItalic}
                  </em>
                  .
                </h1>

                <p
                  className="hero-rise mt-5 text-base sm:text-lg text-ink-muted leading-relaxed max-w-lg"
                  style={{ animationDelay: "140ms" }}
                >
                  {HERO_COPY.subheadline}
                </p>

                <div
                  id="hero-primary-ctas"
                  className="hero-rise mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
                  style={{ animationDelay: "210ms" }}
                >
                  <Link
                    href={HERO_COPY.primaryCta.href}
                    className="btn-folio cta-sheen w-full sm:w-auto min-h-[52px] px-7 rounded-lg text-white font-semibold text-sm flex items-center justify-center gap-2"
                  >
                    <span>{HERO_COPY.primaryCta.label}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <a
                    href={HERO_COPY.secondaryCta.href}
                    className="btn-folio w-full sm:w-auto min-h-[52px] px-6 rounded-lg bg-sheet hover:bg-well text-ink border border-rule-strong font-semibold text-sm flex items-center justify-center"
                  >
                    {HERO_COPY.secondaryCta.label}
                  </a>
                </div>

                <p
                  className="hero-rise mt-4 text-xs text-ink-muted tnum"
                  style={{ animationDelay: "270ms" }}
                >
                  {HERO_COPY.reassurance}
                </p>

                <ul
                  className="hero-rise mt-6 flex flex-wrap gap-x-6 gap-y-2 text-xs text-ink"
                  style={{ animationDelay: "330ms" }}
                >
                  {HERO_COPY.proofChips.map((chip) => (
                    <li key={chip} className="inline-flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-stamp-ink" />
                      {chip}
                    </li>
                  ))}
                </ul>
              </div>

              <div
                className="hero-rise lg:col-span-6 relative"
                style={{ animationDelay: "180ms" }}
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-6 rounded-3xl bg-gradient-to-br from-stamp/30 via-iris/25 to-transparent blur-2xl"
                />
                <div className="relative float-y demo-frame rounded-2xl p-px">
                  <InteractiveHeroDemo />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. HOW IT WORKS */}
        <section id="how" className="py-16 sm:py-24">
          <div className="max-w-6xl mx-auto px-5 sm:px-8">
            <Reveal>
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-stamp-ink">
                How it works
              </p>
              <h2 className="mt-3 font-serif text-2xl sm:text-3xl font-medium text-ink tracking-tight max-w-xl">
                Three steps, once a day.
              </h2>
            </Reveal>

            <div className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-5 sm:gap-6">
              {THREE_STEPS.map((step, index) => (
                <Reveal key={step.number} delay={index * 90}>
                  <div className="card-iris group relative h-full overflow-hidden rounded-xl border border-rule bg-sheet p-6 sheet-lift hover:border-stamp/30">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -right-2 -top-5 font-serif text-[72px] font-medium leading-none text-stamp-ink/10"
                    >
                      {step.number}
                    </span>
                    <span className="inline-flex items-center rounded-md bg-stamp-soft px-2 py-1 font-mono text-[11px] font-semibold text-stamp-ink tnum">
                      {step.number}
                    </span>
                    <h3 className="mt-4 font-serif text-xl font-medium text-ink">
                      {step.title}
                    </h3>
                    <p className="mt-2 text-sm text-ink-muted leading-relaxed">
                      {step.body}
                    </p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* 3. FEATURES */}
        <section
          id="features"
          className="section-tint relative py-16 sm:py-24 border-y border-rule"
        >
          <div className="max-w-6xl mx-auto px-5 sm:px-8">
            <Reveal>
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-stamp-ink">
                What you get
              </p>
              <h2 className="mt-3 font-serif text-2xl sm:text-3xl font-medium text-ink tracking-tight max-w-xl">
                What a coaching centre actually uses.
              </h2>
            </Reveal>

            <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 gap-5">
              {FEATURES.map((feature, index) => {
                const Icon = FEATURE_ICONS[feature.icon] || CalendarCheck;
                return (
                  <Reveal key={feature.title} delay={index * 80}>
                    <article className="group h-full bg-sheet border border-rule rounded-xl p-6 sheet-lift">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-stamp-soft text-stamp-ink transition-transform duration-200 ease-out group-hover:scale-110 group-hover:bg-stamp group-hover:text-white">
                        <Icon className="w-5 h-5" aria-hidden="true" />
                      </span>
                      <h3 className="mt-4 font-serif text-lg font-medium text-ink">
                        {feature.title}
                      </h3>
                      <p className="mt-1.5 text-sm text-ink-muted leading-relaxed">
                        {feature.body}
                      </p>
                    </article>
                  </Reveal>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. WHY WHATSAPP */}
        <section className="py-16 sm:py-24">
          <div className="max-w-6xl mx-auto px-5 sm:px-8">
            <Reveal>
              <h2 className="font-serif text-2xl sm:text-3xl font-medium text-ink tracking-tight max-w-xl">
                {COMPARISON.heading}
              </h2>
            </Reveal>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-6">
              <Reveal delay={60}>
                <div className="h-full bg-well/50 border border-rule rounded-xl p-6">
                  <h3 className="font-serif text-lg font-medium text-ink-muted">
                    {COMPARISON.leftTitle}
                  </h3>
                  <ul className="mt-4 space-y-3">
                    {COMPARISON.leftPoints.map((point) => (
                      <li key={point} className="flex items-start gap-2.5 text-sm text-ink-muted">
                        <X className="w-4 h-4 text-terracotta-ink shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </Reveal>

              <Reveal delay={140}>
                <div className="card-iris relative h-full overflow-hidden rounded-xl border border-stamp/25 bg-sheet p-6 shadow-sheet">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-stamp via-iris to-stamp"
                  />
                  <h3 className="font-serif text-lg font-medium text-ink">
                    {COMPARISON.rightTitle}
                  </h3>
                  <ul className="mt-4 space-y-3">
                    {COMPARISON.rightPoints.map((point) => (
                      <li key={point} className="flex items-start gap-2.5 text-sm text-ink">
                        <Check className="w-4 h-4 text-stamp-ink shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </Reveal>
            </div>
          </div>
        </section>

        {/* 5. PRICING */}
        <PricingSection />

        {/* 6. FAQ */}
        <section id="faq" className="py-16 sm:py-24 border-t border-rule">
          <div className="max-w-3xl mx-auto px-5 sm:px-8">
            <Reveal>
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-stamp-ink">
                Questions
              </p>
              <h2 className="mt-3 font-serif text-2xl sm:text-3xl font-medium text-ink tracking-tight">
                Common questions
              </h2>
            </Reveal>
            <Reveal delay={80} className="mt-8">
              <FaqAccordion items={HOME_FAQS} />
            </Reveal>
          </div>
        </section>

        {/* 7. WALKTHROUGH */}
        <DemoRequestSection />

        {/* 8. CLOSING CTA */}
        <section className="px-5 sm:px-8 pb-16">
          <Reveal className="max-w-4xl mx-auto">
            <div className="cta-panel rounded-2xl px-6 py-12 sm:px-12 sm:py-16 text-center text-white shadow-sheet-lg">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-[0.12]"
                style={{
                  backgroundImage:
                    "radial-gradient(circle at 1px 1px, #ffffff 1px, transparent 0)",
                  backgroundSize: "22px 22px",
                }}
              />
              <div className="relative">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-mono uppercase tracking-wider text-white/80">
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  {BRAND_FACTS.trialNote}
                </span>
                <h2 className="mt-5 font-serif text-2xl sm:text-4xl font-medium tracking-tight leading-tight">
                  Set it up this week.
                </h2>
                <p className="mt-3 text-sm sm:text-base text-white/75 max-w-md mx-auto">
                  Import your students, mark one roll-call, and see the message a parent receives.
                </p>
                <Link
                  href="/signup"
                  className="btn-folio group mt-7 inline-flex items-center justify-center gap-2 min-h-[52px] px-7 rounded-lg bg-white text-stamp-ink font-semibold text-sm hover:bg-stamp-soft"
                >
                  <span>Start free for 14 days</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-200 ease-out group-hover:translate-x-1" />
                </Link>
              </div>
            </div>
          </Reveal>
        </section>
      </main>

      <MarketingFooter />
      <StickyMobileCta />
    </div>
  );
}
