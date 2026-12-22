import test from "node:test";
import assert from "node:assert/strict";
import { deflateSync } from "node:zlib";

import { prepareReportCardLogo, resolveReportCardLogo } from "../lib/reportCardLogo.mjs";

import {
  buildReportCardUrl,
  resolvePublicBaseUrl,
  signReportToken,
  verifyReportToken,
} from "../lib/reportCardLink.mjs";
import { renderReportCardPdf } from "../lib/reportCardPdf.mjs";

const SECRET = "test-report-secret";
const NOW = 1800000000;

test("report token round trips and rejects tampering and expiry", () => {
  const token = signReportToken(
    { studentId: "11111111-1111-1111-1111-111111111111", instituteId: "22222222-2222-2222-2222-222222222222", expiresAt: NOW + 60 },
    SECRET
  );
  assert.ok(token);

  const ok = verifyReportToken(token, SECRET, NOW);
  assert.equal(ok.ok, true);
  assert.equal(ok.studentId, "11111111-1111-1111-1111-111111111111");
  assert.equal(ok.instituteId, "22222222-2222-2222-2222-222222222222");

  const tampered = `${token.slice(0, -1)}${token.endsWith("A") ? "B" : "A"}`;
  assert.equal(verifyReportToken(tampered, SECRET, NOW).ok, false);
  assert.equal(verifyReportToken(token, "other-secret", NOW).ok, false);

  const expired = verifyReportToken(token, SECRET, NOW + 61);
  assert.equal(expired.ok, false);
  assert.equal(expired.reason, "expired");
});

test("report links use the public origin and reject localhost", () => {
  assert.equal(
    resolvePublicBaseUrl({ NEXT_PUBLIC_APP_URL: "https://portal.example.com/" }, "http://localhost:3000/x"),
    "https://portal.example.com"
  );
  assert.equal(
    resolvePublicBaseUrl({}, "http://127.0.0.1:3000/api/whatsapp/webhook"),
    ""
  );
  assert.equal(
    resolvePublicBaseUrl({ VERCEL_URL: "school.vercel.app" }, ""),
    "https://school.vercel.app"
  );

  const url = buildReportCardUrl({
    baseUrl: "https://portal.example.com",
    studentId: "11111111-1111-1111-1111-111111111111",
    instituteId: "22222222-2222-2222-2222-222222222222",
    secret: SECRET,
    nowSeconds: NOW,
  });
  assert.match(url, /^https:\/\/portal\.example\.com\/api\/report-card\//);
  assert.equal(buildReportCardUrl({ baseUrl: "", studentId: "a", instituteId: "b", secret: SECRET }), null);
});

test("report card PDF is a valid single page with the student and marks", () => {
  const pdf = renderReportCardPdf({
    institute: {
      name: "Saanvi Classes",
      address: "MG Road, Indore",
      contact_phone: "9876543210",
      banner_color: "#21CF44",
    },
    student: {
      full_name: "Aarav (Sharma)",
      roll_no: "101",
      guardian_name: "Rakesh Sharma",
      guardian_phone: "919876543210",
      batch_name: "Class 10 Morning",
    },
    attendance: { present: 18, active: 20, holidays: 2 },
    results: [
      {
        marks_obtained: 42,
        grade: null,
        assessment: { title: "Physics Unit 3", subject: "Physics", max_marks: 50, date: "2026-11-20" },
      },
      {
        marks_obtained: 75,
        grade: "A",
        assessment: { title: "Maths Test 1", subject: "Maths", max_marks: 100, date: "2026-11-10" },
      },
    ],
    issuedAt: "2026-12-21T10:00:00.000Z",
  });

  assert.ok(Buffer.isBuffer(pdf));
  const text = pdf.toString("latin1");
  assert.ok(text.startsWith("%PDF-1.4"));
  assert.match(text, /\/Type \/Page /);
  assert.match(text, /\/BaseFont \/Helvetica-Bold/);
  assert.match(text, /Saanvi Classes/);
  assert.match(text, /Aarav \\\(Sharma\\\)/);
  assert.match(text, /Physics Unit 3/);
  assert.match(text, /42/);
  assert.match(text, /90%/);

  const startxref = text.match(/startxref\n(\d+)\n%%EOF/);
  assert.ok(startxref);
  const xrefAt = Number(startxref[1]);
  assert.equal(pdf.slice(xrefAt, xrefAt + 4).toString("latin1"), "xref");
});

function makeTestPng(width, height, pixels, colorType = 6) {
  const channels = colorType === 6 ? 4 : 3;
  const rows = [];
  for (let y = 0; y < height; y += 1) {
    rows.push(Buffer.from([0]));
    for (let x = 0; x < width; x += 1) {
      const base = (y * width + x) * channels;
      rows.push(Buffer.from(pixels.slice(base, base + channels)));
    }
  }
  const idat = deflateSync(Buffer.concat(rows));
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    return Buffer.concat([len, Buffer.from(type, "ascii"), data, Buffer.alloc(4)]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = colorType;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

test("report card PDF embeds the uploaded PNG logo with alpha mask", async () => {
  const png = makeTestPng(2, 2, [
    255, 0, 0, 255,
    0, 255, 0, 128,
    0, 0, 255, 0,
    255, 255, 255, 255,
  ]);
  const dataUri = `data:image/png;base64,${png.toString("base64")}`;
  const logo = await resolveReportCardLogo(dataUri, {});
  assert.ok(logo);
  assert.equal(logo.type, "png");
  assert.equal(logo.width, 2);
  assert.ok(logo.smask);

  const pdf = renderReportCardPdf({
    institute: { name: "Logo Academy", logo },
    student: { full_name: "Diya" },
    attendance: { present: 0, active: 0, holidays: 0 },
    results: [],
  });
  const text = pdf.toString("latin1");
  assert.match(text, /\/XObject << \/Im1 7 0 R >>/);
  assert.match(text, /\/Subtype \/Image \/Width 2 \/Height 2 \/ColorSpace \/DeviceRGB/);
  assert.match(text, /\/SMask 8 0 R/);
  assert.match(text, /\/Im1 Do Q/);
  assert.match(text, /Logo Academy/);
  assert.match(text, /startxref\n\d+\n%%EOF/);
});

test("report card logo accepts JPEG and rejects unsafe URLs", async () => {
  const sof = Buffer.from([
    0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x20, 0x00, 0x40, 0x03,
    0x01, 0x11, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01,
  ]);
  const jpeg = Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    sof,
    Buffer.from([0xff, 0xd9]),
  ]);
  const logo = prepareReportCardLogo(jpeg, "image/jpeg");
  assert.ok(logo);
  assert.equal(logo.type, "jpeg");
  assert.equal(logo.width, 64);
  assert.equal(logo.height, 32);

  const pdf = renderReportCardPdf({
    institute: { name: "JPEG Academy", logo },
    student: { full_name: "Diya" },
    attendance: { present: 0, active: 0, holidays: 0 },
    results: [],
  });
  const text = pdf.toString("latin1");
  assert.match(text, /\/Filter \/DCTDecode/);
  assert.doesNotMatch(text, /\/SMask/);

  let fetchCalled = false;
  const fetchImpl = async () => {
    fetchCalled = true;
    return { ok: true, headers: { get: () => "image/jpeg" }, arrayBuffer: async () => jpeg };
  };
  assert.equal(
    await resolveReportCardLogo("https://evil.example.com/logo.png", {
      fetchImpl,
      supabaseUrl: "https://project.supabase.co",
    }),
    null
  );
  assert.equal(fetchCalled, false);

  const remote = await resolveReportCardLogo(
    "https://project.supabase.co/storage/v1/object/public/institute-assets/logo.jpg",
    { fetchImpl, supabaseUrl: "https://project.supabase.co" }
  );
  assert.ok(remote);
  assert.equal(fetchCalled, true);
});

test("report card PDF keeps one page and notes hidden older tests", () => {
  const results = Array.from({ length: 40 }, (_, i) => ({
    marks_obtained: 40,
    grade: "A",
    assessment: {
      title: `Weekly Test ${i + 1}`,
      subject: "Maths",
      max_marks: 50,
      date: `2026-11-${String((i % 28) + 1).padStart(2, "0")}`,
    },
  }));

  const pdf = renderReportCardPdf({
    institute: { name: "Institute" },
    student: { full_name: "Diya" },
    attendance: { present: 0, active: 0, holidays: 0 },
    results,
  });
  const text = pdf.toString("latin1");
  assert.match(text, /Showing latest \d+ of 40 assessments\./);
  assert.match(text, /\/Count 1/);
});
