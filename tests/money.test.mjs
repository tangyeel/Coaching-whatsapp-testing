import test from "node:test";
import assert from "node:assert/strict";

import { formatCurrency, parseRupeesToPaise } from "../lib/money.mjs";

test("formats paise as whole rupees without a decimal tail", () => {
  assert.equal(formatCurrency(149900), "₹1,499");
});

test("keeps paise precision when the amount is not whole", () => {
  assert.equal(formatCurrency(149950), "₹1,499.50");
});

test("treats missing or non-numeric stored amounts as zero", () => {
  assert.equal(formatCurrency(undefined), "₹0");
  assert.equal(formatCurrency(null), "₹0");
  assert.equal(formatCurrency("not-a-number"), "₹0");
});

test("parses operator-typed rupees into paise", () => {
  assert.equal(parseRupeesToPaise("1,500"), 150000);
  assert.equal(parseRupeesToPaise("₹1,500.50"), 150050);
  assert.equal(parseRupeesToPaise(1500), 150000);
});

test("rejects input that is not a number instead of recording a zero", () => {
  assert.equal(parseRupeesToPaise(""), null);
  assert.equal(parseRupeesToPaise("  "), null);
  assert.equal(parseRupeesToPaise("abc"), null);
});
