import test from "node:test";
import assert from "node:assert/strict";

import {
  PLAN_QUOTA_BY_TIER,
  advanceBillingMonth,
  computeCycleRollover,
  computeQuotaSnapshot,
  resolveEffectiveLimit,
  getEffectiveUsedForCurrentMonth,
  checkQuotaEligibility,
  reserveMessageQuota,
  releaseMessageQuota,
} from "../lib/quota.mjs";

test("resolveEffectiveLimit strictly enforces tier defaults and never grants unlimited", () => {
  assert.equal(resolveEffectiveLimit({ plan_tier: "starter" }), 500);
  assert.equal(resolveEffectiveLimit({ plan_tier: "growth" }), 2000);
  assert.equal(resolveEffectiveLimit({ plan_tier: "pro" }), 5000);
  assert.equal(resolveEffectiveLimit({ plan_tier: "enterprise" }), 15000);
  assert.equal(resolveEffectiveLimit({ plan_tier: "custom" }), 500);
  // plan_defaults = 0 on custom tier must NOT become unlimited
  assert.equal(
    resolveEffectiveLimit({ plan_tier: "custom", plan_defaults: { msg_limit: 0 } }),
    500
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

test("getEffectiveUsedForCurrentMonth resets cleanly when month changes", () => {
  const now = new Date("2026-11-29T10:00:00Z");
  assert.equal(
    getEffectiveUsedForCurrentMonth(
      { messages_sent_this_month: 420, messages_month_reset_at: "2026-11-01" },
      now
    ),
    420
  );
  assert.equal(
    getEffectiveUsedForCurrentMonth(
      { messages_sent_this_month: 420, messages_month_reset_at: "2026-10-15" },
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
    messages_month_reset_at: "2026-11-01",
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

  // Exact remaining fits (20 remaining, requests 20)
  const exactFit = checkQuotaEligibility(baseInst, 20, 20, now);
  assert.equal(exactFit.allowed, true);
  assert.equal(exactFit.remaining, 20);

  // Overage blocked (20 remaining, chunk=10 but total batch=25)
  const partialOver = checkQuotaEligibility(baseInst, 10, 25, now);
  assert.equal(partialOver.allowed, false);
  assert.equal(partialOver.code, "QUOTA_PARTIAL");
});

test("reserveMessageQuota CAS fallback prevents concurrent overage and releaseMessageQuota refunds failures", async () => {
  // Simulate Postgres state where 485 of 500 Starter quota is already used
  const dbState = {
    id: "inst-1",
    is_active: true,
    plan_tier: "starter",
    msg_limit_override: null,
    plan_defaults: { msg_limit: PLAN_QUOTA_BY_TIER.starter },
    messages_sent_this_month: 485,
    messages_month_reset_at: new Date().toISOString().split("T")[0],
    trial_ends_at: null,
  };

  // Minimal Supabase admin mock supporting missing-RPC -> atomic CAS fallback
  const mockAdmin = {
    async rpc(fnName, args) {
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

  // First caller requests 10 -> succeeds (485 -> 495)
  const r1 = await reserveMessageQuota(mockAdmin, "inst-1", 10);
  assert.equal(r1.allowed, true);
  assert.equal(r1.usedAfter, 495);

  // Second caller requests 10 -> only 5 left -> blocked with zero overage
  const r2 = await reserveMessageQuota(mockAdmin, "inst-1", 10);
  assert.equal(r2.allowed, false);
  assert.equal(r2.code, "QUOTA_PARTIAL");
  assert.equal(dbState.messages_sent_this_month, 495);

  // If 2 messages in batch 1 failed prior to provider acceptance, refund 2 (495 -> 493)
  const afterRelease = await releaseMessageQuota(mockAdmin, "inst-1", 2);
  assert.equal(afterRelease, 493);
  assert.equal(dbState.messages_sent_this_month, 493);
});

test("advanceBillingMonth preserves anchor day across short months", () => {
  assert.equal(advanceBillingMonth("2026-01-31", 31), "2026-02-28");
  assert.equal(advanceBillingMonth("2026-02-28", 31), "2026-03-31");
  assert.equal(advanceBillingMonth("2026-11-15", 15), "2026-12-15");
  assert.equal(advanceBillingMonth("2026-12-15", 15), "2027-01-15");
});

test("custom monthly cycle auto-renews continuously until manually stopped", () => {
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

  // On Nov 29, 15-Nov cycle has rolled into 15-Nov -> 15-Dec and usage resets to 0
  const rollover = computeCycleRollover(activeAutoInst, new Date("2026-11-29T10:00:00Z"));
  assert.equal(rollover.rolledOver, true);
  assert.equal(rollover.ended, false);
  assert.equal(rollover.periodStart, "2026-11-15");
  assert.equal(rollover.periodEnd, "2026-12-15");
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

test("computeQuotaSnapshot recalculates leftover allowance & alert flags after manual limit increase", () => {
  const exhausted = {
    is_active: true,
    plan_tier: "starter",
    msg_limit_override: null,
    messages_sent_this_month: 500,
    messages_month_reset_at: "2026-11-01",
  };
  const snapBefore = computeQuotaSnapshot(exhausted, new Date("2026-11-29T10:00:00Z"));
  assert.equal(snapBefore.limit, 500);
  assert.equal(snapBefore.used, 500);
  assert.equal(snapBefore.remaining, 0);
  assert.equal(snapBefore.usagePct, 100);
  assert.equal(snapBefore.isExhausted, true);

  // Super Admin manually raises limit to 1,500 regardless of Starter tier
  const raised = { ...exhausted, msg_limit_override: 1500 };
  const snapAfter = computeQuotaSnapshot(raised, new Date("2026-11-29T10:00:00Z"));
  assert.equal(snapAfter.limit, 1500);
  assert.equal(snapAfter.used, 500);
  assert.equal(snapAfter.remaining, 1000);
  assert.equal(snapAfter.usagePct, 33);
  assert.equal(snapAfter.isExhausted, false);
  assert.equal(snapAfter.isLowQuota, false);
});
