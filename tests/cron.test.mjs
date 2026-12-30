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
      order(){return obj;},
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
        return obj;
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
    async rpc(name){if(name==='publish_monthly_reports')return {data:0};assert.equal(name,'issue_due_fees');return {data:{issued:0,held:0,stopped:0}};},
    from(table) {
      return chain(table);
    },
    heartbeats,
    updates,
  };
}

test("vercel.json retains the two expected daily routes", () => {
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
  assert.equal(isCronAuthorized(makeReq("https://app.test/api/cron/daily"), ""), false);
  assert.equal(
    isCronAuthorized(makeReq("https://app.test/api/cron/daily", { authorization: "Bearer sec-1" }), ""),
    false
  );
});

test("runDailyMaintenanceJob executes quota reset and prune and records heartbeats", async () => {
  const admin = makeFakeAdmin();
  const summary = await runDailyMaintenanceJob(admin, {
    now: new Date("2026-11-30T07:00:00Z"),
  });

  assert.equal(summary.success, true);
  assert.equal(summary.quotaReset.resetCount, 1);
  assert.deepEqual(summary.quotaReset.institutes, ["Rollover Classes"]);
  assert.ok(admin.heartbeats.includes("reset-quota"));
  assert.ok(admin.heartbeats.includes("prune"));
});

test("runDailyMaintenanceJob isolates step failures so remaining jobs still run", async () => {
  const admin = makeFakeAdmin({ failResetQuery: true });
  const summary = await runDailyMaintenanceJob(admin, {
    now: new Date("2026-11-30T07:00:00Z"),
  });

  assert.equal(summary.success, false);
  assert.equal(summary.quotaReset, null);
  assert.ok(summary.prune);
  assert.ok(admin.heartbeats.includes("prune"));
});

test("daily billing drains full pages, reports held invoices and continues pruning",async()=>{
  const admin=makeFakeAdmin();
  let pages=0;
  admin.rpc=async name=>name==='publish_monthly_reports'?{data:0}:({data:++pages===1?{issued:100,held:0,stopped:0}:{issued:2,held:1,stopped:0}});
  const result=await runDailyMaintenanceJob(admin);
  assert.equal(pages,2);
  assert.deepEqual(result.billing,{issued:102,held:1,stopped:0});
  assert.equal(result.success,false);
  assert.ok(result.prune);
});
