import test from "node:test";
import assert from "node:assert/strict";

import {
  computeSignature,
  safeCompare,
  verifyWebhookSignature,
} from "../lib/whatsappSignature.mjs";

const SECRET = "test-app-secret";
const BODY = JSON.stringify({ object: "whatsapp_business_account", entry: [] });

test("accepts a signature computed with the shared secret", () => {
  const header = computeSignature(SECRET, BODY);
  assert.equal(verifyWebhookSignature(SECRET, BODY, header), true);
});

test("rejects a body that changed after signing", () => {
  const header = computeSignature(SECRET, BODY);
  const tampered = BODY.replace("[]", '[{"id":"x"}]');
  assert.equal(verifyWebhookSignature(SECRET, tampered, header), false);
});

test("rejects a signature made with a different secret", () => {
  const header = computeSignature("someone-elses-secret", BODY);
  assert.equal(verifyWebhookSignature(SECRET, BODY, header), false);
});

test("rejects an unsigned POST once a secret is configured", () => {
  assert.equal(verifyWebhookSignature(SECRET, BODY, null), false);
  assert.equal(verifyWebhookSignature(SECRET, BODY, ""), false);
});

test("rejects a truncated signature without throwing", () => {
  const header = computeSignature(SECRET, BODY).slice(0, 20);
  assert.equal(verifyWebhookSignature(SECRET, BODY, header), false);
});

test("constant-time compare never matches empty or mismatched lengths", () => {
  assert.equal(safeCompare("", ""), false);
  assert.equal(safeCompare("a", "ab"), false);
  assert.equal(safeCompare("same", "same"), true);
  assert.equal(safeCompare(undefined, "same"), false);
});
