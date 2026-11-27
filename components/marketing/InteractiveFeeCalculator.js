"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Calculator, Check } from "lucide-react";
import { PLANS } from "@/lib/plans";

export default function InteractiveFeeCalculator({ onSelectRecommendedPlan }) {
  const [studentCount, setStudentCount] = useState(120);
  const [batchCount, setBatchCount] = useState(4);

  const estimatedMonthlyMsgs = studentCount * 3;

  let recommended = PLANS.growth;
  if (studentCount <= 50 && batchCount <= 2 && estimatedMonthlyMsgs <= 500) {
    recommended = PLANS.starter;
  } else if (studentCount > 250 || batchCount > 10 || estimatedMonthlyMsgs > 2000) {
    recommended = PLANS.pro;
  }
  if (estimatedMonthlyMsgs > 5000 || studentCount > 1000) {
    recommended = PLANS.enterprise;
  }

  const signupHref =
    recommended.tier === "enterprise"
      ? "#demo?plan=enterprise"
      : `/signup?plan=${recommended.tier}`;

  return (
    <section className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto border-t border-rule">
      <div className="bg-sheet border border-rule-strong rounded-lg p-6 sm:p-10 shadow-sm">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-stamp uppercase tracking-wider">
                <Calculator className="w-3.5 h-3.5" />
                <span>WhatsApp Quota Estimator</span>
              </div>
              <h2 className="font-serif text-2xl sm:text-3xl font-medium text-ink tracking-tight">
                Estimate your monthly message allowance before choosing a tier
              </h2>
              <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">
                Adjust active student count and batches to estimate typical monthly Utility alerts (absent notices, 7d/2d/due reminders, and test results).
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs font-semibold mb-1">
                <label htmlFor="calc-students" className="text-ink">
                  Active Students
                </label>
                <span className="text-stamp font-mono text-sm font-bold tnum">
                  {studentCount} Students
                </span>
              </div>
              <div className="min-h-[44px] flex items-center">
                <input
                  id="calc-students"
                  type="range"
                  min="20"
                  max="800"
                  step="10"
                  value={studentCount}
                  onChange={(e) => setStudentCount(Number(e.target.value))}
                  className="w-full h-2 bg-well rounded-lg cursor-pointer accent-stamp"
                />
              </div>
              <div className="flex justify-between text-[11px] text-ink-subtle font-mono tnum">
                <span>20</span>
                <span>400</span>
                <span>800</span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs font-semibold mb-1">
                <label htmlFor="calc-batches" className="text-ink">
                  Active Batches
                </label>
                <span className="text-ink font-mono text-sm font-bold tnum">
                  {batchCount} {batchCount === 1 ? "Batch" : "Batches"}
                </span>
              </div>
              <div className="min-h-[44px] flex items-center">
                <input
                  id="calc-batches"
                  type="range"
                  min="1"
                  max="20"
                  step="1"
                  value={batchCount}
                  onChange={(e) => setBatchCount(Number(e.target.value))}
                  className="w-full h-2 bg-well rounded-lg cursor-pointer accent-stamp"
                />
              </div>
              <div className="flex justify-between text-[11px] text-ink-subtle font-mono tnum">
                <span>1</span>
                <span>10</span>
                <span>20</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 bg-paper border border-rule rounded-lg p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-rule">
              <div>
                <span className="text-[11px] font-mono uppercase tracking-wider text-ink-muted block">
                  Recommended Plan
                </span>
                <div className="font-serif text-2xl font-medium text-ink mt-0.5">
                  {recommended.name}
                </div>
              </div>
              <div className="text-right">
                <div className="text-2xl font-bold text-ink tnum">
                  ₹{recommended.price_inr.toLocaleString("en-IN")}
                  <span className="text-xs font-normal text-ink-muted">/mo</span>
                </div>
                <span className="text-[11px] text-ink-muted block">+ 18% GST</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs tnum">
              <div className="p-3 bg-sheet border border-rule rounded-md">
                <span className="text-ink-muted block">Estimated Monthly Dispatch</span>
                <span className="font-mono font-bold text-ink text-base mt-0.5 block">
                  ~{estimatedMonthlyMsgs.toLocaleString("en-IN")} msgs
                </span>
              </div>
              <div className="p-3 bg-sheet border border-rule rounded-md">
                <span className="text-ink-muted block">Plan Included Allowance</span>
                <span className="font-mono font-bold text-stamp text-base mt-0.5 block">
                  {recommended.quota.toLocaleString("en-IN")} msgs/mo
                </span>
              </div>
            </div>

            <ul className="space-y-1.5 text-xs text-ink-muted">
              {recommended.features.slice(0, 3).map((feat, idx) => (
                <li key={idx} className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-stamp shrink-0" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>

            <Link
              href={signupHref}
              onClick={() => onSelectRecommendedPlan && onSelectRecommendedPlan(recommended.label)}
              className="btn-folio w-full min-h-[46px] px-4 rounded-md bg-stamp hover:bg-stamp-hover text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-2"
            >
              <span>
                {recommended.tier === "enterprise"
                  ? "Book Walkthrough for Enterprise"
                  : `Start Trial on ${recommended.label} Plan`}
              </span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
