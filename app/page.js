import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check, X } from "lucide-react";
import MarketingNavbar from "@/components/marketing/MarketingNavbar";
import MarketingFooter from "@/components/marketing/MarketingFooter";
import HeroStory from "@/components/marketing/HeroStory";
import PricingSection from "@/components/marketing/PricingSection";
import DemoRequestSection from "@/components/marketing/DemoRequestSection";
import FaqAccordion from "@/components/marketing/FaqAccordion";
import StickyMobileCta from "@/components/marketing/StickyMobileCta";
import Reveal from "@/components/ui/Reveal";
import {
  BRAND_FACTS,
  THREE_STEPS,
  FEATURES,
  COMPARISON,
  HOME_FAQS,
} from "@/lib/content";

export const metadata = {
  title: {
    absolute: `${BRAND_FACTS.name} | Attendance and fee reminders on WhatsApp`,
  },
  description:
    "Coaching institutes mark attendance once and parents get absent notices, fee reminders and receipts on WhatsApp. No app to download.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: `${BRAND_FACTS.name} | Attendance and fee reminders on WhatsApp`,
    description:
      "Mark roll-call once. Parents get absent notices, fee reminders and receipts on WhatsApp. No app to download.",
    url: "/",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: `${BRAND_FACTS.name} - Attendance and fee reminders on WhatsApp`,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${BRAND_FACTS.name} | Attendance and fee reminders on WhatsApp`,
    description:
      "Mark roll-call once. Parents get absent notices, fee reminders and receipts on WhatsApp.",
    images: ["/opengraph-image"],
  },
};

const FEATURE_LINKS = [
  { href: "/#demo", link: "See roll-call in a walkthrough" },
  { href: "/pricing", link: "Compare plans and quotas" },
  { href: "/#demo", link: "See a report card walkthrough" },
  { href: "/login", link: "Sign in to your portal" },
];

const SAMPLE_ROWS = [
  { roll: "101", name: "Ananya Roy", state: "Present" },
  { roll: "102", name: "Rahul Verma", state: "Absent" },
  { roll: "103", name: "Priya Patel", state: "Present" },
];

export default function HomePage() {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || `https://${BRAND_FACTS.plannedDomain}`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        name: BRAND_FACTS.name,
        legalName: BRAND_FACTS.legalEntity,
        url: siteUrl,
        description: BRAND_FACTS.tagline,
        email: BRAND_FACTS.supportEmail,
        ...(BRAND_FACTS.supportPhone ? { telephone: BRAND_FACTS.supportPhone } : {}),
      },
      {
        "@type": "SoftwareApplication",
        name: BRAND_FACTS.name,
        applicationCategory: "EducationalApplication",
        operatingSystem: "Web",
        offers: {
          "@type": "AggregateOffer",
          priceCurrency: "INR",
          lowPrice: "14999",
          highPrice: "69999",
          offerCount: "3",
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
    <div className="min-h-screen bg-deep text-light">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <MarketingNavbar />

      <main id="main-content" tabIndex={-1} className="pb-20 md:pb-0">
        {/* 1. HERO */}
        <HeroStory />

        {/* 2. HOW IT WORKS */}
        <section id="how" className="border-b border-light/10 py-16 sm:py-24">
          <div className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-12">
            <Reveal>
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                How it works
              </p>
              <h2 className="mt-3 max-w-2xl text-[32px] font-extrabold leading-[1.05] tracking-[-0.03em] text-light sm:text-[48px]">
                Three steps, once a day.
              </h2>
            </Reveal>

            <div className="mt-10 border-t border-light/10">
              {THREE_STEPS.map((step, index) => (
                <Reveal key={step.number} delay={index * 80}>
                  <div className="grid grid-cols-1 gap-6 border-b border-light/10 py-8 lg:grid-cols-12 lg:gap-10 lg:py-12">
                    <div className="lg:col-span-5">
                      <span
                        aria-hidden="true"
                        className="block text-[72px] font-extrabold leading-none tracking-[-0.04em] text-light/15 sm:text-[96px] tnum"
                      >
                        {step.number}
                      </span>
                      <h3 className="mt-2 text-[22px] font-extrabold tracking-[-0.01em] text-light">
                        {step.title}
                      </h3>
                      <p className="mt-2 max-w-md text-base leading-relaxed text-light-muted">
                        {step.body}
                      </p>
                    </div>

                    <div className="lg:col-span-7">
                      {index === 0 && (
                        <div className="max-w-xl rounded-[10px] border border-light/10 bg-surface-1 p-4 sm:p-5">
                          <div className="flex items-center justify-between gap-3 border-b border-light/10 pb-3">
                            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                              Sample roll-call
                            </span>
                            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-subtle">
                              Class 10 Physics
                            </span>
                          </div>
                          <ul className="divide-y divide-light/10">
                            {SAMPLE_ROWS.map((row) => (
                              <li
                                key={row.roll}
                                className="flex min-h-[52px] items-center justify-between gap-3"
                              >
                                <span className="flex items-baseline gap-3">
                                  <span className="tnum text-xs font-semibold text-light-subtle">
                                    {row.roll}
                                  </span>
                                  <span className="text-sm font-semibold text-light">
                                    {row.name}
                                  </span>
                                </span>
                                <span
                                  className={`text-xs font-bold uppercase tracking-[0.08em] ${
                                    row.state === "Absent"
                                      ? "text-danger"
                                      : "text-accent"
                                  }`}
                                >
                                  {row.state}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {index === 1 && (
                        <div className="max-w-xl rounded-[10px] border border-light/10 bg-surface-1 p-4 sm:p-5">
                          <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                            Sample parent message
                          </span>
                          <div className="mt-3 rounded-[10px] border-l-2 border-accent bg-surface-2 p-4">
                            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-light-muted">
                              {BRAND_FACTS.name} notice
                            </p>
                            <p className="mt-1.5 text-sm leading-relaxed text-light sm:text-base">
                              Rahul Verma was marked absent in today&apos;s Class 10 Physics
                              class.
                            </p>
                            <p className="mt-2 text-[11px] text-light-subtle tnum">
                              Sent on WhatsApp · no app needed
                            </p>
                          </div>
                        </div>
                      )}

                      {index === 2 && (
                        <div className="max-w-xl">
                          <div className="max-w-sm rounded-[6px] bg-white p-5 text-[#101010] shadow-modal">
                            <div className="border-t-4 border-accent pt-3">
                              <p className="text-[11px] font-bold uppercase tracking-[0.1em]">
                                Sankalp Science Academy
                              </p>
                              <p className="mt-0.5 text-[11px]">
                                Fee receipt · Sample
                              </p>
                            </div>
                            <dl className="mt-4 space-y-1.5 text-xs tnum">
                              <div className="flex justify-between gap-4 border-b border-black/10 pb-1.5">
                                <dt>Receipt no.</dt>
                                <dd className="font-bold">RCPT-2026-0142</dd>
                              </div>
                              <div className="flex justify-between gap-4 border-b border-black/10 pb-1.5">
                                <dt>Student</dt>
                                <dd className="font-bold">Rahul Verma</dd>
                              </div>
                              <div className="flex justify-between gap-4">
                                <dt>Amount received</dt>
                                <dd className="font-bold">₹3,499</dd>
                              </div>
                            </dl>
                            <p className="mt-4 text-[10px]">
                              A4 print ready on your institute letterhead.
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* 3. FEATURES */}
        <section id="features" className="border-b border-light/10 bg-surface-1 py-16 sm:py-24">
          <div className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-12">
            <Reveal>
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                What you get
              </p>
              <h2 className="mt-3 max-w-3xl text-[32px] font-extrabold leading-[1.05] tracking-[-0.03em] text-light sm:text-[48px]">
                What a coaching centre actually uses.
              </h2>
            </Reveal>

            <div className="mt-10 space-y-12 sm:space-y-16">
              {FEATURES.map((feature, index) => {
                const action = FEATURE_LINKS[index] || FEATURE_LINKS[0];
                const plateFirst = index % 2 === 1;
                return (
                  <Reveal key={feature.title} delay={index * 60}>
                    <article className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-12">
                      <div className={`lg:col-span-5 ${plateFirst ? "lg:order-2" : ""}`}>
                        {index === 0 && (
                          <div className="rounded-[10px] border border-light/10 bg-deep p-5">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-light/10 pb-3">
                              <span className="tnum text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                                Sample · Class 11 Physics · 28 students
                              </span>
                              <span className="rounded-full border border-light/15 bg-surface-2 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-light-muted">
                                Holiday off
                              </span>
                            </div>
                            <ul className="mt-1 divide-y divide-light/10">
                              <li className="flex min-h-[48px] items-center justify-between gap-3 border-l-2 border-l-transparent pl-3">
                                <span className="flex items-baseline gap-2.5 text-sm">
                                  <span className="tnum text-xs font-semibold text-light-subtle">101</span>
                                  <span className="font-semibold text-light">Ananya Roy</span>
                                </span>
                                <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-accent">
                                  Present
                                </span>
                              </li>
                              <li className="flex min-h-[48px] items-center justify-between gap-3 border-l-2 border-l-danger bg-danger/[0.06] pl-3 pr-2">
                                <span className="flex items-baseline gap-2.5 text-sm">
                                  <span className="tnum text-xs font-semibold text-light-subtle">102</span>
                                  <span className="font-semibold text-light">Rahul Verma</span>
                                </span>
                                <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-danger">
                                  Absent
                                </span>
                              </li>
                              <li className="flex min-h-[48px] items-center justify-between gap-3 border-l-2 border-l-transparent pl-3">
                                <span className="flex items-baseline gap-2.5 text-sm">
                                  <span className="tnum text-xs font-semibold text-light-subtle">103</span>
                                  <span className="font-semibold text-light">Priya Patel</span>
                                </span>
                                <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-accent">
                                  Present
                                </span>
                              </li>
                            </ul>
                            <div className="mt-3 flex items-center gap-2 rounded-md border border-accent/25 bg-accent-soft px-3 py-2 text-xs font-semibold text-light tnum">
                              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                              <span>1 absent notice queued on WhatsApp</span>
                            </div>
                          </div>
                        )}

                        {index === 1 && (
                          <div className="rounded-[10px] border border-light/10 bg-deep p-5">
                            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                              Sample · Automated reminder cadence
                            </p>
                            <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold tnum">
                              <span className="rounded-full border border-accent/30 bg-accent-soft px-2.5 py-1 text-accent">
                                7d before
                              </span>
                              <span className="text-light-subtle" aria-hidden="true">→</span>
                              <span className="rounded-full border border-accent/30 bg-accent-soft px-2.5 py-1 text-accent">
                                2d before
                              </span>
                              <span className="text-light-subtle" aria-hidden="true">→</span>
                              <span className="rounded-full border border-accent/30 bg-accent-soft px-2.5 py-1 text-accent">
                                Due date
                              </span>
                            </div>
                            <ul className="mt-4 divide-y divide-light/10 border-t border-light/10">
                              <li className="flex items-center justify-between gap-3 py-3 text-xs tnum">
                                <div className="min-w-0">
                                  <p className="font-semibold text-light truncate">INV-2026-0188 · Rahul Verma</p>
                                  <p className="mt-0.5 text-light-muted">Due in 2d</p>
                                </div>
                                <span className="shrink-0 font-bold text-light">₹3,499</span>
                              </li>
                              <li className="flex items-center justify-between gap-3 py-3 text-xs tnum">
                                <div className="min-w-0">
                                  <p className="font-semibold text-light truncate">RCPT-2026-0142 · Ananya Roy</p>
                                  <p className="mt-0.5 text-accent">Paid</p>
                                </div>
                                <span className="shrink-0 font-bold text-light">₹3,499</span>
                              </li>
                            </ul>
                          </div>
                        )}

                        {index === 2 && (
                          <div className="rounded-[8px] bg-white p-5 text-[#101010] shadow-modal">
                            <div className="border-t-4 border-accent pt-3">
                              <p className="text-[11px] font-bold uppercase tracking-[0.1em]">
                                Sankalp Science Academy
                              </p>
                              <p className="mt-0.5 text-[11px] text-[#4b5350]">
                                Term 1 Report Card · Sample
                              </p>
                            </div>
                            <table className="mt-4 w-full text-xs tnum">
                              <tbody className="divide-y divide-black/10">
                                <tr>
                                  <td className="py-2 font-medium">Physics</td>
                                  <td className="py-2 text-right font-bold">88/100</td>
                                </tr>
                                <tr>
                                  <td className="py-2 font-medium">Chemistry</td>
                                  <td className="py-2 text-right font-bold">82/100</td>
                                </tr>
                                <tr>
                                  <td className="py-2 font-medium">Mathematics</td>
                                  <td className="py-2 text-right font-bold">94/100</td>
                                </tr>
                              </tbody>
                            </table>
                            <div className="mt-3 flex items-center justify-between border-t border-black/15 pt-3 text-[11px] font-bold tnum">
                              <span>Overall 88% · Grade A</span>
                              <span className="font-medium text-[#4b5350]">Printable A4</span>
                            </div>
                          </div>
                        )}

                        {index === 3 && (
                          <div className="rounded-[10px] border border-light/10 bg-deep p-5">
                            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                              Sample · Student &amp; parent view
                            </p>
                            <dl className="mt-4 grid grid-cols-3 border-y border-light/10 tnum">
                              <div className="py-3 pr-2">
                                <dt className="text-[10px] font-semibold uppercase tracking-[0.08em] text-light-subtle">
                                  Attendance
                                </dt>
                                <dd className="mt-1 text-xl font-extrabold text-light">92%</dd>
                              </div>
                              <div className="border-l border-light/10 py-3 px-2">
                                <dt className="text-[10px] font-semibold uppercase tracking-[0.08em] text-light-subtle">
                                  Latest
                                </dt>
                                <dd className="mt-1 text-xl font-extrabold text-light">88/100</dd>
                              </div>
                              <div className="border-l border-light/10 py-3 pl-2">
                                <dt className="text-[10px] font-semibold uppercase tracking-[0.08em] text-light-subtle">
                                  Dues
                                </dt>
                                <dd className="mt-1 text-xl font-extrabold text-accent">₹0</dd>
                              </div>
                            </dl>
                            <div className="mt-4">
                              <p className="text-[11px] font-semibold text-light-muted">
                                WhatsApp self-service replies
                              </p>
                              <div className="mt-2 flex flex-wrap gap-1.5">
                                {["FEES", "ATTENDANCE", "PAID"].map((kw) => (
                                  <span
                                    key={kw}
                                    className="rounded-full border border-light/15 bg-surface-2 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.08em] text-light"
                                  >
                                    {kw}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className={`lg:col-span-7 ${plateFirst ? "lg:order-1" : ""}`}>
                        <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-subtle tnum">
                          0{index + 1}
                        </span>
                        <h3 className="mt-2 text-[26px] font-extrabold leading-[1.1] tracking-[-0.02em] text-light sm:text-[34px]">
                          {feature.title}
                        </h3>
                        <p className="mt-3 max-w-xl text-base leading-relaxed text-light-muted sm:text-lg">
                          {feature.body}
                        </p>
                        <Link
                          href={action.href}
                          className="nav-link mt-5 inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold text-light"
                        >
                          <span>{action.link}</span>
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                      </div>
                    </article>
                  </Reveal>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. WHY WHATSAPP */}
        <section className="border-b border-light/10">
          <div className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-12">
            <Reveal className="py-14 sm:py-20">
              <h2 className="max-w-3xl text-[32px] font-extrabold leading-[1.05] tracking-[-0.03em] text-light sm:text-[48px]">
                {COMPARISON.heading}
              </h2>
            </Reveal>

            <div className="grid grid-cols-1 md:grid-cols-2">
              <Reveal delay={60} className="border-t border-light/10 py-8 md:pr-10">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                  {COMPARISON.leftTitle}
                </h3>
                <ul className="mt-5 space-y-4">
                  {COMPARISON.leftPoints.map((point) => (
                    <li key={point} className="flex items-start gap-3 text-base leading-relaxed text-light-muted">
                      <X className="mt-1 h-4 w-4 shrink-0 text-light-subtle" aria-hidden="true" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </Reveal>

              <Reveal
                delay={140}
                className="border-t border-light/10 py-8 md:border-l md:border-l-accent/70 md:pl-10"
              >
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light">
                  {COMPARISON.rightTitle}
                </h3>
                <ul className="mt-5 space-y-4">
                  {COMPARISON.rightPoints.map((point) => (
                    <li key={point} className="flex items-start gap-3 text-base leading-relaxed text-light">
                      <Check className="mt-1 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </Reveal>
            </div>
          </div>
        </section>

        {/* 5. PRICING */}
        <PricingSection />

        {/* 6. FAQ */}
        <section id="faq" className="border-t border-light/10 py-16 sm:py-24">
          <div className="mx-auto max-w-3xl px-5 sm:px-8">
            <Reveal>
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                Questions
              </p>
              <h2 className="mt-3 text-[32px] font-extrabold leading-[1.05] tracking-[-0.03em] text-light sm:text-[48px]">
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
        <section className="relative isolate overflow-hidden border-t border-light/10 bg-deep">
          <Image
            src="/hero/classroom-hero.jpg"
            alt=""
            aria-hidden="true"
            fill
            sizes="100vw"
            className="object-cover object-[52%_45%]"
            style={{ zIndex: 0 }}
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-deep/80"
            style={{ zIndex: 1 }}
          />
          <div className="relative z-10 mx-auto max-w-[1280px] px-5 py-20 sm:px-8 sm:py-28 lg:px-12">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light">
              {BRAND_FACTS.trialNote}
            </p>
            <h2 className="mt-4 max-w-3xl text-[40px] font-extrabold leading-[0.98] tracking-[-0.03em] text-light sm:text-[76px]">
              Set it up this week.
            </h2>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-light/85 sm:text-lg">
              Import your students, mark one roll-call, and see the message a parent
              receives.
            </p>
            <Link
              href="/signup"
              className="mt-8 inline-flex min-h-[52px] items-center justify-center gap-2 rounded-md bg-light px-7 text-sm font-bold text-deep hover:bg-light/90"
            >
              <span>Start free · from ₹14,999/yr</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </main>

      <MarketingFooter />
      <StickyMobileCta />
    </div>
  );
}
