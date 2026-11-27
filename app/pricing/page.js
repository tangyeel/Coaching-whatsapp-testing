import Link from "next/link";
import { Check, ArrowRight, FileCheck2, Landmark, ShieldCheck } from "lucide-react";
import MarketingNavbar from "@/components/marketing/MarketingNavbar";
import MarketingFooter from "@/components/marketing/MarketingFooter";
import PricingSection from "@/components/marketing/PricingSection";
import InteractiveFeeCalculator from "@/components/marketing/InteractiveFeeCalculator";
import DemoRequestSection from "@/components/marketing/DemoRequestSection";
import { BRAND_FACTS } from "@/lib/content";
import { PLAN_LIST } from "@/lib/plans";

export const metadata = {
  title: "Pricing & INR Plans",
  description:
    "Published monthly INR pricing for CoachingPulse: Starter ₹1,499/mo, Growth ₹3,499/mo, Pro ₹6,999/mo, and Enterprise ₹14,999/mo. Applicable taxes (18% GST) apply per plan.",
  alternates: {
    canonical: "/pricing",
  },
};

const LEDGER_ROWS = [
  {
    feature: "Monthly Subscription (excl. taxes)",
    starter: "₹1,499 / mo",
    growth: "₹3,499 / mo",
    pro: "₹6,999 / mo",
    enterprise: "₹14,999 / mo",
    numeric: true,
  },
  {
    feature: "Billing Cycle & Applicable Taxes",
    starter: "30-day INR cycle · Applicable taxes (18% GST) apply",
    growth: "30-day INR cycle · Applicable taxes (18% GST) apply",
    pro: "30-day INR cycle · Applicable taxes (18% GST) apply",
    enterprise: "30-day INR cycle · Applicable taxes (18% GST) apply",
  },
  {
    feature: "Monthly WhatsApp Allowance",
    starter: "500 msgs / mo",
    growth: "2,000 msgs / mo",
    pro: "5,000 msgs / mo",
    enterprise: "15,000+ msgs / mo",
    numeric: true,
  },
  {
    feature: "Batches & Active Students",
    starter: "Up to 2 batches · 50 students",
    growth: "Up to 10 batches · 250 students",
    pro: "Unlimited batches & students",
    enterprise: "Multi-branch unlimited",
  },
  {
    feature: "Classroom Roll-Call & Absent Alerts",
    starter: "Included",
    growth: "Included",
    pro: "Included",
    enterprise: "Included",
  },
  {
    feature: "Fee Reminder Autopilot (7d, 2d, Due)",
    starter: "Manual fee reminders",
    growth: "Automated daily cron",
    pro: "Automated + bulk invoicing",
    enterprise: "Automated + custom rules",
  },
  {
    feature: "Excel (.xlsx) Roster & Marks Import",
    starter: "Standard roster entry",
    growth: "Included",
    pro: "Included",
    enterprise: "Included",
  },
  {
    feature: "Two-Slot White-Label Stationery",
    starter: "Standard letterhead",
    growth: "Logo + Primary Accent Ink",
    pro: "Logo + Accent + A4 print suite",
    enterprise: "Multi-branch brand kits",
  },
  {
    feature: "Meta WhatsApp Number Ownership",
    starter: "Standard WhatsApp delivery",
    growth: "Priority WhatsApp delivery",
    pro: "Dedicated Meta Phone Number ID",
    enterprise: "Dedicated WABA & templates",
  },
  {
    feature: "Monthly Quota Exhaustion",
    starter: "WhatsApp sends pause until reset or upgrade",
    growth: "WhatsApp sends pause until reset or upgrade",
    pro: "WhatsApp sends pause until reset or upgrade",
    enterprise: "Custom quota scaling & alerts",
  },
  {
    feature: "Supported Indian Payment Rails",
    starter: "UPI, NetBanking, Cards (Razorpay)",
    growth: "UPI, NetBanking, Cards (Razorpay)",
    pro: "UPI, NetBanking, Cards (Razorpay)",
    enterprise: "Razorpay checkout · Guided onboarding",
  },
];

const PAYMENT_RAILS = [
  {
    title: "Razorpay Checkout (UPI & Cards)",
    detail:
      "Instant 30-day institute subscription activation via UPI apps, RuPay/Visa/Mastercard, and Indian NetBanking.",
  },
  {
    title: "30-Day INR Plan Activation",
    detail:
      "Upgrade or switch tiers directly from your institute settings with published monthly INR pricing and zero setup fee.",
  },
  {
    title: "Taxes & Parent Fee Recording",
    detail:
      "Applicable taxes (18% GST) apply per plan. Admins record parent Cash, UPI, Bank Transfer, Cheque, or Online fee payments in the ledger.",
  },
];

export default function PricingPage() {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://coachingpulse.in";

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
      url:
        plan.tier === "enterprise"
          ? `${siteUrl}/pricing#demo`
          : `${siteUrl}/signup?plan=${plan.tier}`,
    })),
  };

  return (
    <div className="min-h-screen bg-paper text-ink flex flex-col justify-between">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(offerCatalogJsonLd) }}
      />
      <div>
        <MarketingNavbar />

        <main>
          {/* Procurement Header */}
          <section className="paper-grain border-b border-rule pt-6 pb-6 sm:pt-8 sm:pb-8 px-4 sm:px-6 lg:px-8">
            <div className="max-w-4xl mx-auto text-center space-y-3">
              <div className="inline-flex items-center px-3 py-1 rounded bg-well border border-rule text-[11px] font-mono font-medium text-ink-muted">
                {BRAND_FACTS.trialNote}
              </div>

              <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-medium text-ink tracking-[-0.025em] leading-[1.1]">
                Published INR rates with{" "}
                <em className="italic text-stamp font-normal">no callback walls</em>
              </h1>

              <p className="text-sm sm:text-base text-ink-muted leading-relaxed max-w-2xl mx-auto">
                Start your institute trial immediately on Starter, Growth, or Pro. {BRAND_FACTS.gstNote}.
              </p>

              <div className="pt-1 flex flex-col sm:flex-row items-center justify-center gap-3">
                <Link
                  href="/signup?plan=growth"
                  className="btn-folio w-full sm:w-auto min-h-[44px] px-6 rounded-md bg-stamp hover:bg-stamp-hover text-white font-semibold text-sm inline-flex items-center justify-center gap-2"
                >
                  <span>Start 14-Day Free Trial</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <a
                  href="#demo"
                  className="btn-folio w-full sm:w-auto min-h-[44px] px-5 rounded-md bg-sheet hover:bg-well text-ink border border-rule-strong font-semibold text-sm inline-flex items-center justify-center"
                >
                  Book Walkthrough
                </a>
              </div>
            </div>
          </section>

          {/* 4-Tier Stationery Plan Matrix (Compact single header) */}
          <PricingSection compact />

          {/* Interactive Batch & WhatsApp Quota Estimator */}
          <InteractiveFeeCalculator />

          {/* Indian INR Feature & Payment Rails Ledger */}
          <section className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto border-t border-rule">
            <div className="max-w-3xl mb-10">
              <span className="text-xs font-mono font-semibold uppercase tracking-wider text-stamp block mb-2">
                Procurement &amp; Capabilities Ledger
              </span>
              <h2 className="font-serif text-3xl sm:text-4xl font-medium text-ink tracking-tight">
                Feature &amp; Indian payment rails comparison
              </h2>
              <p className="mt-3 text-sm sm:text-base text-ink-muted leading-relaxed">
                Exact monthly allowances, Meta Cloud API provisioning, and INR payment options across all four CoachingPulse tiers.
              </p>
            </div>

            {/* Desktop Hairline Ledger Table */}
            <div className="hidden md:block bg-sheet border border-rule-strong rounded-lg overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-well/70 border-b border-rule-strong text-xs">
                      <th className="py-3.5 px-4 font-semibold text-ink w-[28%]">
                        Capability / Term
                      </th>
                      {PLAN_LIST.map((plan) => (
                        <th
                          key={plan.tier}
                          className={`py-3.5 px-4 font-serif text-base font-medium w-[18%] ${
                            plan.highlight ? "text-stamp bg-stamp-soft/50" : "text-ink"
                          }`}
                        >
                          <div>{plan.label}</div>
                          <div className="font-sans text-[11px] font-mono text-ink-muted tnum mt-0.5">
                            ₹{plan.price_inr.toLocaleString("en-IN")}/mo
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule text-xs">
                    {LEDGER_ROWS.map((row) => (
                      <tr key={row.feature} className="hover:bg-paper/70 transition-colors">
                        <td className="py-3 px-4 font-medium text-ink">{row.feature}</td>
                        <td className={`py-3 px-4 text-ink-muted ${row.numeric ? "font-mono tnum text-ink font-medium" : ""}`}>
                          {row.starter}
                        </td>
                        <td className={`py-3 px-4 bg-stamp-soft/20 text-ink ${row.numeric ? "font-mono tnum font-semibold text-stamp" : ""}`}>
                          {row.growth}
                        </td>
                        <td className={`py-3 px-4 text-ink-muted ${row.numeric ? "font-mono tnum text-ink font-medium" : ""}`}>
                          {row.pro}
                        </td>
                        <td className={`py-3 px-4 text-ink-muted ${row.numeric ? "font-mono tnum text-ink font-medium" : ""}`}>
                          {row.enterprise}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Mobile Stacked Ledger Cards */}
            <div className="md:hidden space-y-4">
              {PLAN_LIST.map((plan) => (
                <div
                  key={plan.tier}
                  className={`bg-sheet border rounded-lg p-5 space-y-3 border-l-[3px] ${
                    plan.highlight
                      ? "border-stamp border-l-stamp"
                      : "border-rule border-l-rule-strong"
                  }`}
                >
                  <div className="flex items-baseline justify-between border-b border-rule pb-2.5">
                    <h3 className="font-serif text-xl font-medium text-ink">{plan.name}</h3>
                    <span className="font-mono text-sm font-bold text-ink tnum">
                      ₹{plan.price_inr.toLocaleString("en-IN")}/mo
                    </span>
                  </div>
                  <dl className="space-y-2 text-xs">
                    {LEDGER_ROWS.slice(1).map((row) => (
                      <div key={row.feature} className="flex justify-between gap-3 py-1 border-b border-rule/60 last:border-b-0">
                        <dt className="text-ink-muted">{row.feature}</dt>
                        <dd className="text-right font-medium text-ink tnum">{row[plan.tier]}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ))}
            </div>

            {/* Payment Rails Strip */}
            <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="bg-sheet border border-rule rounded-lg p-5 space-y-2">
                <div className="flex items-center gap-2 text-xs font-mono font-semibold uppercase tracking-wider text-stamp">
                  <Landmark className="w-4 h-4" />
                  <span>Razorpay UPI &amp; Cards</span>
                </div>
                <h3 className="font-serif text-lg font-medium text-ink">{PAYMENT_RAILS[0].title}</h3>
                <p className="text-xs text-ink-muted leading-relaxed">{PAYMENT_RAILS[0].detail}</p>
              </div>
              <div className="bg-sheet border border-rule rounded-lg p-5 space-y-2">
                <div className="flex items-center gap-2 text-xs font-mono font-semibold uppercase tracking-wider text-stamp">
                  <ShieldCheck className="w-4 h-4" />
                  <span>30-Day Plan Billing</span>
                </div>
                <h3 className="font-serif text-lg font-medium text-ink">{PAYMENT_RAILS[1].title}</h3>
                <p className="text-xs text-ink-muted leading-relaxed">{PAYMENT_RAILS[1].detail}</p>
              </div>
              <div className="bg-sheet border border-rule rounded-lg p-5 space-y-2">
                <div className="flex items-center gap-2 text-xs font-mono font-semibold uppercase tracking-wider text-stamp">
                  <FileCheck2 className="w-4 h-4" />
                  <span>Taxes &amp; Fee Recording</span>
                </div>
                <h3 className="font-serif text-lg font-medium text-ink">{PAYMENT_RAILS[2].title}</h3>
                <p className="text-xs text-ink-muted leading-relaxed">{PAYMENT_RAILS[2].detail}</p>
              </div>
            </div>
          </section>

          {/* Guided Walkthrough Form */}
          <DemoRequestSection />
        </main>
      </div>

      <MarketingFooter />
    </div>
  );
}
