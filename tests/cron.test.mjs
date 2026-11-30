import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { isCronAuthorized, runDailyMaintenanceJob } from "../lib/cronJobs.mjs";

function makeReq(url, headers = {}) {
  return new Request(url, { headers });
}

function makeFakeAdmin({ failResetQuery = false } = {}) {
  const heartbeats = [];
  const updates = [];

  const chain = (table, state = {}) => {
    const obj = {
      select() {
        return obj;
      },
      not() {
        return obj;
      },
      is() {
        return obj;
      },
      eq(col, val) {
        state.eq = { col, val };
        if (state.op === "update" && table === "institutes") {
          updates.push({ table, id: val, patch: state.patch });
          return Promise.resolve({ error: null });
        }
        return obj;
      },
      in() {
        return obj;
      },
      neq() {
        return obj;
      },
      lt() {
        return obj;
      },
      limit() {
        return obj;
      },
      update(patch) {
        state.op = "update";
        state.patch = patch;
        return obj;
      },
      delete() {
        state.op = "delete";
        return Promise.resolve({ count: 0, error: null });
      },
      upsert(rows) {
        if (table === "cron_runs") {
          const list = Array.isArray(rows) ? rows : [rows];
          for (const item of list) heartbeats.push(item.key);
        }
        return Promise.resolve({ error: null });
      },
      then(resolve, reject) {
        if (table === "institutes") {
          if (state.op !== "update" && failResetQuery && !state.eq) {
            return Promise.resolve({ data: null, error: new Error("db reset error") }).then(
              resolve,
              reject
            );
          }
          if (state.eq?.col === "is_active") {
            return Promise.resolve({
              data: [
                {
                  id: "inst-trial",
                  name: "Trial Academy",
                  contact_email: "dir@trial.test",
                  trial_ends_at: "2026-12-01T12:00:00Z",
                  trial_reminder_sent_at: null,
                },
              ],
              error: null,
            }).then(resolve, reject);
          }
          return Promise.resolve({
            data: [
              {
                id: "inst-rollover",
                name: "Rollover Classes",
                is_active: true,
                billing_status: "active",
                billing_anchor_day: 30,
                current_period_start: "2026-10-30",
                current_period_end: "2026-11-30",
                auto_renew: true,
                messages_sent_this_month: 120,
                messages_month_reset_at: "2026-10-30",
              },
            ],
            error: null,
          }).then(resolve, reject);
        }
        if (table === "cron_runs") {
          const nowIso = new Date("2026-11-30T07:00:00Z").toISOString();
          return Promise.resolve({
            data: [
              { key: "fee-reminders", last_run_at: nowIso, alerted_at: null },
              { key: "trial-reminders", last_run_at: nowIso, alerted_at: null },
              { key: "reset-quota", last_run_at: nowIso, alerted_at: null },
              { key: "prune", last_run_at: nowIso, alerted_at: null },
            ],
            error: null,
          }).then(resolve, reject);
        }
        return Promise.resolve({ data: [], count: 0, error: null }).then(resolve, reject);
      },
    };
    return obj;
  };

  return {
    from(table) {
      return chain(table);
    },
    heartbeats,
    updates,
  };
}

test("vercel.json fits within Vercel Hobby 2-cron limit with valid routes", () => {
  const vercelPath = path.resolve(process.cwd(), "vercel.json");
  const config = JSON.parse(fs.readFileSync(vercelPath, "utf8"));
  assert.ok(Array.isArray(config.crons));
  assert.ok(config.crons.length <= 2, `Expected <= 2 crons, got ${config.crons.length}`);
  assert.deepEqual(
    config.crons.map((c) => c.path),
    ["/api/cron/fee-reminders", "/api/cron/daily"]
  );
});

test("isCronAuthorized validates Bearer token and query key", () => {
  assert.equal(
    isCronAuthorized(makeReq("https://app.test/api/cron/daily", { authorization: "Bearer sec-1" }), "sec-1"),
    true
  );
  assert.equal(isCronAuthorized(makeReq("https://app.test/api/cron/daily?key=sec-1"), "sec-1"), true);
  assert.equal(isCronAuthorized(makeReq("https://app.test/api/cron/daily?key=wrong"), "sec-1"), false);
  assert.equal(isCronAuthorized(makeReq("https://app.test/api/cron/daily"), ""), true);
});

test("runDailyMaintenanceJob executes all three jobs and records all heartbeats", async () => {
  const admin = makeFakeAdmin();
  const emails = [];
  const summary = await runDailyMaintenanceJob(admin, {
    now: new Date("2026-11-30T07:00:00Z"),
    sendTrialEndingEmail: async ({ institute }) => {
      emails.push(institute.name);
      return { success: true };
    },
  });

  assert.equal(summary.success, true);
  assert.equal(summary.quotaReset.resetCount, 1);
  assert.deepEqual(summary.quotaReset.institutes, ["Rollover Classes"]);
  assert.equal(summary.trialReminders.sent, 1);
  assert.deepEqual(emails, ["Trial Academy"]);
  assert.ok(admin.heartbeats.includes("reset-quota"));
  assert.ok(admin.heartbeats.includes("trial-reminders"));
  assert.ok(admin.heartbeats.includes("prune"));
});

test("runDailyMaintenanceJob isolates step failures so remaining jobs still run", async () => {
  const admin = makeFakeAdmin({ failResetQuery: true });
  const summary = await runDailyMaintenanceJob(admin, {
    now: new Date("2026-11-30T07:00:00Z"),
    sendTrialEndingEmail: async () => ({ success: true }),
  });

  assert.equal(summary.success, false);
  assert.equal(summary.quotaReset, null);
  assert.equal(summary.trialReminders.sent, 1);
  assert.ok(summary.prune);
  assert.ok(admin.heartbeats.includes("trial-reminders"));
  assert.ok(admin.heartbeats.includes("prune"));
});
