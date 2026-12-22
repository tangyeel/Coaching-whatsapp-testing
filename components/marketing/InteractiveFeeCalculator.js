"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { PLANS } from "@/lib/plans";

export default function InteractiveFeeCalculator({ onSelectRecommendedPlan }) {
  const [studentCount, setStudentCount] = useState(120);
  const [batchCount, setBatchCount] = useState(4);

  // 3 utility alerts per student per month, 1 credit each, across the year.
  const estimatedYearlyCredits = studentCount * 3 * 12;

  let recommended = PLANS.growth;
  if (
    studentCount <= PLANS.starter.students &&
    batchCount <= PLANS.starter.batches &&
    estimatedYearlyCredits <= PLANS.starter.credits
  ) {
    recommended = PLANS.starter;
  } else if (
    studentCount > PLANS.growth.students ||
    batchCount > PLANS.growth.batches ||
    estimatedYearlyCredits > PLANS.growth.credits
  ) {
    recommended = PLANS.pro;
  }

  const signupHref = `/signup?plan=${recommended.tier}`;

  return (
    <section className="border-t border-light/10 bg-surface-1 py-16 sm:py-20">
      <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-10 px-5 sm:px-8 lg:grid-cols-12 lg:gap-14 lg:px-12">
        <div className="lg:col-span-7">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
            Quota estimator
          </p>
          <h2 className="mt-3 max-w-xl text-[28px] font-extrabold leading-[1.08] tracking-[-0.025em] text-light sm:text-[40px]">
            Estimate your yearly credit allowance
          </h2>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-light-muted sm:text-base">
            Adjust active students and batches to estimate yearly utility alerts:
            absent notices, 7d / 2d / due reminders, and test results. Each utility alert costs 1 credit.
          </p>

          <div className="mt-8 space-y-8">
            <div>
              <div className="mb-2 flex items-baseline justify-between gap-4">
                <label htmlFor="calc-students" className="text-sm font-semibold text-light">
                  Active students
                </label>
                <span className="text-2xl font-extrabold text-light tnum">{studentCount}</span>
              </div>
              <input
                id="calc-students"
                type="range"
                min="20"
                max="1500"
                step="10"
                value={studentCount}
                onChange={(e) => setStudentCount(Number(e.target.value))}
                className="h-11 w-full cursor-pointer accent-[color:var(--accent)]"
                style={{ accentColor: "var(--accent)" }}
              />
              <div className="flex justify-between text-[11px] text-light-subtle tnum">
                <span>20</span>
                <span>750</span>
                <span>1,500</span>
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-baseline justify-between gap-4">
                <label htmlFor="calc-batches" className="text-sm font-semibold text-light">
                  Active batches
                </label>
                <span className="text-2xl font-extrabold text-light tnum">{batchCount}</span>
              </div>
              <input
                id="calc-batches"
                type="range"
                min="1"
                max="20"
                step="1"
                value={batchCount}
                onChange={(e) => setBatchCount(Number(e.target.value))}
                className="h-11 w-full cursor-pointer"
                style={{ accentColor: "var(--accent)" }}
              />
              <div className="flex justify-between text-[11px] text-light-subtle tnum">
                <span>1</span>
                <span>10</span>
                <span>20</span>
              </div>
            </div>
          </div>
        </div>

        <div className="min-w-0 lg:col-span-5">
          <div className="rounded-[10px] border border-light/10 border-t-2 border-t-accent bg-deep p-5 sm:p-6">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
              Recommended plan
            </span>
            <div className="mt-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
              <div className="min-w-0 text-[26px] font-extrabold leading-none tracking-[-0.03em] text-light sm:text-[32px]">
                {recommended.name}
              </div>
              <div className="shrink-0 text-right tnum">
                <div className="text-xl font-extrabold text-light sm:text-2xl">
                  ₹{recommended.price_inr.toLocaleString("en-IN")}
                  <span className="text-xs font-medium text-light-muted">/yr</span>
                </div>
                <span className="block text-[11px] text-light-muted">+ 18% GST</span>
              </div>
            </div>

            <dl className="mt-5 grid grid-cols-1 border-y border-light/10 text-xs tnum min-[380px]:grid-cols-2">
              <div className="min-w-0 py-3.5 min-[380px]:pr-4">
                <dt className="text-light-muted">Estimated yearly alerts</dt>
                <dd className="mt-1 text-base font-extrabold text-light sm:text-lg">
                  ~{estimatedYearlyCredits.toLocaleString("en-IN")} credits
                </dd>
              </div>
              <div className="min-w-0 border-t border-light/10 py-3.5 min-[380px]:border-l min-[380px]:border-t-0 min-[380px]:pl-4">
                <dt className="text-light-muted">Included allowance</dt>
                <dd className="mt-1 text-base font-extrabold text-light sm:text-lg">
                  {recommended.credits.toLocaleString("en-IN")} credits/yr
                </dd>
              </div>
            </dl>

            <ul className="mt-5 space-y-2 text-xs text-light-muted">
              {recommended.features.slice(1, 4).map((feat, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                  <span className="min-w-0">{feat}</span>
                </li>
              ))}
            </ul>

            <Link
              href={signupHref}
              onClick={() => onSelectRecommendedPlan && onSelectRecommendedPlan(recommended.label)}
              className="mt-6 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-light px-4 text-sm font-bold text-deep hover:bg-light/90"
            >
              <span>Start {recommended.label}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>

            <p className="mt-3 text-[11px] text-light-subtle">
              Estimate only. 3 utility alerts per student per month, 1 credit each. Announcements are paused.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
