import test from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_SENDER_MODE,
  inferSenderMode,
  last10Digits,
  normalizeSenderMode,
  resolveSenderConfig,
  resolveSenderMode,
  senderLabelFor,
} from "../lib/senderMode.mjs";
import { findInstituteForSharedInbound } from "../lib/inboundRouting.mjs";

const shared = {
  accessToken: "EAAB-shared",
  phoneNumberId: "111222333",
  label: "CoachingPulse",
};

test("a fresh institute defaults to the shared CoachingPulse sender", () => {
  assert.equal(DEFAULT_SENDER_MODE, "shared");
  assert.equal(inferSenderMode({}), "shared");
  assert.equal(inferSenderMode(null), "shared");
});

test("legacy rows with their own credentials stay custom", () => {
  assert.equal(
    inferSenderMode({ gupshup_api_key: "k", gupshup_app_name: "apex" }),
    "custom"
  );
  assert.equal(
    inferSenderMode({ whatsapp_token: "t", phone_number_id: "p" }),
    "custom"
  );
});

test("the explicit column beats inference in both directions", () => {
  assert.equal(normalizeSenderMode("CUSTOM"), "custom");
  assert.equal(normalizeSenderMode("nonsense"), null);
  assert.equal(
    inferSenderMode({ whatsapp_sender_mode: "shared", gupshup_api_key: "k", gupshup_app_name: "a" }),
    "shared"
  );
  assert.equal(resolveSenderMode({}, "custom"), "custom");
});

test("a shared institute resolves to the environment number, not its own", () => {
  const config = resolveSenderConfig({
    institute: { name: "Apex", whatsapp_sender_mode: "shared", gupshup_api_key: "k", gupshup_app_name: "apex" },
    shared,
  });

  assert.equal(config.configured, true);
  assert.equal(config.senderMode, "shared");
  assert.equal(config.provider, "meta");
  assert.equal(config.phoneNumberId, "111222333");
  assert.equal(config.senderLabel, "CoachingPulse");
});

test("a shared institute without environment credentials fails loudly instead of using another number", () => {
  const config = resolveSenderConfig({
    institute: {
      name: "Apex",
      whatsapp_sender_mode: "shared",
      gupshup_api_key: "k",
      gupshup_app_name: "apex",
      gupshup_source_number: "919000000000",
    },
    shared: null,
  });

  assert.equal(config.configured, false);
  assert.equal(config.reason, "shared_not_configured");
  assert.equal(config.provider, "meta");
});

test("a custom institute sends from its own Gupshup app and never borrows the shared number", () => {
  const config = resolveSenderConfig({
    institute: {
      name: "Apex Academy",
      whatsapp_sender_mode: "custom",
      gupshup_api_key: "k",
      gupshup_app_name: "apex",
      gupshup_source_number: "919111111111",
      gupshup_app_id: "app-1",
    },
    shared,
  });

  assert.equal(config.configured, true);
  assert.equal(config.provider, "gupshup");
  assert.equal(config.appName, "apex");
  assert.equal(config.sourceNumber, "919111111111");
  assert.equal(config.senderLabel, "Apex Academy");
  assert.equal(config.accessToken, undefined);
});

test("a custom institute with no credentials is unconfigured even when the shared number exists", () => {
  const config = resolveSenderConfig({
    institute: { name: "Apex", whatsapp_sender_mode: "custom" },
    shared,
  });

  assert.equal(config.configured, false);
  assert.equal(config.reason, "custom_not_configured");
  assert.equal(config.senderMode, "custom");
});

test("an explicit legacy Meta choice is honoured when both credential sets exist", () => {
  const config = resolveSenderConfig({
    institute: {
      whatsapp_sender_mode: "custom",
      whatsapp_provider: "meta",
      whatsapp_token: "own-token",
      phone_number_id: "own-phone",
      gupshup_api_key: "k",
      gupshup_app_name: "apex",
      gupshup_source_number: "919111111111",
    },
  });

  assert.equal(config.provider, "meta");
  assert.equal(config.phoneNumberId, "own-phone");
});

test("sender labels are human names, not ids", () => {
  assert.equal(senderLabelFor("shared", { name: "Apex" }, "CoachingPulse"), "CoachingPulse");
  assert.equal(senderLabelFor("custom", { name: "Apex" }, "CoachingPulse"), "Apex");
});

test("last10Digits normalises the formats Indian numbers are stored in", () => {
  assert.equal(last10Digits("+91 98765 43210"), "9876543210");
  assert.equal(last10Digits("09876543210"), "9876543210");
  assert.equal(last10Digits("9876543210"), "9876543210");
  assert.equal(last10Digits(""), "");
  assert.equal(last10Digits("12345"), "");
});

function fakeAdmin(rows) {
  return {
    from() {
      return {
        select() {
          return this;
        },
        or() {
          return this;
        },
        is() {
          return this;
        },
        limit: async () => ({ data: rows, error: null }),
      };
    },
  };
}

test("shared inbound resolves the one institute that owns the parent's number", async () => {
  const id = await findInstituteForSharedInbound(
    fakeAdmin([{ institute_id: "inst-a", guardian_phone: "+91 98765 43210", student_phone: null }]),
    "919876543210"
  );
  assert.equal(id, "inst-a");
});

test("shared inbound refuses to guess when two institutes claim the same number", async () => {
  const id = await findInstituteForSharedInbound(
    fakeAdmin([
      { institute_id: "inst-a", guardian_phone: "9876543210", student_phone: null },
      { institute_id: "inst-b", guardian_phone: "9876543210", student_phone: null },
    ]),
    "919876543210"
  );
  assert.equal(id, null);
});

test("shared inbound ignores unknown senders and unusable input", async () => {
  assert.equal(await findInstituteForSharedInbound(fakeAdmin([]), "919876543210"), null);
  assert.equal(await findInstituteForSharedInbound(fakeAdmin([]), ""), null);
  assert.equal(await findInstituteForSharedInbound(fakeAdmin([]), "12345"), null);
});
