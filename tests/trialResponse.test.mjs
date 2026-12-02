import test from "node:test";
import assert from "node:assert/strict";

import { trialBlockResponse } from "../lib/trial.mjs";

test("a blocked write returns one consistent shape and status", async () => {
  const trial = { daysLeft: 0, expired: true };
  const res = trialBlockResponse({
    code: "TRIAL_EXPIRED",
    error: "Your trial has ended",
    status: 402,
    trial,
  });

  assert.equal(res.status, 402);
  assert.deepEqual(await res.json(), {
    success: false,
    code: "TRIAL_EXPIRED",
    error: "Your trial has ended",
    trial,
  });
});
