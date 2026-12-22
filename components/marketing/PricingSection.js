"use client";
import { useState } from "react";
import Link from "next/link";
import { Check, ArrowRight } from "lucide-react";
import { PLAN_LIST } from "@/lib/plans";
import { BRAND_FACTS } from "@/lib/content";
import PillGlide from "@/components/ui/PillGlide";

export default function PricingSection({ onSelectPlan, compact = false }) {
  const [mobilePlan, setMobilePlan] = useState("growth");
  const activeMobile = PLAN_LIST.find((plan) => plan.tier === mobilePlan) || PLAN_LIST[0];

  return (
    <section
      id="pricing"
      className={`mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-12 ${
        compact ? "py-10 sm:py-14" : "border-t border-light/10 py-16 sm:py-24"
      }`}
    >
      {!compact && (
        <div className="max-w-3xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
            Pricing
          </p>
          <h2 className="mt-3 text-[32px] font-extrabold leading-[1.05] tracking-[-0.03em] text-light sm:text-[48px]">
            Plain yearly pricing, no setup fee.
          </h2>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-light-muted sm:text-lg">
            Every plan includes attendance, fee reminders and receipts. 1 credit per utility alert.{" "}
            {BRAND_FACTS.gstNote}.
          </p>
        </div>
      )}

      {/* Mobile: PillGlide plan picker, one plan at a time */}
      <div className="mt-8 md:hidden">
        <PillGlide
          ariaLabel="Choose a plan"
          items={PLAN_LIST.map((plan) => ({ value: plan.tier, label: plan.label }))}
          value={mobilePlan}
          onChange={setMobilePlan}
        />
        <div key={activeMobile.tier} className="faq-panel mt-5 rounded-[10px] border border-light/10 bg-surface-1 p-5">
          <PlanBlock plan={activeMobile} onSelectPlan={onSelectPlan} />
        </div>
      </div>

      {/* Desktop: three yearly plans on hairlines */}
      <div className="mt-10 hidden border-t border-light/10 md:grid md:grid-cols-3">
        {PLAN_LIST.map((plan, index) => {
          const actionHref = `/signup?plan=${plan.tier}`;
          const isFirst = index === 0;
          const isLast = index === PLAN_LIST.length - 1;

          return (
            <div
              key={plan.tier}
              className={`relative flex min-w-0 flex-col justify-between border-t-2 py-7 ${
                plan.highlight
                  ? "border-accent bg-surface-1 px-5"
                  : "border-transparent"
              } ${isFirst ? "pr-5" : isLast ? "pl-5" : "px-5"} ${
                index !== 0 ? "border-l border-l-light/10" : ""
              }`}
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-[22px] font-extrabold tracking-[-0.01em] text-light">
                    {plan.label}
                  </h3>
                  {plan.badge && (
                    <span className="rounded-full border border-accent/40 bg-accent-soft px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-accent">
                      {plan.badge}
                    </span>
                  )}
                </div>

                <div className="mt-5 flex flex-wrap items-baseline gap-x-1.5 gap-y-1">
                  <span className="text-[36px] font-extrabold leading-none tracking-[-0.03em] text-light tnum lg:text-[44px]">
                    ₹{plan.price_inr.toLocaleString("en-IN")}
                  </span>
                  <span className="text-xs text-light-muted">/ year</span>
                </div>
                <p className="mt-2 text-xs font-semibold text-light-muted tnum">
                  {plan.credits.toLocaleString("en-IN")} WhatsApp credits / year
                </p>

                <ul className="mt-6 space-y-2.5">
                  {plan.features.map((feat, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-[13px] leading-snug text-light">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                href={actionHref}
                onClick={() => onSelectPlan && onSelectPlan(plan.label)}
                className={`mt-7 inline-flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-md px-4 text-sm font-bold ${
                  plan.highlight
                    ? "bg-light text-deep hover:bg-light/90"
                    : "border border-light/20 bg-surface-1 text-light hover:bg-surface-2"
                }`}
              >
                <span>Start {plan.label}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          );
        })}
      </div>

      <p className="mt-8 text-center text-xs text-light-muted md:text-left">
        Invoice, UPI, or bank transfer. {BRAND_FACTS.gstNote}. {BRAND_FACTS.trialNote}.
      </p>
    </section>
  );
}

function PlanBlock({ plan, onSelectPlan }) {
  const actionHref = `/signup?plan=${plan.tier}`;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-[22px] font-extrabold tracking-[-0.01em] text-light">
          {plan.label}
        </h3>
        {plan.badge && (
          <span className="rounded-full border border-accent/40 bg-accent-soft px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-accent">
            {plan.badge}
          </span>
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-baseline gap-x-1.5 gap-y-1">
        <span className="text-[36px] font-extrabold leading-none tracking-[-0.03em] text-light tnum sm:text-[44px]">
          ₹{plan.price_inr.toLocaleString("en-IN")}
        </span>
        <span className="text-xs text-light-muted">/ year</span>
      </div>
      <p className="mt-2 text-xs font-semibold text-light-muted tnum">
        {plan.credits.toLocaleString("en-IN")} WhatsApp credits / year
      </p>
      <ul className="mt-5 space-y-2.5">
        {plan.features.map((feat, idx) => (
          <li key={idx} className="flex items-start gap-2 text-sm leading-snug text-light">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
            <span>{feat}</span>
          </li>
        ))}
      </ul>
      <Link
        href={actionHref}
        onClick={() => onSelectPlan && onSelectPlan(plan.label)}
        className={`mt-6 inline-flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-md px-4 text-sm font-bold ${
          plan.highlight
            ? "bg-light text-deep hover:bg-light/90"
            : "border border-light/20 bg-surface-1 text-light hover:bg-surface-2"
        }`}
      >
        <span>Start {plan.label}</span>
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    </div>
  );
}
