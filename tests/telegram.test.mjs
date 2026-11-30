import test from "node:test";
import assert from "node:assert/strict";

import {
  escapeTelegramHtml,
  formatTelegramAlert,
  telegramConfigured,
} from "../lib/telegram.mjs";

test("telegram reports whether it is configured", () => {
  assert.equal(typeof telegramConfigured(), "boolean");
});

test("telegram escaping keeps alert text inert", () => {
  assert.equal(
    escapeTelegramHtml("Ravi <ravi@example.com> & co"),
    "Ravi &lt;ravi@example.com&gt; &amp; co"
  );
});

test("an alert carries the scope, detail lines and stack", () => {
  const text = formatTelegramAlert({
    title: "Fee reminder cron failed",
    lines: ["GET /api/cron/fee-reminders", "Error: timeout <4s>"],
    code: "Error: timeout\n  at handler",
    severity: "critical",
  });

  assert.match(text, /Fee reminder cron failed/);
  assert.match(text, /GET \/api\/cron\/fee-reminders/);
  assert.match(text, /timeout &lt;4s&gt;/);
  assert.match(text, /<pre>/);
  assert.match(text, /🔥/);
});
