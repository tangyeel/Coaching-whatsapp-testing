import test from "node:test";
import assert from "node:assert/strict";

import {
  computeInvoiceTotals,
  gstDetailsFor,
  gstPreviewFromRupees,
  gstRateFor,
  isValidGstin,
  normalizeGstin,
  packageAmountPaise,
  splitTotalWithGst,
} from "../lib/feePackages.mjs";

const WITH_GST = { gstin: "27AAPFU0939F1ZV", gst_rate_percent: 18 };
const NO_GST = { gstin: null, gst_rate_percent: 18 };

test("an institute without a GSTIN never adds tax", () => {
  const totals = computeInvoiceTotals(250000, NO_GST);

  assert.deepEqual(totals, {
    subtotal: 250000,
    gst: 0,
    rate: 0,
    total: 250000,
    gstin: null,
  });
});

test("an institute with a GSTIN adds tax on top of the pre-tax amount", () => {
  const totals = computeInvoiceTotals(100000, WITH_GST);

  assert.equal(totals.subtotal, 100000);
  assert.equal(totals.gst, 18000);
  assert.equal(totals.total, 118000);
  assert.equal(totals.rate, 18);
  assert.equal(totals.gstin, "27AAPFU0939F1ZV");
});

test("GST rounds to the nearest paise and still adds up", () => {
  const totals = computeInvoiceTotals(999, WITH_GST);

  assert.equal(totals.gst, 180);
  assert.equal(totals.total, 1179);
  assert.equal(totals.subtotal + totals.gst, totals.total);
});

test("a zero rate with a GSTIN is treated as no tax", () => {
  const totals = computeInvoiceTotals(50000, { gstin: WITH_GST.gstin, gst_rate_percent: 0 });

  assert.equal(totals.gst, 0);
  assert.equal(totals.total, 50000);
  assert.equal(totals.rate, 0);
});

test("splitTotalWithGst is the exact inverse of the invoice total", () => {
  for (const base of [1, 999, 50000, 250000, 1234567]) {
    const totals = computeInvoiceTotals(base, WITH_GST);
    const split = splitTotalWithGst(totals.total, 18);

    assert.equal(split.subtotal, totals.subtotal, `subtotal mismatch at ${base}`);
    assert.equal(split.gst, totals.gst, `gst mismatch at ${base}`);
    assert.equal(split.subtotal + split.gst, totals.total);
  }
});

test("splitTotalWithGst leaves the amount alone when there is no rate", () => {
  assert.deepEqual(splitTotalWithGst(45000, 0), { subtotal: 45000, gst: 0 });
});

test("the rate is clamped and unusable rates fall back to none", () => {
  assert.equal(gstRateFor({ gst_rate_percent: 250 }), 100);
  assert.equal(gstRateFor({ gst_rate_percent: -5 }), 0);
  assert.equal(gstRateFor({ gst_rate_percent: "abc" }), 0);
  assert.equal(gstRateFor({}), 18);
});

test("GST details are only returned when a GSTIN is present", () => {
  assert.deepEqual(gstDetailsFor(NO_GST), { gstin: null, rate: 0 });
  assert.deepEqual(gstDetailsFor(WITH_GST), { gstin: WITH_GST.gstin, rate: 18 });
});

test("GSTIN validation accepts a real shape and rejects the rest", () => {
  assert.equal(normalizeGstin(" 27aapfu0939f1zv "), "27AAPFU0939F1ZV");
  assert.equal(isValidGstin("27AAPFU0939F1ZV"), true);
  assert.equal(isValidGstin("27AAPFU0939F1Z"), false);
  assert.equal(isValidGstin("not-a-gstin"), false);
  // An empty GSTIN means "not registered", which is allowed.
  assert.equal(isValidGstin(""), true);
  assert.equal(isValidGstin(null), true);
});

test("package amounts accept paise or rupees but never a guess", () => {
  assert.equal(packageAmountPaise(150000), 150000);
  assert.equal(packageAmountPaise("1500"), 150000);
  assert.equal(packageAmountPaise(0), null);
  assert.equal(packageAmountPaise(-10), null);
  assert.equal(packageAmountPaise("free"), null);
});

test("the UI preview matches the invoice arithmetic", () => {
  const preview = gstPreviewFromRupees(2500, WITH_GST);

  assert.deepEqual(preview, { subtotal: 250000, gst: 45000, total: 295000 });
});
