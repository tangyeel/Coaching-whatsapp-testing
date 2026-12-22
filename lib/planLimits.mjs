// Plan roster capacity. Credit allowances live in quota.mjs; this module covers
// seats (students) and batches so the roster cannot outgrow a paid plan.
// `null` means unlimited.

const PLAN_CAPACITY = {
  starter: { students: 100, batches: 5 },
  growth: { students: 350, batches: 20 },
  pro: { students: 1000, batches: null },
  enterprise: { students: 1000, batches: null },
  custom: { students: 100, batches: 5 },
};

function getPlanCapacity(tier) {
  return PLAN_CAPACITY[tier] ?? PLAN_CAPACITY.starter;
}

function checkCapacity({ tier, kind, currentCount, adding }) {
  const capacity = getPlanCapacity(tier);
  const limit = capacity[kind];
  const current = Math.max(0, Math.floor(Number(currentCount) || 0));
  const extra = Math.max(0, Math.floor(Number(adding) || 0));
  const noun = kind === "students" ? "students" : "batches";

  if (limit === null) {
    return { allowed: true, limit: null, current, remaining: null, adding: extra };
  }

  const remaining = Math.max(0, limit - current);
  if (extra <= remaining) {
    return { allowed: true, limit, current, remaining, adding: extra };
  }

  return {
    allowed: false,
    code: "PLAN_LIMIT",
    limit,
    current,
    remaining,
    adding: extra,
    error:
      current >= limit
        ? `Your plan includes ${limit} ${noun} and the roster is full. Upgrade to add more.`
        : `Your plan includes ${limit} ${noun}, and only ${remaining} seat${
            remaining === 1 ? "" : "s"
          } remain. Reduce this import by ${extra - remaining} or upgrade.`,
  };
}

export function checkStudentCapacity({ planTier, currentCount, adding = 1 }) {
  return checkCapacity({ tier: planTier, kind: "students", currentCount, adding });
}

export function checkBatchCapacity({ planTier, currentCount, adding = 1 }) {
  return checkCapacity({ tier: planTier, kind: "batches", currentCount, adding });
}
