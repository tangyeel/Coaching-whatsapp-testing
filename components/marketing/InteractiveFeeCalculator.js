"use client";
import { useState } from "react";
import { IndianRupee, Clock, ArrowRight, Zap, CheckCircle2 } from "lucide-react";

export default function InteractiveFeeCalculator({ onSelectRecommendedPlan }) {
  const [studentCount, setStudentCount] = useState(150);
  const [avgMonthlyFee, setAvgMonthlyFee] = useState(2500);

  // Financial model metrics
  const totalMonthlyBilling = studentCount * avgMonthlyFee;
  // Typically 15-20% fees get delayed without automated reminders
  const typicalDelayedFees = Math.round(totalMonthlyBilling * 0.18);
  // Manual phone follow-up hours: ~8 mins per defaulter student
  const hoursSaved = Math.round((studentCount * 0.25 * 8) / 60);

  // Recommended plan
  let recommendedPlan = "Growth";
  let recommendedTier = "growth";
  let planPrice = 3499;

  if (studentCount <= 50) {
    recommendedPlan = "Starter";
    recommendedTier = "starter";
    planPrice = 1499;
  } else if (studentCount > 350) {
    recommendedPlan = "Pro";
    recommendedTier = "pro";
    planPrice = 6999;
  }

  return (
    <section className="py-20 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto border-t border-slate-900">
      <div className="text-center max-w-2xl mx-auto mb-12">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-semibold uppercase tracking-wider mb-3">
          <Zap className="w-3.5 h-3.5" />
          Interactive Fee Recovery Calculator
        </div>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
          Calculate your time and fee recovery return.
        </h2>
        <p className="mt-2 text-xs sm:text-sm text-slate-400">
          See exactly how much delayed revenue our 7d / 2d autopilot recovers for your academy.
        </p>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-10 shadow-2xl">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Column: Sliders */}
          <div className="lg:col-span-6 space-y-6">
            <div>
              <div className="flex items-center justify-between text-xs font-semibold mb-2">
                <span className="text-slate-300 uppercase tracking-wider">Active Students</span>
                <span className="text-blue-400 font-mono text-base font-bold">{studentCount} Students</span>
              </div>
              <input
                type="range"
                min="20"
                max="600"
                step="10"
                value={studentCount}
                onChange={(e) => setStudentCount(Number(e.target.value))}
                className="w-full h-2 bg-slate-950 rounded-lg appearance-none cursor-pointer accent-blue-500"
              />
              <div className="flex justify-between text-[10px] text-slate-500 font-mono mt-1">
                <span>20 (Small Tuition)</span>
                <span>250 (Academy)</span>
                <span>600+ (Multi-Batch)</span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs font-semibold mb-2">
                <span className="text-slate-300 uppercase tracking-wider">Average Monthly Tuition / Student</span>
                <span className="text-emerald-400 font-mono text-base font-bold">₹{avgMonthlyFee.toLocaleString("en-IN")}</span>
              </div>
              <input
                type="range"
                min="1000"
                max="10000"
                step="250"
                value={avgMonthlyFee}
                onChange={(e) => setAvgMonthlyFee(Number(e.target.value))}
                className="w-full h-2 bg-slate-950 rounded-lg appearance-none cursor-pointer accent-emerald-500"
              />
              <div className="flex justify-between text-[10px] text-slate-500 font-mono mt-1">
                <span>₹1,000 / mo</span>
                <span>₹5,000 / mo</span>
                <span>₹10,000 / mo</span>
              </div>
            </div>

            <div className="p-4 bg-slate-950/60 rounded-2xl border border-slate-800/80 space-y-2 text-xs">
              <div className="flex items-center gap-2 text-slate-300">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>3 scheduled autopilot reminders sent on WhatsApp before due date</span>
              </div>
              <div className="flex items-center gap-2 text-slate-300">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>One-click digital receipt dispatched immediately upon payment</span>
              </div>
            </div>
          </div>

          {/* Right Column: Calculated Impact Stat Card */}
          <div className="lg:col-span-6 bg-slate-950 border border-slate-800 rounded-2xl p-6 sm:p-7 space-y-6">
            <div className="space-y-4">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                  Delayed Fee Recovery On Autopilot
                </span>
                <div className="text-3xl sm:text-4xl font-black text-emerald-400 font-mono mt-1 flex items-center">
                  ₹{typicalDelayedFees.toLocaleString("en-IN")}
                  <span className="text-xs text-slate-400 font-sans font-normal ml-2">/ month</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Recovered 6x faster through automated 7-day, 2-day, and due date reminders.
                </p>
              </div>

              <div className="pt-4 border-t border-slate-800 grid grid-cols-2 gap-4">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                    Staff Calling Saved
                  </span>
                  <div className="text-xl font-bold text-white font-mono mt-0.5">
                    ~{hoursSaved} Hours / mo
                  </div>
                  <span className="text-[10px] text-slate-400">Zero awkward payment calls</span>
                </div>

                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                    Recommended Plan
                  </span>
                  <div className="text-xl font-bold text-blue-400 font-mono mt-0.5">
                    {recommendedPlan} Plan
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono">₹{planPrice}/mo</span>
                </div>
              </div>
            </div>

            <a
              href="#pricing"
              onClick={() => onSelectRecommendedPlan && onSelectRecommendedPlan(recommendedPlan)}
              className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs shadow-lg shadow-blue-900/30 flex items-center justify-center gap-2 transition-all"
            >
              <span>Choose {recommendedPlan} Plan for {studentCount} Students</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
