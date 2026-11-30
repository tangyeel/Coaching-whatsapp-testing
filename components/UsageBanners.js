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
    <>
      {trialState?.isTrial && (
        <div
          className={`p-3.5 rounded-lg border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
            trialState.expired
              ? "bg-terracotta-soft/50 border-terracotta/25 text-terracotta-ink"
              : trialState.daysLeft <= 2
              ? "bg-ochre-soft/60 border-ochre/25 text-ochre-ink"
              : "bg-stamp-soft border-stamp/25 text-stamp-ink"
          }`}
        >
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 shrink-0" />
            <span>
              {trialState.expired
                ? `Your trial ended on ${formatDate(trialState.endsOn)}. Adding students and WhatsApp alerts are paused until you upgrade.`
                : `${trialState.daysLeft} day${trialState.daysLeft === 1 ? "" : "s"} left in your trial (ends ${formatDate(trialState.endsOn)}).`}
            </span>
          </div>
          <button
            type="button"
            onClick={onUpgrade}
            className="px-3 min-h-[36px] rounded-md bg-ink text-white font-semibold text-xs shrink-0"
          >
            {trialState.expired ? "Upgrade to continue" : "View plans"}
          </button>
        </div>
      )}

      {showQuota && (
        <div
          className={`p-3.5 rounded-lg border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
            isQuotaReached
              ? "bg-terracotta-soft/50 border-terracotta/25 text-terracotta-ink"
              : "bg-ochre-soft/60 border-ochre/25 text-ochre-ink"
          }`}
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              {isQuotaReached
                ? "Monthly WhatsApp allowance reached (0 messages remaining). Outbound notifications are paused."
                : `Low WhatsApp allowance: ${usagePercentage}% used (${Math.max(
                    0,
                    effectiveLimit - messagesUsedThisMonth
                  ).toLocaleString("en-IN")} messages remaining).`}
            </span>
          </div>
          <button
            type="button"
            onClick={onUpgrade}
            className="px-3 min-h-[36px] rounded-md bg-ink text-white font-semibold text-xs shrink-0"
          >
            Request More Messages
          </button>
        </div>
      )}
    </>
  );
}
