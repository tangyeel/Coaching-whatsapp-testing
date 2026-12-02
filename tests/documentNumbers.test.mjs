import test from "node:test";
import assert from "node:assert/strict";

import {
  formatDocumentNo,
  nextDocumentNumbers,
  reserveDocumentNumbers,
} from "../lib/documentNumbers.mjs";

function adminWithRpc(result) {
  return {
    rpc(name, params) {
      return Promise.resolve({ data: result, error: null, name, params });
    },
  };
}

test("formatDocumentNo pads the running number to a stable width", () => {
  assert.equal(formatDocumentNo("INV", 2026, 42), "INV-2026-00042");
  assert.equal(formatDocumentNo("rec", 2026, 7), "REC-2026-00007");
  // A very large number is never truncated.
  assert.equal(formatDocumentNo("INV", 2026, 1234567), "INV-2026-1234567");
});

test("a reservation returns one consecutive block", async () => {
  // The counter returns the value after the step, so a step of 3 ending at 7
  // covers 5, 6 and 7.
  const admin = adminWithRpc(7);
  const reserved = await reserveDocumentNumbers(admin, {
    instituteId: "inst-1",
    kind: "invoice",
    year: 2026,
    count: 3,
  });

  assert.deepEqual(reserved, { first: 5, last: 7 });
});

test("nextDocumentNumbers prints the whole block in order", async () => {
  const admin = adminWithRpc(7);
  const numbers = await nextDocumentNumbers(admin, {
    instituteId: "inst-1",
    kind: "invoice",
    prefix: "INV",
    year: 2026,
    count: 3,
  });

  assert.deepEqual(numbers, ["INV-2026-00005", "INV-2026-00006", "INV-2026-00007"]);
});

test("an unknown kind is never reserved", async () => {
  const admin = adminWithRpc(1);
  const reserved = await reserveDocumentNumbers(admin, {
    instituteId: "inst-1",
    kind: "estimate",
    year: 2026,
  });

  assert.equal(reserved, null);
});

test("a missing counter still produces usable numbers", async () => {
  const admin = {
    rpc() {
      return Promise.resolve({ data: null, error: { message: "function does not exist" } });
    },
  };

  const numbers = await nextDocumentNumbers(admin, {
    instituteId: "inst-1",
    kind: "receipt",
    prefix: "REC",
    year: 2026,
    count: 4,
  });

  assert.equal(numbers.length, 4);
  assert.equal(new Set(numbers).size, 4, "fallback numbers must not repeat");
  for (const number of numbers) {
    assert.match(number, /^REC-2026-\d{9}$/);
  }
});
