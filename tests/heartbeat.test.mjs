import test from "node:test";
import assert from "node:assert/strict";
import { checkStaleCrons } from "../lib/cronHeartbeat.mjs";
import { checkHealth, checkFreshness } from "../scripts/check-operations.mjs";

test("health probe requires a positive JSON health signal", () => {
  const healthy = { ok:true, status:"healthy", staleCrons:[] };
  checkHealth(200, healthy);
  for (const status of [401,403,500,503]) assert.throws(() => checkHealth(status, healthy));
  for (const body of [null, {}, { ...healthy, staleCrons:["prune"] }, { ...healthy, ok:false }])
    assert.throws(() => checkHealth(200, body));
});

test("freshness rejects expired, missing and late evidence", () => {
  const now = Date.now();
  const item = { created_at:new Date(now - 13 * 3600000).toISOString() };
  checkFreshness([item], 30, now);
  assert.throws(() => checkFreshness([item], 12, now));
  assert.throws(() => checkFreshness([{ ...item, expired:true }], 30, now));
  assert.throws(() => checkFreshness([], 30, now));
});

const client = result => ({ from: () => ({ select: () => ({ in: () => result }) }) });

test("a previous notification does not mask a continuing outage", async () => {
  const data = [
    { key: "prune", last_run_at: "2000-01-01", alerted_at: "2000-01-02" },
    { key: "reset-quota", last_run_at: new Date().toISOString() },
  ];
  assert.deepEqual(await checkStaleCrons(client({ data }), ["prune","reset-quota"]),
    { checked: true, stale: ["prune"] });
  data[0].last_run_at = new Date().toISOString();
  assert.deepEqual(await checkStaleCrons(client({ data }), ["prune"]), { checked:true, stale:[] });
});

test("a failed heartbeat lookup cannot certify health", async () => {
  assert.deepEqual(await checkStaleCrons(client({ error: new Error("offline") }), ["prune"]), { checked:false });
});
