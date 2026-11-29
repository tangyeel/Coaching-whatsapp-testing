// Strict monthly WhatsApp quota resolution, eligibility checks, and atomic
// reserve-before-send / release-on-failure helpers to prevent plan overage and
// protect the operator's Gupshup balance from race conditions or bypasses.

export const PLAN_QUOTA_BY_TIER = {
  starter: 500,
  growth: 2000,
  pro: 5000,
  enterprise: 15000,
  custom: 500,
};

/**
 * Resolves the strict monthly WhatsApp message limit for an institute.
 * Never returns "unlimited" — `msg_limit_override = 0` strictly means paused (0).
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
 * Returns the effective usage count for the current UTC calendar month.
 * If `messages_month_reset_at` belongs to a previous month, usage is 0.
 */
export function getEffectiveUsedForCurrentMonth(institute, now = new Date()) {
  if (!institute) return 0;
  const currentMonth = now.toISOString().slice(0, 7);
  const resetMonth = institute.messages_month_reset_at
    ? String(institute.messages_month_reset_at).slice(0, 7)
    : currentMonth;

  if (resetMonth < currentMonth) {
    return 0;
  }

  return Math.max(0, Number(institute.messages_sent_this_month) || 0);
}

/**
 * Pure check verifying active status, trial expiry, and strict plan remaining balance.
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

  if (institute.is_active === false) {
    return {
      allowed: false,
      status: 403,
      code: "INSTITUTE_SUSPENDED",
      error: "This institute workspace is suspended. Contact platform administrator.",
      used: getEffectiveUsedForCurrentMonth(institute, now),
      limit: resolveEffectiveLimit(institute),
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
          "Your 14-day free trial has expired. Upgrade to a paid plan to resume WhatsApp dispatches.",
        used: getEffectiveUsedForCurrentMonth(institute, now),
        limit: resolveEffectiveLimit(institute),
        remaining: 0,
      };
    }
  }

  const limit = resolveEffectiveLimit(institute);
  const used = getEffectiveUsedForCurrentMonth(institute, now);
  const remaining = Math.max(0, limit - used);
  const count = Math.max(0, Math.floor(Number(requestedCount) || 0));
  const needed = Math.max(count, Math.floor(Number(totalRequired) || 0));

  if (limit <= 0) {
    return {
      allowed: false,
      status: 403,
      code: "QUOTA_PAUSED",
      error:
        "Outbound WhatsApp messaging is paused for this institute (monthly limit is 0). Contact platform administrator.",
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
      error: `Monthly WhatsApp message limit reached (${used}/${limit}). Upgrade your plan to continue.`,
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
      error: `You have ${remaining} message${remaining === 1 ? "" : "s"} remaining this month (${used}/${limit} used), but attempted to dispatch ${needed}. Reduce batch size or upgrade your plan.`,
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
 * Atomically reserves `count` outbound message slots BEFORE dispatching to WhatsApp.
 * Uses the Postgres `reserve_message_quota` RPC (`FOR UPDATE` row lock) when deployed,
 * and falls back to an optimistic CAS conditional UPDATE so concurrent senders can
 * never exceed the institute's strict monthly plan limit.
 */
export async function reserveMessageQuota(
  admin,
  instituteId,
  count,
  { totalRequired = count } = {}
) {
  const reserveCount = Math.max(1, Math.floor(Number(count) || 0));
  const fullBatchRequired = Math.max(
    reserveCount,
    Math.floor(Number(totalRequired) || reserveCount)
  );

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
        error: row.error || "Monthly WhatsApp message quota exceeded.",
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

  // 2. Atomic CAS fallback (works even before SQL migration is applied)
  const MAX_RETRIES = 4;
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    const now = new Date();
    const todayStr = now.toISOString().split("T")[0];
    const currentMonth = todayStr.slice(0, 7);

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

    // If counter hasn't rolled over into the current UTC month yet, reset atomically first
    const resetMonth = inst.messages_month_reset_at
      ? String(inst.messages_month_reset_at).slice(0, 7)
      : currentMonth;

    let currentStoredUsed = Math.max(0, Number(inst.messages_sent_this_month) || 0);
    if (resetMonth < currentMonth) {
      const { data: resetRow } = await admin
        .from("institutes")
        .update({
          messages_sent_this_month: 0,
          messages_month_reset_at: todayStr,
        })
        .eq("id", instituteId)
        .eq("messages_month_reset_at", inst.messages_month_reset_at)
        .select("messages_sent_this_month")
        .maybeSingle();

      if (resetRow) {
        inst.messages_sent_this_month = 0;
        inst.messages_month_reset_at = todayStr;
        currentStoredUsed = 0;
      } else {
        continue; // Another concurrent worker reset it — re-read
      }
    }

    const check = checkQuotaEligibility(inst, reserveCount, fullBatchRequired, now);
    if (!check.allowed) {
      return check;
    }

    // Conditional compare-and-swap update prevents race-condition overages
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
    // CAS lost to concurrent request — retry loop
  }

  return {
    allowed: false,
    status: 409,
    code: "QUOTA_CONFLICT",
    error: "Concurrent dispatch conflict while reserving quota. Please retry.",
  };
}

/**
 * Releases unused reserved slots back to the institute when dispatches fail
 * before provider acceptance (invalid phone or Meta/Gupshup error response).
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

  // Fallback CAS decrement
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
