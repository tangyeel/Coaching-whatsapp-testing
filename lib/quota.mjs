// Strict yearly WhatsApp credit quota resolution, custom-date yearly billing
// cycle rollover, and atomic reserve-before-send / release-on-failure helpers.
// 1 credit = 1 utility template message. An announcement costs 8 credits.
// The legacy database column `messages_sent_this_month` stores credits used.

export const PLAN_QUOTA_BY_TIER = {
  starter: 12000,
  growth: 36000,
  pro: 100000,
  enterprise: 100000,
  custom: 12000,
};

export const CREDIT_COST = Object.freeze({
  utility: 1,
  announcement: 8,
});

// Premade utility templates are the only templates an institute can send now.
export const UTILITY_TEMPLATE_KEYS = Object.freeze([
  "attendance_absent",
  "attendance_present",
  "attendance_summary",
  "marks_update",
  "fee_reminder",
  "fee_paid",
]);

const UTILITY_TEMPLATE_SET = new Set(UTILITY_TEMPLATE_KEYS);
const ANNOUNCEMENT_TEMPLATE_SET = new Set([
  "announcement",
  "general_announcement",
  "broadcast",
  "test_message",
]);

export function isUtilityTemplateKey(templateKey) {
  return UTILITY_TEMPLATE_SET.has(String(templateKey || "").trim());
}

/**
 * Credits charged per delivered template message. Announcements cost 8 credits.
 * Announcements are paused right now, but the weight stays ready for later.
 */
export function creditCostForTemplate(templateKey) {
  const key = String(templateKey || "").trim();
  return ANNOUNCEMENT_TEMPLATE_SET.has(key)
    ? CREDIT_COST.announcement
    : CREDIT_COST.utility;
}

/**
 * Advances a YYYY-MM-DD date string by 1 calendar year while preserving the
 * anchor day (clamped to month length, e.g. Feb 29 -> Feb 28).
 */
export function advanceBillingYear(dateStr, anchorDay = null) {
  if (!dateStr) return null;
  const [yStr, mStr, dStr] = String(dateStr).slice(0, 10).split("-");
  const year = Number(yStr);
  const month = Number(mStr); // 1-12
  const day = Number(dStr);
  if (!year || !month || !day) return null;

  const anchor = Math.max(1, Math.min(31, Number(anchorDay) || day));
  const targetYear = year + 1;
  const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, month, 0)).getUTCDate();
  const clampedDay = Math.min(anchor, lastDayOfTargetMonth);

  return `${targetYear}-${String(month).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
}

/**
 * Resolves the strict yearly WhatsApp credit limit for an institute.
 * Plan-independent `msg_limit_override` always wins; `0` strictly pauses sending.
 */
export function resolveEffectiveLimit(institute) {
  if (!institute) return PLAN_QUOTA_BY_TIER.starter;

  if (
    institute.msg_limit_override !== null &&
    institute.msg_limit_override !== undefined &&
    institute.msg_limit_override !== ""
  ) {
    const parsed = Number(institute.msg_limit_override);
    if (Number.isFinite(parsed)) {
      return Math.max(0, Math.floor(parsed));
    }
  }

  const planDefault = Number(institute.plan_defaults?.msg_limit);
  if (Number.isFinite(planDefault) && planDefault > 0) {
    return Math.floor(planDefault);
  }

  return PLAN_QUOTA_BY_TIER[institute.plan_tier] ?? PLAN_QUOTA_BY_TIER.starter;
}

/**
 * Evaluates whether an institute's yearly cycle has rolled over as of `now`
 * (either custom period end with auto_renew, or fallback UTC calendar year).
 */
export function computeCycleRollover(institute, now = new Date()) {
  if (!institute) {
    return {
      rolledOver: false,
      ended: false,
      used: 0,
      periodStart: null,
      periodEnd: null,
      anchorDay: null,
    };
  }

  const todayStr = now.toISOString().split("T")[0];
  const storedUsed = Math.max(0, Number(institute.messages_sent_this_month) || 0);
  const billingStatus = institute.billing_status || "active";
  const autoRenew = institute.auto_renew !== false;

  if (institute.current_period_end) {
    let periodStart = institute.current_period_start
      ? String(institute.current_period_start).slice(0, 10)
      : null;
    let periodEnd = String(institute.current_period_end).slice(0, 10);
    const anchorDay =
      Number(institute.billing_anchor_day) ||
      Number((periodStart || periodEnd).split("-")[2]) ||
      1;

    if (periodEnd <= todayStr) {
      if (!autoRenew || billingStatus === "stopped" || billingStatus === "paused") {
        return {
          rolledOver: false,
          ended: true,
          used: storedUsed,
          periodStart,
          periodEnd,
          anchorDay,
        };
      }

      // Advance year-wise until current_period_end > todayStr
      let guard = 0;
      while (periodEnd <= todayStr && guard < 12) {
        periodStart = periodEnd;
        periodEnd = advanceBillingYear(periodEnd, anchorDay);
        guard++;
      }

      return {
        rolledOver: true,
        ended: false,
        used: 0,
        periodStart,
        periodEnd,
        anchorDay,
      };
    }

    return {
      rolledOver: false,
      ended: false,
      used: storedUsed,
      periodStart,
      periodEnd,
      anchorDay,
    };
  }

  // Fallback: calendar UTC year rollover when no custom cycle is set
  const currentYear = todayStr.slice(0, 4);
  const resetYear = institute.messages_month_reset_at
    ? String(institute.messages_month_reset_at).slice(0, 4)
    : currentYear;

  if (resetYear < currentYear) {
    return {
      rolledOver: true,
      ended: false,
      used: 0,
      periodStart: null,
      periodEnd: null,
      anchorDay: null,
    };
  }

  return {
    rolledOver: false,
    ended: false,
    used: storedUsed,
    periodStart: null,
    periodEnd: null,
    anchorDay: null,
  };
}

/**
 * Returns effective credit usage for the active yearly billing cycle.
 */
export function getEffectiveUsedForCurrentMonth(institute, now = new Date()) {
  return computeCycleRollover(institute, now).used;
}

/**
 * Returns live recalculated limit, used, leftover remaining, and usage percentage.
 */
export function computeQuotaSnapshot(institute, now = new Date()) {
  const limit = resolveEffectiveLimit(institute);
  const used = getEffectiveUsedForCurrentMonth(institute, now);
  const remaining = Math.max(0, limit - used);
  const usagePct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 100;
  return {
    limit,
    used,
    remaining,
    usagePct,
    isPaused: limit <= 0,
    isExhausted: limit <= 0 || used >= limit,
    isLowQuota: limit > 0 && usagePct >= 80 && used < limit,
  };
}

/**
 * Pure check verifying active status, subscription state, trial expiry, and strict plan remaining balance.
 */
export function checkQuotaEligibility(
  institute,
  requestedCount,
  totalRequired = requestedCount,
  now = new Date()
) {
  if (!institute) {
    return {
      allowed: false,
      status: 404,
      code: "INSTITUTE_NOT_FOUND",
      error: "Institute record not found",
      used: 0,
      limit: 0,
      remaining: 0,
    };
  }

  const rollover = computeCycleRollover(institute, now);
  const limit = resolveEffectiveLimit(institute);
  const used = rollover.used;

  if (institute.is_active === false) {
    return {
      allowed: false,
      status: 403,
      code: "INSTITUTE_SUSPENDED",
      error: "This institute workspace is suspended. Contact platform administrator.",
      used,
      limit,
      remaining: 0,
    };
  }

  if (institute.billing_status === "stopped" || institute.billing_status === "paused") {
    return {
      allowed: false,
      status: 403,
      code: "SUBSCRIPTION_STOPPED",
      error:
        "This institute subscription has been stopped or paused. Contact platform administrator.",
      used,
      limit,
      remaining: 0,
    };
  }

  if (rollover.ended) {
    return {
      allowed: false,
      status: 403,
      code: "SUBSCRIPTION_ENDED",
      error: `Yearly billing cycle ended on ${rollover.periodEnd} (auto-renew is off). Contact platform administrator to renew.`,
      used,
      limit,
      remaining: 0,
    };
  }

  if (institute.trial_ends_at) {
    const trialEndMs = new Date(institute.trial_ends_at).getTime();
    if (Number.isFinite(trialEndMs) && trialEndMs < now.getTime()) {
      return {
        allowed: false,
        status: 403,
        code: "TRIAL_EXPIRED",
        error:
          "Your free trial has expired. Upgrade to a paid plan to resume WhatsApp dispatches.",
        used,
        limit,
        remaining: 0,
      };
    }
  }

  const remaining = Math.max(0, limit - used);
  const count = Math.max(0, Math.floor(Number(requestedCount) || 0));
  const needed = Math.max(count, Math.floor(Number(totalRequired) || 0));

  if (limit <= 0) {
    return {
      allowed: false,
      status: 403,
      code: "QUOTA_PAUSED",
      error:
        "Outbound WhatsApp messaging is paused for this institute (yearly credit limit is 0). Contact platform administrator.",
      used,
      limit,
      remaining: 0,
    };
  }

  if (remaining <= 0) {
    return {
      allowed: false,
      status: 403,
      code: "QUOTA_EXCEEDED",
      error: `Yearly WhatsApp credit limit reached (${used}/${limit} credits). Upgrade your plan to continue.`,
      used,
      limit,
      remaining: 0,
    };
  }

  if (needed > remaining) {
    return {
      allowed: false,
      status: 403,
      code: "QUOTA_PARTIAL",
      error: `You have ${remaining} credit${remaining === 1 ? "" : "s"} remaining this year (${used}/${limit} used), but attempted to dispatch ${needed}. Reduce batch size or upgrade your plan.`,
      used,
      limit,
      remaining,
      attempted: needed,
    };
  }

  return {
    allowed: true,
    status: 200,
    used,
    limit,
    remaining,
    rollover,
  };
}

function isRpcMissingError(error) {
  if (!error) return false;
  const msg = String(error.message || "").toLowerCase();
  return (
    error.code === "PGRST202" ||
    error.code === "42883" ||
    msg.includes("could not find the function") ||
    msg.includes("does not exist")
  );
}

/**
 * Atomically reserves credits for outbound messages BEFORE dispatching to
 * WhatsApp. Pass `creditCost` per message (1 utility, 8 announcement).
 */
export async function reserveMessageQuota(
  admin,
  instituteId,
  count,
  { totalRequired = count, creditCost = CREDIT_COST.utility } = {}
) {
  const unitCost = Math.max(1, Math.floor(Number(creditCost) || CREDIT_COST.utility));
  const messageCount = Math.max(1, Math.floor(Number(count) || 0));
  const batchMessages = Math.max(messageCount, Math.floor(Number(totalRequired) || messageCount));
  const reserveCount = messageCount * unitCost;
  const fullBatchRequired = batchMessages * unitCost;

  // 1. Primary path: atomic Postgres row-locked RPC
  const { data: rpcData, error: rpcErr } = await admin.rpc("reserve_message_quota", {
    p_institute_id: instituteId,
    p_count: reserveCount,
    p_total_required: fullBatchRequired,
  });

  if (!rpcErr && rpcData) {
    const row = Array.isArray(rpcData) ? rpcData[0] : rpcData;
    if (row) {
      if (row.allowed) {
        return {
          allowed: true,
          status: 200,
          usedBefore: Number(row.used_before) || 0,
          usedAfter: Number(row.used_after) || reserveCount,
          limit: Number(row.effective_limit) || 0,
          remaining: Math.max(0, Number(row.remaining) || 0),
        };
      }
      return {
        allowed: false,
        status: row.code === "INSTITUTE_NOT_FOUND" ? 404 : 403,
        code: row.code || "QUOTA_EXCEEDED",
        error:
          row.code === "TRIAL_EXPIRED"
            ? "Your free trial has expired. Upgrade to a paid plan to resume WhatsApp dispatches."
            : row.error || "Yearly WhatsApp credit quota exceeded.",
        used: Number(row.used_before) || 0,
        limit: Number(row.effective_limit) || 0,
        remaining: Math.max(0, Number(row.remaining) || 0),
      };
    }
  }

  if (rpcErr && !isRpcMissingError(rpcErr)) {
    return {
      allowed: false,
      status: 500,
      code: "QUOTA_ERROR",
      error: rpcErr.message || "Failed to verify message quota",
    };
  }

  // 2. Atomic CAS fallback (supports both custom-date cycles & calendar-year rollover)
  const MAX_RETRIES = 4;
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    const now = new Date();
    const todayStr = now.toISOString().split("T")[0];

    const { data: inst, error: instErr } = await admin
      .from("institutes")
      .select("*, plan_defaults(*)")
      .eq("id", instituteId)
      .single();

    if (instErr || !inst) {
      return {
        allowed: false,
        status: 404,
        code: "INSTITUTE_NOT_FOUND",
        error: "Institute record not found",
      };
    }

    const check = checkQuotaEligibility(inst, reserveCount, fullBatchRequired, now);
    if (!check.allowed) {
      return check;
    }

    let currentStoredUsed = Math.max(0, Number(inst.messages_sent_this_month) || 0);

    // If cycle rolled over (custom period ended with auto_renew, or calendar year changed), reset atomically
    if (check.rollover?.rolledOver) {
      const resetUpdates = {
        messages_sent_this_month: 0,
        messages_month_reset_at: todayStr,
        low_quota_alert_sent_at: null,
        exhausted_quota_alert_sent_at: null,
      };
      if (check.rollover.periodEnd) {
        resetUpdates.current_period_start = check.rollover.periodStart;
        resetUpdates.current_period_end = check.rollover.periodEnd;
        resetUpdates.billing_anchor_day = check.rollover.anchorDay;
      }

      let resetQuery = admin
        .from("institutes")
        .update(resetUpdates)
        .eq("id", instituteId);

      if (inst.current_period_end) {
        resetQuery = resetQuery.eq("current_period_end", inst.current_period_end);
      } else {
        resetQuery = resetQuery.eq("messages_month_reset_at", inst.messages_month_reset_at);
      }

      const { data: resetRow } = await resetQuery.select("messages_sent_this_month").maybeSingle();
      if (resetRow) {
        currentStoredUsed = 0;
      } else {
        continue; // Concurrent worker already rolled over - retry loop
      }
    }

    const { data: updated, error: updErr } = await admin
      .from("institutes")
      .update({
        messages_sent_this_month: currentStoredUsed + reserveCount,
      })
      .eq("id", instituteId)
      .eq("is_active", true)
      .eq("messages_sent_this_month", currentStoredUsed)
      .lte("messages_sent_this_month", check.limit - reserveCount)
      .select("messages_sent_this_month")
      .maybeSingle();

    if (updErr) {
      return {
        allowed: false,
        status: 500,
        code: "QUOTA_ERROR",
        error: updErr.message,
      };
    }

    if (updated) {
      return {
        allowed: true,
        status: 200,
        institute: inst,
        usedBefore: currentStoredUsed,
        usedAfter: updated.messages_sent_this_month,
        limit: check.limit,
        remaining: Math.max(0, check.limit - updated.messages_sent_this_month),
      };
    }
  }

  return {
    allowed: false,
    status: 409,
    code: "QUOTA_CONFLICT",
    error: "Concurrent dispatch conflict while reserving quota. Please retry.",
  };
}

/**
 * Releases unused reserved credits back to the institute when dispatches fail
 * before provider acceptance. Pass the credited amount (failed * unit cost).
 */
export async function releaseMessageQuota(admin, instituteId, count) {
  const releaseCount = Math.floor(Number(count) || 0);
  if (!instituteId || releaseCount <= 0) return null;

  const { data: rpcData, error: rpcErr } = await admin.rpc("release_message_quota", {
    p_institute_id: instituteId,
    p_count: releaseCount,
  });

  if (!rpcErr && rpcData !== null && rpcData !== undefined) {
    return rpcData;
  }

  if (rpcErr && !isRpcMissingError(rpcErr)) {
    console.warn("[Quota Release] RPC error:", rpcErr.message);
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: inst } = await admin
      .from("institutes")
      .select("messages_sent_this_month")
      .eq("id", instituteId)
      .single();

    if (!inst) return null;
    const current = Math.max(0, Number(inst.messages_sent_this_month) || 0);
    const nextUsed = Math.max(0, current - releaseCount);

    const { data: updated } = await admin
      .from("institutes")
      .update({ messages_sent_this_month: nextUsed })
      .eq("id", instituteId)
      .eq("messages_sent_this_month", current)
      .select("messages_sent_this_month")
      .maybeSingle();

    if (updated) return updated.messages_sent_this_month;
  }

  return null;
}
