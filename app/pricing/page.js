import Link from "next/link";
import { ArrowRight } from "lucide-react";
import MarketingNavbar from "@/components/marketing/MarketingNavbar";
import MarketingFooter from "@/components/marketing/MarketingFooter";
import PricingSection from "@/components/marketing/PricingSection";
import InteractiveFeeCalculator from "@/components/marketing/InteractiveFeeCalculator";
import DemoRequestSection from "@/components/marketing/DemoRequestSection";
import StickyMobileCta from "@/components/marketing/StickyMobileCta";
import PlanLedger from "@/components/marketing/PlanLedger";
import Reveal from "@/components/ui/Reveal";
import { BRAND_FACTS } from "@/lib/content";
import { PLAN_LIST } from "@/lib/plans";

export const metadata = {
  title: "Pricing & INR Plans",
  description:
    `Published yearly INR pricing for ${BRAND_FACTS.name}: Starter ₹14,999/year, Growth ₹34,999/year, and Pro ₹69,999/year. Applicable taxes (18% GST) apply per plan.`,
  alternates: {
    canonical: "/pricing",
  },
};

const PAYMENT_RAILS = [
  {
    number: "01",
    title: "Invoice, UPI and bank transfer",
    detail:
      "Every yearly cycle is invoiced to the institute and settled by UPI or bank transfer. The operator records it in the platform ledger.",
  },
  {
    number: "02",
    title: "Yearly INR plan activation",
    detail:
      "Upgrade or switch tiers directly from your institute settings with published yearly INR pricing and zero setup fee.",
  },
  {
    number: "03",
    title: "Taxes and parent fee recording",
    detail:
      "Applicable taxes (18% GST) apply per plan. Admins record parent Cash, UPI, Bank Transfer, Cheque, or Online fee payments in the ledger.",
  },
];

export default function PricingPage() {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || `https://${BRAND_FACTS.plannedDomain}`;

  const offerCatalogJsonLd = {
    "@context": "https://schema.org",
    "@type": "OfferCatalog",
    name: `${BRAND_FACTS.name} INR Subscription Plans`,
    url: `${siteUrl}/pricing`,
    itemListElement: PLAN_LIST.map((plan, index) => ({
      "@type": "Offer",
      position: index + 1,
      name: plan.name,
      description: plan.description,
      price: String(plan.price_inr),
      priceCurrency: "INR",
      url: `${siteUrl}/signup?plan=${plan.tier}`,
    })),
  };

  return (
    <div className="flex min-h-screen flex-col justify-between bg-deep text-light">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(offerCatalogJsonLd) }}
      />
      <div>
        <MarketingNavbar />

        <main id="main-content">
          <section className="border-b border-light/10 px-5 pb-12 pt-14 sm:px-8 sm:pb-16 sm:pt-20 lg:px-12">
            <div className="mx-auto max-w-[1280px]">
              <Reveal>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                  Pricing
                </p>
                <h1 className="mt-4 max-w-4xl text-[36px] font-extrabold leading-[0.98] tracking-[-0.03em] text-light sm:text-[64px] lg:text-[72px]">
                  <span className="block">Published INR rates.</span>
                  <span className="block">No callback walls.</span>
                </h1>
                <p className="mt-5 max-w-2xl text-base leading-relaxed text-light-muted sm:text-lg">
                  Start on Starter, Growth, or Pro today. Yearly plans. Prices exclude 18% GST.
                </p>
                <div
                  id="hero-primary-ctas"
                  className="mt-8 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:gap-6"
                >
                  <Link
                    href="/signup?plan=starter"
                    className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-md bg-light px-7 text-sm font-bold text-deep hover:bg-light/90"
                  >
                    <span>Enquire now · from ₹14,999/yr</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  <a
                    href="#demo"
                    className="inline-flex min-h-[52px] items-center justify-center px-2 text-sm font-semibold text-light underline decoration-light/40 underline-offset-8 hover:decoration-light"
                  >
                    Book a walkthrough
                  </a>
                </div>
              </Reveal>
            </div>
          </section>

          <PricingSection compact />

          <InteractiveFeeCalculator />

          <section className="mx-auto max-w-[1280px] border-t border-light/10 px-5 py-16 sm:px-8 sm:py-24 lg:px-12">
            <Reveal>
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                Feature ledger
              </p>
              <h2 className="mt-3 max-w-3xl text-[32px] font-extrabold leading-[1.05] tracking-[-0.03em] text-light sm:text-[48px]">
                Feature and payment rails comparison
              </h2>
              <p className="mt-4 max-w-2xl text-base leading-relaxed text-light-muted">
                Yearly credit allowances, sender options, and INR payment options across all three
                {BRAND_FACTS.name} tiers.
              </p>
            </Reveal>

            <div className="mt-10">
              <PlanLedger />
            </div>

            <div className="mt-12 border-t border-light/10">
              {PAYMENT_RAILS.map((rail) => (
                <div
                  key={rail.number}
                  className="grid grid-cols-1 gap-3 border-b border-light/10 py-6 sm:grid-cols-12 sm:gap-6"
                >
                  <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-accent sm:col-span-2 tnum">
                    {rail.number}
                  </span>
                  <h3 className="text-lg font-extrabold text-light sm:col-span-4">
                    {rail.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-light-muted sm:col-span-6">
                    {rail.detail}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <DemoRequestSection />
        </main>
      </div>

      <MarketingFooter />
      <StickyMobileCta />
    </div>
  );
}
