"use client";
import Link from "next/link";
import { Check, ArrowRight } from "lucide-react";
import { PLAN_LIST } from "@/lib/plans";
import { BRAND_FACTS } from "@/lib/content";

export default function PricingSection({ onSelectPlan, compact = false }) {
  return (
    <section
      id="pricing"
      className={`${compact ? "pt-6 pb-14 sm:pt-8 sm:pb-16" : "py-14 sm:py-18"} px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto ${
        compact ? "" : "border-t border-rule"
      }`}
    >
      {!compact && (
        <div className="max-w-3xl mb-10">
          <span className="text-xs font-mono font-semibold uppercase tracking-wider text-stamp block mb-2">
            Transparent INR Pricing
          </span>
          <h2 className="font-serif text-3xl sm:text-4xl font-medium text-ink tracking-tight">
            Published institute rates with included monthly WhatsApp allowances
          </h2>
          <p className="mt-3 text-sm sm:text-base text-ink-muted leading-relaxed">
            Every tier includes attendance roll-call, fee ledgers, faculty isolation, and two-slot academy branding.{" "}
            {BRAND_FACTS.gstNote}.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
        {PLAN_LIST.map((plan) => {
          const isHighlighted = plan.highlight;
          const isEnterprise = plan.tier === "enterprise";
          const actionHref = isEnterprise ? "#demo?plan=enterprise" : `/signup?plan=${plan.tier}`;
          // Skip redundant first line that repeats the WhatsApp quota already displayed prominently above
          const displayFeatures = plan.features.filter(
            (feat) => !/WhatsApp Messages \/ month$/i.test(feat)
          );

          return (
            <div
              key={plan.tier}
              className={`sheet-lift rounded-lg flex flex-col justify-between p-6 border ${
                isHighlighted
                  ? "bg-sheet border-stamp ring-1 ring-stamp"
                  : "bg-sheet border-rule"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <h3 className="font-serif text-xl font-medium text-ink">{plan.label}</h3>
                  {plan.badge && (
                    <span
                      className={`text-[10px] font-mono font-semibold uppercase px-2 py-0.5 rounded ${
                        isHighlighted
                          ? "bg-stamp text-white"
                          : "bg-well text-ink-muted border border-rule"
                      }`}
                    >
                      {plan.badge}
                    </span>
                  )}
                </div>

                <p className="text-xs text-ink-muted min-h-[36px] leading-relaxed">
                  {plan.description}
                </p>

                <div className="my-5 py-4 border-y border-rule">
                  <div className="flex items-baseline gap-1 tnum">
                    <span className="text-3xl font-bold text-ink">
                      ₹{plan.price_inr.toLocaleString("en-IN")}
                    </span>
                    <span className="text-xs text-ink-muted">/ month</span>
                  </div>
                  <div className="mt-1.5 text-xs font-mono font-semibold text-stamp tnum">
                    {plan.quota.toLocaleString("en-IN")} WhatsApp msgs / mo
                  </div>
                </div>

                <ul className="space-y-2.5 mb-6">
                  {displayFeatures.map((feat, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-xs text-ink">
                      <Check className="w-3.5 h-3.5 text-stamp shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                href={actionHref}
                onClick={() => onSelectPlan && onSelectPlan(plan.label)}
                className={`btn-folio w-full min-h-[44px] px-4 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 ${
                  isHighlighted
                    ? "bg-stamp hover:bg-stamp-hover text-white"
                    : "bg-paper hover:bg-well text-ink border border-rule-strong"
                }`}
              >
                <span>{isEnterprise ? "Book Walkthrough" : `Choose ${plan.label}`}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          );
        })}
      </div>

      <div className="mt-8 p-4 bg-well/60 border border-rule rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-ink-muted">
        <span>
          <strong>Subscription Checkout:</strong> UPI, NetBanking, Debit &amp; Credit Cards via Razorpay.
        </span>
        <span className="font-mono text-ink shrink-0">Zero setup fee</span>
      </div>
    </section>
  );
}
