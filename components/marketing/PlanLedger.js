"use client";
import { useState } from "react";
import { PLANS, PLAN_LIST } from "@/lib/plans";
import PillGlide from "@/components/ui/PillGlide";

const perPlan = (fn) => ({
  starter: fn(PLANS.starter),
  growth: fn(PLANS.growth),
  pro: fn(PLANS.pro),
});

const LEDGER_ROWS = [
  {
    feature: "Yearly subscription (excl. taxes)",
    ...perPlan((p) => `₹${p.price_inr.toLocaleString("en-IN")} / year`),
    numeric: true,
  },
  {
    feature: "Billing cycle and applicable taxes",
    starter: "365-day INR cycle · Applicable taxes (18% GST) apply",
    growth: "365-day INR cycle · Applicable taxes (18% GST) apply",
    pro: "365-day INR cycle · Applicable taxes (18% GST) apply",
  },
  {
    feature: "Yearly WhatsApp credit allowance",
    ...perPlan((p) => `${p.credits.toLocaleString("en-IN")} credits / year`),
    numeric: true,
  },
  {
    feature: "Credit cost per message",
    starter: "Utility alert: 1 credit · Announcement: 8 credits (paused)",
    growth: "Utility alert: 1 credit · Announcement: 8 credits (paused)",
    pro: "Utility alert: 1 credit · Announcement: 8 credits (paused)",
  },
  {
    feature: "Batches and active students",
    starter: "Up to 5 batches · 100 students",
    growth: "Up to 20 batches · 350 students",
    pro: "Unlimited batches · 1,000 students",
  },
  {
    feature: "Classroom roll-call and absent alerts",
    starter: "Included",
    growth: "Included",
    pro: "Included",
  },
  {
    feature: "Fee reminder autopilot (7d, 2d, due)",
    starter: "Manual fee reminders",
    growth: "Automated daily cron",
    pro: "Automated + bulk invoicing",
  },
  {
    feature: "Excel (.xlsx) roster and marks import",
    starter: "Manual roster entry",
    growth: "Included",
    pro: "Included",
  },
  {
    feature: "Two-slot white-label stationery",
    starter: "Standard letterhead",
    growth: "Logo + primary accent ink",
    pro: "Logo + accent + A4 print suite",
  },
  {
    feature: "WhatsApp sender",
    starter: "Shared sender setup",
    growth: "Shared sender setup",
    pro: "Own Meta WhatsApp number setup",
  },
  {
    feature: "Yearly credit exhaustion",
    starter: "WhatsApp sends pause until renewal or upgrade",
    growth: "WhatsApp sends pause until renewal or upgrade",
    pro: "WhatsApp sends pause until renewal or upgrade",
  },
  {
    feature: "Supported Indian payment rails",
    starter: "UPI or bank transfer against invoice",
    growth: "UPI or bank transfer against invoice",
    pro: "UPI or bank transfer against invoice",
  },
];

export default function PlanLedger() {
  const [mobilePlan, setMobilePlan] = useState("growth");
  const activePlan = PLAN_LIST.find((plan) => plan.tier === mobilePlan) || PLAN_LIST[1];

  return (
    <div>
      {/* Desktop hairline table */}
      <div className="hidden md:block">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-t border-b border-light/20">
              <th className="w-[26%] py-4 pr-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-light-subtle">
                Capability / term
              </th>
              {PLAN_LIST.map((plan) => (
                <th
                  key={plan.tier}
                  className={`w-[24.6%] py-4 pl-4 ${
                    plan.highlight ? "text-light" : "text-light-muted"
                  }`}
                >
                  <div className="text-base font-extrabold">{plan.label}</div>
                  <div className="mt-0.5 text-[11px] font-medium text-light-subtle tnum">
                    ₹{plan.price_inr.toLocaleString("en-IN")}/yr
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {LEDGER_ROWS.map((row) => (
              <tr key={row.feature} className="group border-b border-light/10 hover:bg-surface-1">
                <td className="sticky left-0 bg-deep py-3.5 pr-4 text-[13px] font-semibold text-light group-hover:bg-surface-1">
                  {row.feature}
                </td>
                {PLAN_LIST.map((plan) => (
                  <td
                    key={plan.tier}
                    className={`py-3.5 pl-4 text-[13px] ${
                      row.numeric ? "tnum" : ""
                    } ${
                      plan.highlight
                        ? "text-light"
                        : "text-light-muted"
                    }`}
                  >
                    {row[plan.tier]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile: same plan picker state, one column at a time */}
      <div className="md:hidden">
        <PillGlide
          ariaLabel="Choose a plan for comparison"
          items={PLAN_LIST.map((plan) => ({ value: plan.tier, label: plan.label }))}
          value={mobilePlan}
          onChange={setMobilePlan}
        />
        <div key={activePlan.tier} className="faq-panel mt-5 border-t border-light/20">
          {LEDGER_ROWS.map((row) => (
            <div
              key={row.feature}
              className="flex items-start justify-between gap-4 border-b border-light/10 py-3 text-[13px]"
            >
              <span className="text-light-muted">{row.feature}</span>
              <span className={`text-right font-semibold text-light ${row.numeric ? "tnum" : ""}`}>
                {row[activePlan.tier]}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
