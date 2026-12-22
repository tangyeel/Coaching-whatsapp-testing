import test from "node:test";
import assert from "node:assert/strict";

import { checkRateLimit, checkSendCooldown, getClientIp, tooManyRequests } from "../lib/rateLimit.mjs";

function uniqueKey(label) {
  return `${label}:${Math.random().toString(36).slice(2)}`;
}

test("allows the burst, then blocks the next call", () => {
  const key = uniqueKey("send");
  for (let i = 0; i < 3; i += 1) {
    assert.equal(checkRateLimit(key, 3, 60000).allowed, true);
  }
  const blocked = checkRateLimit(key, 3, 60000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.resetInMs > 0);
});

test("two teachers behind one wifi share an IP but not a bucket", () => {
  // This is the case the limits must never break: same network, separate users.
  const first = uniqueKey("messages:send:teacher-a");
  const second = uniqueKey("messages:send:teacher-b");

  for (let i = 0; i < 50; i += 1) checkRateLimit(first, 50, 3600000);

  assert.equal(checkRateLimit(first, 50, 3600000).allowed, false);
  assert.equal(checkRateLimit(second, 50, 3600000).allowed, true);
});

test("a burst of roll-call sends stays inside the hourly ceiling", () => {
  // 120 students marked absent in one sitting is a normal morning.
  const key = uniqueKey("messages:send:burst");
  let allowed = 0;
  for (let i = 0; i < 120; i += 1) {
    if (checkRateLimit(key, 600, 3600000).allowed) allowed += 1;
  }
  assert.equal(allowed, 120);
});

test("reads the first forwarded address", () => {
  const request = {
    headers: { get: (name) => (name === "x-forwarded-for" ? "203.0.113.7, 10.0.0.1" : null) },
  };
  assert.equal(getClientIp(request), "203.0.113.7");
});

test("429 carries a usable Retry-After", () => {
  const response = tooManyRequests(90000);
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("Retry-After"), "90");
});

test("blocks repeat attendance sends for the same batch and date within cooldown", () => {
  const instituteId = uniqueKey("inst");
  const first = checkSendCooldown({ instituteId, kind: "attendance", target: "batch-1:2026-12-21" });
  const second = checkSendCooldown({ instituteId, kind: "attendance", target: "batch-1:2026-12-21" });
  assert.equal(first.allowed, true);
  assert.equal(second.allowed, false);
  assert.ok(second.resetInMs > 0);
});

test("allows sending immediately for a different batch or date", () => {
  const instituteId = uniqueKey("inst");
  assert.equal(checkSendCooldown({ instituteId, kind: "attendance", target: "batch-a:2026-12-21" }).allowed, true);
  assert.equal(checkSendCooldown({ instituteId, kind: "attendance", target: "batch-b:2026-12-21" }).allowed, true);
  assert.equal(checkSendCooldown({ instituteId, kind: "attendance", target: "batch-a:2026-12-22" }).allowed, true);
});

test("allows sending again once the cooldown window elapses", async () => {
  const instituteId = uniqueKey("inst");
  assert.equal(checkSendCooldown({ instituteId, kind: "marks", target: "assess-1" }, 15).allowed, true);
  assert.equal(checkSendCooldown({ instituteId, kind: "marks", target: "assess-1" }, 15).allowed, false);
  await new Promise((resolve) => setTimeout(resolve, 25));
  assert.equal(checkSendCooldown({ instituteId, kind: "marks", target: "assess-1" }, 15).allowed, true);
});
