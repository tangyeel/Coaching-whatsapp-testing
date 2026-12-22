import test from "node:test";
import assert from "node:assert/strict";

import {
  PLAN_QUOTA_BY_TIER,
  advanceBillingYear,
  computeCycleRollover,
  computeQuotaSnapshot,
  resolveEffectiveLimit,
  getEffectiveUsedForCurrentMonth,
  checkQuotaEligibility,
  creditCostForTemplate,
  isUtilityTemplateKey,
  reserveMessageQuota,
  releaseMessageQuota,
} from "../lib/quota.mjs";

test("credit weights charge 1 credit per utility template and 8 per announcement", () => {
  assert.equal(creditCostForTemplate("attendance_absent"), 1);
  assert.equal(creditCostForTemplate("fee_reminder"), 1);
  assert.equal(creditCostForTemplate("fee_paid"), 1);
  assert.equal(creditCostForTemplate("marks_update"), 1);
  assert.equal(creditCostForTemplate("announcement"), 8);
  assert.equal(creditCostForTemplate("test_message"), 8);
  assert.equal(creditCostForTemplate("broadcast"), 8);

  assert.equal(isUtilityTemplateKey("attendance_absent"), true);
  assert.equal(isUtilityTemplateKey("fee_reminder"), true);
  assert.equal(isUtilityTemplateKey("announcement"), false);
  assert.equal(isUtilityTemplateKey("test_message"), false);
  assert.equal(isUtilityTemplateKey("broadcast"), false);
  assert.equal(isUtilityTemplateKey("custom_blast"), false);
});

test("resolveEffectiveLimit strictly enforces yearly tier credits and never grants unlimited", () => {
  assert.equal(resolveEffectiveLimit({ plan_tier: "starter" }), 12000);
  assert.equal(resolveEffectiveLimit({ plan_tier: "growth" }), 36000);
  assert.equal(resolveEffectiveLimit({ plan_tier: "pro" }), 100000);
  assert.equal(resolveEffectiveLimit({ plan_tier: "enterprise" }), 100000);
  assert.equal(resolveEffectiveLimit({ plan_tier: "custom" }), 12000);
  // plan_defaults = 0 on custom tier must NOT become unlimited
  assert.equal(
    resolveEffectiveLimit({ plan_tier: "custom", plan_defaults: { msg_limit: 0 } }),
    12000
  );
  // Explicit override = 0 strictly pauses messaging (0 allowed)
  assert.equal(
    resolveEffectiveLimit({ plan_tier: "enterprise", msg_limit_override: 0 }),
    0
  );
  assert.equal(
    resolveEffectiveLimit({ plan_tier: "starter", msg_limit_override: 1200 }),
    1200
  );
});

test("getEffectiveUsedForCurrentMonth resets cleanly when the year changes", () => {
  const now = new Date("2026-11-29T10:00:00Z");
  assert.equal(
    getEffectiveUsedForCurrentMonth(
      { messages_sent_this_month: 420, messages_month_reset_at: "2026-01-01" },
      now
    ),
    420
  );
  assert.equal(
    getEffectiveUsedForCurrentMonth(
      { messages_sent_this_month: 420, messages_month_reset_at: "2025-12-01" },
      now
    ),
    0
  );
});

test("checkQuotaEligibility blocks suspended, expired trial, paused, and overage batches", () => {
  const now = new Date("2026-11-29T10:00:00Z");
  const baseInst = {
    is_active: true,
    plan_tier: "starter",
    messages_sent_this_month: 480,
    messages_month_reset_at: "2026-01-01",
  };

  // Suspended
  const suspended = checkQuotaEligibility({ ...baseInst, is_active: false }, 1, 1, now);
  assert.equal(suspended.allowed, false);
  assert.equal(suspended.code, "INSTITUTE_SUSPENDED");

  // Trial expired
  const expired = checkQuotaEligibility(
    { ...baseInst, trial_ends_at: "2026-11-20T00:00:00Z" },
    1,
    1,
    now
  );
  assert.equal(expired.allowed, false);
  assert.equal(expired.code, "TRIAL_EXPIRED");

  // Paused at 0 override
  const paused = checkQuotaEligibility({ ...baseInst, msg_limit_override: 0 }, 1, 1, now);
  assert.equal(paused.allowed, false);
  assert.equal(paused.code, "QUOTA_PAUSED");

  // Exact remaining fits (11,520 credits left, requests 11,520)
  const exactFit = checkQuotaEligibility(baseInst, 11520, 11520, now);
  assert.equal(exactFit.allowed, true);
  assert.equal(exactFit.remaining, 11520);

  // Overage blocked (11,520 left, chunk=10,000 credits but total batch=12,000 credits)
  const partialOver = checkQuotaEligibility(baseInst, 10000, 12000, now);
  assert.equal(partialOver.allowed, false);
  assert.equal(partialOver.code, "QUOTA_PARTIAL");
});

test("reserveMessageQuota CAS fallback prevents overage, weights credits, and refunds failures", async () => {
  // Simulate Postgres state where 11,940 of 12,000 Starter credits are used
  const dbState = {
    id: "inst-1",
    is_active: true,
    plan_tier: "starter",
    msg_limit_override: null,
    plan_defaults: { msg_limit: PLAN_QUOTA_BY_TIER.starter },
    messages_sent_this_month: 11940,
    messages_month_reset_at: new Date().toISOString().split("T")[0],
    trial_ends_at: null,
  };

  // Minimal Supabase admin mock supporting missing-RPC -> atomic CAS fallback
  const mockAdmin = {
    async rpc(fnName) {
      if (fnName === "reserve_message_quota" || fnName === "release_message_quota") {
        return { data: null, error: { code: "PGRST202", message: "Could not find the function" } };
      }
      return { data: null, error: null };
    },
    from() {
      const filters = {};
      let lteLimit = null;
      let updatePayload = null;
      const builder = {
        select() {
          return builder;
        },
        update(payload) {
          updatePayload = payload;
          return builder;
        },
        eq(col, val) {
          filters[col] = val;
          return builder;
        },
        lte(col, val) {
          if (col === "messages_sent_this_month") lteLimit = val;
          return builder;
        },
        async single() {
          return { data: { ...dbState }, error: null };
        },
        async maybeSingle() {
          if (!updatePayload) return { data: { ...dbState }, error: null };
          const matchesId = filters.id === dbState.id;
          const matchesActive =
            filters.is_active === undefined || filters.is_active === dbState.is_active;
          const matchesUsed =
            filters.messages_sent_this_month === undefined ||
            filters.messages_sent_this_month === dbState.messages_sent_this_month;
          const matchesCap =
            lteLimit === null || dbState.messages_sent_this_month <= lteLimit;

          if (matchesId && matchesActive && matchesUsed && matchesCap) {
            dbState.messages_sent_this_month = updatePayload.messages_sent_this_month;
            return { data: { messages_sent_this_month: dbState.messages_sent_this_month }, error: null };
          }
          return { data: null, error: null };
        },
      };
      return builder;
    },
  };

  // First caller reserves 10 utility credits -> succeeds (11,940 -> 11,950)
  const r1 = await reserveMessageQuota(mockAdmin, "inst-1", 10);
  assert.equal(r1.allowed, true);
  assert.equal(r1.usedAfter, 11950);

  // Second caller reserves 2 announcements at 8 credits each = 16 credits.
  // Only 50 credits are left, so it succeeds (11,950 -> 11,966).
  const r2 = await reserveMessageQuota(mockAdmin, "inst-1", 2, {
    creditCost: 8,
    totalRequired: 2,
  });
  assert.equal(r2.allowed, true);
  assert.equal(r2.usedAfter, 11966);

  // Third caller needs 1,000 utility credits but only 34 are left -> blocked
  const r3 = await reserveMessageQuota(mockAdmin, "inst-1", 1000);
  assert.equal(r3.allowed, false);
  assert.equal(r3.code, "QUOTA_PARTIAL");
  assert.equal(dbState.messages_sent_this_month, 11966);

  // If 8 credits failed before provider acceptance, refund 8 (11,966 -> 11,958)
  const afterRelease = await releaseMessageQuota(mockAdmin, "inst-1", 8);
  assert.equal(afterRelease, 11958);
  assert.equal(dbState.messages_sent_this_month, 11958);
});

test("advanceBillingYear preserves anchor day across leap years", () => {
  assert.equal(advanceBillingYear("2026-01-31", 31), "2027-01-31");
  assert.equal(advanceBillingYear("2028-02-29", 29), "2029-02-28");
  assert.equal(advanceBillingYear("2026-02-28", 31), "2027-02-28");
  assert.equal(advanceBillingYear("2026-11-15", 15), "2027-11-15");
  assert.equal(advanceBillingYear("2026-12-15", 15), "2027-12-15");
});

test("custom yearly cycle auto-renews continuously until manually stopped", () => {
  const activeAutoInst = {
    is_active: true,
    plan_tier: "starter",
    msg_limit_override: 1200, // Plan-independent override on starter
    billing_status: "active",
    auto_renew: true,
    billing_anchor_day: 15,
    current_period_start: "2026-10-15",
    current_period_end: "2026-11-15",
    messages_sent_this_month: 950,
  };

  // On Nov 29, the 15-Nov cycle has rolled into 15-Nov-2026 -> 15-Nov-2027 and usage resets to 0
  const rollover = computeCycleRollover(activeAutoInst, new Date("2026-11-29T10:00:00Z"));
  assert.equal(rollover.rolledOver, true);
  assert.equal(rollover.ended, false);
  assert.equal(rollover.periodStart, "2026-11-15");
  assert.equal(rollover.periodEnd, "2027-11-15");
  assert.equal(rollover.used, 0);

  const ok = checkQuotaEligibility(activeAutoInst, 100, 100, new Date("2026-11-29T10:00:00Z"));
  assert.equal(ok.allowed, true);
  assert.equal(ok.limit, 1200);
  assert.equal(ok.remaining, 1200);

  // Manually stopped subscription blocks immediately
  const stopped = checkQuotaEligibility(
    { ...activeAutoInst, billing_status: "stopped", auto_renew: false },
    1,
    1,
    new Date("2026-11-29T10:00:00Z")
  );
  assert.equal(stopped.allowed, false);
  assert.equal(stopped.code, "SUBSCRIPTION_STOPPED");

  // Ended cycle with auto_renew=false stops when current_period_end passes
  const manualEnded = checkQuotaEligibility(
    { ...activeAutoInst, auto_renew: false },
    1,
    1,
    new Date("2026-11-29T10:00:00Z")
  );
  assert.equal(manualEnded.allowed, false);
  assert.equal(manualEnded.code, "SUBSCRIPTION_ENDED");
});

test("computeQuotaSnapshot recalculates leftover credits & alert flags after manual limit increase", () => {
  const exhausted = {
    is_active: true,
    plan_tier: "starter",
    msg_limit_override: null,
    messages_sent_this_month: 12000,
    messages_month_reset_at: "2026-01-01",
  };
  const snapBefore = computeQuotaSnapshot(exhausted, new Date("2026-11-29T10:00:00Z"));
  assert.equal(snapBefore.limit, 12000);
  assert.equal(snapBefore.used, 12000);
  assert.equal(snapBefore.remaining, 0);
  assert.equal(snapBefore.usagePct, 100);
  assert.equal(snapBefore.isExhausted, true);

  // Super Admin manually raises limit to 60,000 credits regardless of Starter tier
  const raised = { ...exhausted, msg_limit_override: 60000 };
  const snapAfter = computeQuotaSnapshot(raised, new Date("2026-11-29T10:00:00Z"));
  assert.equal(snapAfter.limit, 60000);
  assert.equal(snapAfter.used, 12000);
  assert.equal(snapAfter.remaining, 48000);
  assert.equal(snapAfter.usagePct, 20);
  assert.equal(snapAfter.isExhausted, false);
  assert.equal(snapAfter.isLowQuota, false);
});
