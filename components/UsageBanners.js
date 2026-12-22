"use client";

import { AlertTriangle, Calendar } from "lucide-react";
import { formatDate } from "@/lib/utils";

/**
 * One trial/quota notice used on every workspace tab, so a blocked write is
 * never a context-free toast on a tab that never mentioned limits.
 */
export default function UsageBanners({
  trialState,
  isQuotaReached,
  usagePercentage,
  effectiveLimit,
  messagesUsedThisMonth,
  onUpgrade,
}) {
  const showQuota = isQuotaReached || usagePercentage >= 80;

  if (!trialState?.isTrial && !showQuota) return null;

  return (
    <div className="border-y border-light/10 divide-y divide-light/10">
      {trialState?.isTrial && (
        <div
          className={`flex flex-col gap-2 py-3 text-sm sm:flex-row sm:items-center sm:justify-between ${
            trialState.expired || trialState.daysLeft <= 2 ? "text-danger" : "text-light"
          }`}
        >
          <span className="flex items-center gap-2">
            <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {trialState.expired
                ? `Your trial ended on ${formatDate(trialState.endsOn)}. Adding students and WhatsApp alerts are paused until you upgrade.`
                : `${trialState.daysLeft} day${trialState.daysLeft === 1 ? "" : "s"} left in your trial (ends ${formatDate(trialState.endsOn)}).`}
            </span>
          </span>
          <button type="button" onClick={onUpgrade} className="btn-secondary shrink-0">
            {trialState.expired ? "Upgrade to continue" : "View plans"}
          </button>
        </div>
      )}

      {showQuota && (
        <div
          className={`flex flex-col gap-2 py-3 text-sm sm:flex-row sm:items-center sm:justify-between ${
            isQuotaReached ? "text-danger" : "text-light"
          }`}
        >
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {isQuotaReached
                ? "Yearly WhatsApp credit allowance reached (0 credits left). Outbound notifications are paused."
                : `Low WhatsApp credit allowance: ${usagePercentage}% used (${Math.max(
                    0,
                    effectiveLimit - messagesUsedThisMonth
                  ).toLocaleString("en-IN")} credits left).`}
            </span>
          </span>
          <button type="button" onClick={onUpgrade} className="btn-secondary shrink-0">
            Request credits
          </button>
        </div>
      )}
    </div>
  );
}
