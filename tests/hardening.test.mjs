import test from "node:test";
import assert from "node:assert/strict";

import {
  sanitizeWhatsAppParam,
  escapeHtml,
  neutralizeSpreadsheetCell,
  isValidHexColor,
  detectImageMime,
} from "../lib/sanitize.js";
import { parseIntent, buildInboundReply } from "../lib/replyHandler.mjs";
import { resolveReportSecret } from "../lib/reportCardLink.mjs";
import { checkDurableRateLimit, getClientIp } from "../lib/rateLimit.mjs";

test("escapeHtml neutralizes HTML injection characters", () => {
  assert.equal(
    escapeHtml(`<script>alert("x" & 'y')</script>`),
    "&lt;script&gt;alert(&quot;x&quot; &amp; &#39;y&#39;)&lt;/script&gt;"
  );
});

test("neutralizeSpreadsheetCell prevents CSV/Excel formula injection", () => {
  assert.equal(neutralizeSpreadsheetCell("=CMD|' /C calc'!A0"), "'=CMD|' /C calc'!A0");
  assert.equal(neutralizeSpreadsheetCell("+SUM(A1:A2)"), "'+SUM(A1:A2)");
  assert.equal(neutralizeSpreadsheetCell("-10+20"), "'-10+20");
  assert.equal(neutralizeSpreadsheetCell("@SUM(1,2)"), "'@SUM(1,2)");
  assert.equal(neutralizeSpreadsheetCell("  =HYPERLINK(\"http://x\")"), "'  =HYPERLINK(\"http://x\")");
  assert.equal(neutralizeSpreadsheetCell("Aarav Sharma"), "Aarav Sharma");
  assert.equal(neutralizeSpreadsheetCell(1500), 1500);
});

test("sanitizeWhatsAppParam returns fallback instead of empty string when given fallback", () => {
  assert.equal(sanitizeWhatsAppParam("   ", 60, "-"), "-");
  assert.equal(sanitizeWhatsAppParam(null, 60, "-"), "-");
  assert.equal(sanitizeWhatsAppParam("INV-001", 60, "-"), "INV-001");
});

test("detectImageMime validates PNG/JPEG/WebP magic bytes and rejects SVG/text", () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const webp = Buffer.from("RIFF1234WEBPxxxx");
  const svg = Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>");

  assert.deepEqual(detectImageMime(png), { mime: "image/png", ext: "png" });
  assert.deepEqual(detectImageMime(jpg), { mime: "image/jpeg", ext: "jpg" });
  assert.deepEqual(detectImageMime(webp), { mime: "image/webp", ext: "webp" });
  assert.equal(detectImageMime(svg), null);
});

test("isValidHexColor accepts 6-digit hex codes only", () => {
  assert.equal(isValidHexColor("#21CF44"), true);
  assert.equal(isValidHexColor("#000000"), true);
  assert.equal(isValidHexColor("red"), false);
  assert.equal(isValidHexColor("#fff"), false);
  assert.equal(isValidHexColor("#123456; background:url(x)"), false);
});

test("START and RESUME keywords route to optin and confirm re-enabling alerts", () => {
  assert.equal(parseIntent("START"), "optin");
  assert.equal(parseIntent("resume"), "optin");
  assert.equal(parseIntent("opt in"), "optin");

  const reply = buildInboundReply({
    intent: "optin",
    student: { full_name: "Aarav Sharma" },
    institute: { name: "Saanvi Classes" },
  });
  assert.match(reply, /re-enabled/i);
  assert.match(reply, /Aarav Sharma/);
});

test("resolveReportSecret requires dedicated REPORT_CARD_SECRET and never reuses SUPABASE_SERVICE_ROLE_KEY", () => {
  assert.equal(
    resolveReportSecret({ SUPABASE_SERVICE_ROLE_KEY: "super-secret-db-key" }),
    ""
  );
  assert.equal(
    resolveReportSecret({
      REPORT_CARD_SECRET: "dedicated-report-secret",
      SUPABASE_SERVICE_ROLE_KEY: "super-secret-db-key",
    }),
    "dedicated-report-secret"
  );
});

test("getClientIp prefers x-vercel-forwarded-for over x-forwarded-for", () => {
  const req = {
    headers: {
      get: (name) =>
        name === "x-vercel-forwarded-for"
          ? "198.51.100.42"
          : name === "x-forwarded-for"
          ? "1.2.3.4"
          : null,
    },
  };
  assert.equal(getClientIp(req), "198.51.100.42");
});

test("checkDurableRateLimit uses consume_rate_limit RPC when available", async () => {
  const fakeAdmin = {
    rpc: async (name, args) => {
      assert.equal(name, "consume_rate_limit");
      assert.equal(args.p_key, "demo:ip:1.2.3.4");
      return {
        data: [{ allowed: false, current_count: 6, retry_after_seconds: 120 }],
        error: null,
      };
    },
  };
  const result = await checkDurableRateLimit(fakeAdmin, "demo:ip:1.2.3.4", 5, 3600000);
  assert.equal(result.allowed, false);
  assert.equal(result.durable, true);
  assert.equal(result.resetInMs, 120000);
});
