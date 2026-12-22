import test from "node:test";
import assert from "node:assert/strict";

import {
  ADMIN_MENU_TEXT,
  buildAdminReply,
  formatRelativeTime,
  normalizeAdminPhone,
  parseAdminCommand,
} from "../lib/adminWhatsApp.mjs";

test("admin phone numbers are normalised to the last 10 digits", () => {
  assert.equal(normalizeAdminPhone("+91 98765 43210"), "9876543210");
  assert.equal(normalizeAdminPhone("09876543210"), "9876543210");
  assert.equal(normalizeAdminPhone("9876543210"), "9876543210");
  assert.equal(normalizeAdminPhone("12345"), "");
  assert.equal(normalizeAdminPhone(""), "");
});

test("admin commands accept numbers and keywords", () => {
  assert.equal(parseAdminCommand("1"), "status");
  assert.equal(parseAdminCommand("STATUS"), "status");
  assert.equal(parseAdminCommand("status please"), "status");
  assert.equal(parseAdminCommand("2"), "metrics");
  assert.equal(parseAdminCommand("clients"), "clients");
  assert.equal(parseAdminCommand("QUOTA"), "quota");
  assert.equal(parseAdminCommand("messages"), "messages");
  assert.equal(parseAdminCommand("6"), "menu");
  assert.equal(parseAdminCommand("help"), "menu");
  assert.equal(parseAdminCommand("something else"), "menu");
  assert.equal(parseAdminCommand(""), "menu");
});

test("status reply shows config flags and stale crons", () => {
  const now = new Date("2026-12-15T10:00:00Z");
  const text = buildAdminReply({
    command: "status",
    now,
    data: {
      dbOk: true,
      sharedSenderConfigured: true,
      sharedSenderLabel: "CoachingPulse",
      metaSecretConfigured: true,
      gupshupSecretConfigured: false,
      verifyTokenConfigured: true,
      cronSecretConfigured: true,
      telegramConfigured: false,
      resendConfigured: true,
      crons: [
        { key: "fee-reminders", last_run_at: "2026-12-15T08:00:00Z" },
        { key: "reset-quota", last_run_at: "2026-12-10T08:00:00Z" },
      ],
      clientsTotal: 4,
      clientsActive: 3,
      openAlerts: 2,
    },
  });

  assert.match(text, /Database: OK/);
  assert.match(text, /Shared sender \(CoachingPulse\): Ready/);
  assert.match(text, /Gupshup webhook secret: Missing/);
  assert.match(text, /fee-reminders: 2h ago/);
  assert.match(text, /reset-quota: 5d ago \(STALE\)/);
  assert.match(text, /prune: never recorded \(STALE\)/);
  assert.match(text, /Clients: 3 active of 4/);
  assert.match(text, /Open alerts: 2/);
  assert.doesNotMatch(text, /—/);
});

test("quota reply lists at-risk clients and handles an empty list", () => {
  const empty = buildAdminReply({ command: "quota", data: { atRisk: [] } });
  assert.match(empty, /All clients are active and below 80% usage/);

  const text = buildAdminReply({
    command: "quota",
    data: {
      atRisk: [
        {
          name: "Sunrise Coaching",
          plan_tier: "growth",
          statusLabel: "Exhausted",
          used: 2000,
          limit: 2000,
          usagePct: 100,
          isPaused: false,
        },
      ],
    },
  });
  assert.match(text, /Sunrise Coaching \(growth\): Exhausted - 2,000\/2,000 \(100%\)/);
});

test("clients and messages replies stay short and factual", () => {
  const clients = buildAdminReply({
    command: "clients",
    data: {
      total: 1,
      clients: [
        {
          name: "Sunrise Coaching",
          plan_tier: "starter",
          billing_status: "active",
          is_active: true,
          used: 120,
          limit: 500,
          usagePct: 24,
          isPaused: false,
        },
      ],
    },
  });
  assert.match(clients, /1\. Sunrise Coaching/);
  assert.match(clients, /starter \| Active \| 120\/500 \(24%\)/);

  const messages = buildAdminReply({
    command: "messages",
    data: {
      messagesThisMonth: 3210,
      jobsCount: 12,
      jobSuccess: 3200,
      jobFailed: 12,
      sentToday: 84,
      estimatedCostPaise: 123400,
      openAlerts: 0,
    },
  });
  assert.match(messages, /Yearly credit meters used: 3,210/);
  assert.match(messages, /Estimated cost this month: ₹1,234/);
  assert.ok(messages.length < 4096);
});

test("menu reply is the default and relative time handles missing values", () => {
  assert.equal(buildAdminReply({ command: "menu" }), ADMIN_MENU_TEXT);
  assert.equal(buildAdminReply({ command: "unknown" }), ADMIN_MENU_TEXT);
  assert.equal(formatRelativeTime(null), "never");
  assert.equal(formatRelativeTime(new Date().toISOString()), "just now");
});
