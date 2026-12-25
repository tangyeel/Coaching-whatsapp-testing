import test from "node:test";
import assert from "node:assert/strict";

import { parseIntent, buildInboundReply } from "../lib/replyHandler.mjs";

const student = { id: "s1", full_name: "Aarav Sharma" };
const institute = { name: "Saanvi Classes", contact_phone: "9999999999" };

test("REPORT and MARKS keywords route to the marks report", () => {
  assert.equal(parseIntent("REPORT"), "report");
  assert.equal(parseIntent("marks"), "report");
  assert.equal(parseIntent("Result"), "report");
  assert.equal(parseIntent("scores"), "report");
  assert.equal(parseIntent("report card"), "report");
});

test("an existing keyword is not captured by the report keyword", () => {
  assert.equal(parseIntent("FEES"), "balance");
  assert.equal(parseIntent("ATTENDANCE"), "attendance");
  assert.equal(parseIntent("PAID"), "receipt");
});

test("report reply lists recent marks, percentage and grade", () => {
  const reply = buildInboundReply({
    intent: "report",
    student,
    institute,
    assessmentResults: [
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
  });

  assert.match(reply, /Marks Report for \*?Aarav Sharma\*?/);
  assert.match(reply, /Physics Unit 3/);
  assert.match(reply, /42\/50 = 84%/);
  assert.match(reply, /20 Nov 2026/);
  assert.match(reply, /75\/100 = 75% \(Grade A\)/);
  assert.match(reply, /Overall across 2 tests: \*78%\*/);
});

test("report reply is useful when no marks exist yet", () => {
  const reply = buildInboundReply({
    intent: "report",
    student,
    institute,
    assessmentResults: [],
  });
  assert.match(reply, /No test marks have been recorded yet/);
});

test("the help menu lists the REPORT keyword", () => {
  const reply = buildInboundReply({ intent: "help", student, institute });
  assert.match(reply, /\*REPORT\*/);
  assert.match(reply, /\*STOP\*/);
});

test("STOP and opt-out keywords route to optout and return an acknowledgment", () => {
  assert.equal(parseIntent("STOP"), "optout");
  assert.equal(parseIntent("unsubscribe"), "optout");
  assert.equal(parseIntent("opt out"), "optout");
  assert.equal(parseIntent("OPTOUT"), "optout");
  assert.equal(parseIntent("cancel alerts"), "optout");

  const reply = buildInboundReply({ intent: "optout", student, institute });
  assert.match(reply, /opted out/i);
  assert.match(reply, /Aarav Sharma/);
  assert.match(reply, /Saanvi Classes/);
  assert.match(reply, /9999999999/);
});
