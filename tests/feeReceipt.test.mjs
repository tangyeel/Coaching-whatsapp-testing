import test from "node:test";
import assert from "node:assert/strict";
import { buildFeeReceiptParams, formatPaymentModeLabel } from "../lib/feeReceipt.mjs";

test("formatPaymentModeLabel formats known and fallback payment modes", () => {
  assert.equal(formatPaymentModeLabel("cash"), "Cash");
  assert.equal(formatPaymentModeLabel("upi"), "UPI");
  assert.equal(formatPaymentModeLabel("bank_transfer"), "Bank Transfer");
  assert.equal(formatPaymentModeLabel("cheque"), "Cheque");
  assert.equal(formatPaymentModeLabel("online"), "Online");
  assert.equal(formatPaymentModeLabel("card_pos"), "card pos");
  assert.equal(formatPaymentModeLabel(""), "Cash");
});

test("buildFeeReceiptParams produces 6 ordered WhatsApp parameters", () => {
  const params = buildFeeReceiptParams(
    {
      student_name: "Rahul Verma",
      amount: "₹3,499",
      payment_mode: "upi",
      payment_date: "21/12/2026",
      receipt_no: "REC-2026-00042",
    },
    "Sankalp Academy"
  );

  assert.equal(params.length, 6);
  assert.deepEqual(
    params.map((p) => p.text),
    ["Rahul Verma", "₹3,499", "UPI", "21/12/2026", "REC-2026-00042", "Sankalp Academy"]
  );
});
