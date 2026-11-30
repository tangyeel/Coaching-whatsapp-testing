import test from "node:test";
import assert from "node:assert/strict";

import {
  buildAttendanceRecipients,
  buildFeeRecipients,
  buildMarksRecipients,
  formatDay,
  isOverdueForNudge,
  needsFeeNotice,
  splitFeeQueue,
} from "../lib/whatsappAlerts.mjs";

const students = [
  { id: "s1", full_name: "Aarav Sharma", guardian_name: "Rakesh Sharma", guardian_phone: "9876543210" },
  { id: "s2", full_name: "Meera Sharma", guardian_name: "Rakesh Sharma", guardian_phone: "9876543210" },
];

test("attendance recipients are absentees only", () => {
  const records = [
    { student_id: "s1", status: "absent", student: students[0] },
    { student_id: "s2", status: "present", student: students[1] },
  ];

  const recipients = buildAttendanceRecipients({
    records,
    batchName: "Class 10 A",
    date: "2026-11-26",
  });

  assert.equal(recipients.length, 1);
  assert.equal(recipients[0].student_name, "Aarav Sharma");
  assert.equal(recipients[0].batch_name, "Class 10 A");
  assert.equal(recipients[0].attendance_date, "26 Nov 2026");
});

test("a present record cannot become an alert even when passed twice", () => {
  const records = [{ student_id: "s2", status: "present", student: students[1] }];
  assert.deepEqual(buildAttendanceRecipients({ records, batchName: "B", date: "2026-11-26" }), []);
});

test("marks produce one recipient per scored student", () => {
  const assessment = { id: "a1", title: "Physics Unit 3", max_marks: 50, date: "2026-11-20" };
  const results = [
    { student_id: "s1", marks_obtained: 42, student: students[0] },
    { student_id: "s2", marks_obtained: 0, student: students[1] },
  ];

  const recipients = buildMarksRecipients({ results, assessment });

  assert.equal(recipients.length, 2);
  assert.equal(recipients[0].test_name, "Physics Unit 3");
  assert.equal(recipients[0].max_marks, 50);
  assert.equal(recipients[1].marks_obtained, 0);
  assert.equal(recipients[0].test_date, "20 Nov 2026");
});

test("marks without a student join are skipped", () => {  const assessment = { id: "a1", title: "Test", max_marks: 100, date: "2026-11-20" };
  const recipients = buildMarksRecipients({ results: [{ student_id: "s1", marks_obtained: 10 }], assessment });
  assert.deepEqual(recipients, []);
});

test("an already-alerted student is skipped without hiding the rest of the class", () => {
  const records = [
    { student_id: "s1", status: "absent", alert_sent_at: "2026-11-26T10:00:00Z", student: students[0] },
    { student_id: "s2", status: "absent", alert_sent_at: null, student: students[1] },
  ];

  const pending = buildAttendanceRecipients({ records, batchName: "B", date: "2026-11-26" });
  assert.deepEqual(pending.map((r) => r.ref), ["s2"]);

  const resent = buildAttendanceRecipients({ records, batchName: "B", date: "2026-11-26", resend: true });
  assert.deepEqual(resent.map((r) => r.ref), ["s1", "s2"]);
});

test("a second marks save only reaches the students still pending", () => {
  const assessment = { id: "a1", title: "Unit 4", max_marks: 100, date: "2026-11-20" };
  const results = [
    { student_id: "s1", marks_obtained: 40, marks_sent_at: "2026-11-20T10:00:00Z", student: students[0] },
    { student_id: "s2", marks_obtained: 60, marks_sent_at: null, student: students[1] },
  ];

  const pending = buildMarksRecipients({ results, assessment });
  assert.deepEqual(pending.map((r) => r.ref), ["s2"]);

  const resent = buildMarksRecipients({ results, assessment, resend: true });
  assert.deepEqual(resent.map((r) => r.ref), ["s1", "s2"]);
});

test("fee recipients carry the balance, not the invoice total", () => {
  const invoices = [
    {
      id: "i1",
      invoice_no: "INV-1",
      amount_due: 500000,
      amount_paid: 100000,
      due_date: "2026-12-10",
      status: "partial",
      student: students[0],
    },
    {
      id: "i2",
      invoice_no: "INV-2",
      amount_due: 500000,
      amount_paid: 500000,
      due_date: "2026-12-10",
      status: "paid",
      student: students[1],
    },
  ];

  const recipients = buildFeeRecipients({ invoices });

  assert.equal(recipients.length, 1);
  assert.equal(recipients[0].invoice_no, "INV-1");
  assert.match(recipients[0].amount_due, /4,000/);
  assert.equal(recipients[0].due_date, "10 Dec 2026");
  assert.equal(recipients[0].guardian_name, "Rakesh Sharma");
});

test("one due notice per invoice", () => {
  assert.equal(needsFeeNotice({ status: "unpaid", notice_sent_at: null }), true);
  assert.equal(needsFeeNotice({ status: "partial", notice_sent_at: null }), true);
  assert.equal(needsFeeNotice({ status: "unpaid", notice_sent_at: "2026-11-01T00:00:00Z" }), false);
  assert.equal(needsFeeNotice({ status: "paid", notice_sent_at: null }), false);
});

test("the overdue nudge starts on day seven and only fires once", () => {
  const base = { due_date: "2026-11-01", status: "unpaid", overdue_nudge_sent_at: null };

  assert.equal(isOverdueForNudge(base, "2026-11-07"), false, "day six is too early");
  assert.equal(isOverdueForNudge(base, "2026-11-08"), true, "day seven is due");
  assert.equal(isOverdueForNudge({ ...base, overdue_nudge_sent_at: "2026-11-08T00:00:00Z" }, "2026-11-20"), false);
  assert.equal(isOverdueForNudge({ ...base, status: "paid" }, "2026-11-20"), false);
});

test("a queue that has not been noticed is noticed before it is nudged", () => {
  const { notices, nudges } = splitFeeQueue(
    [
      { id: "i1", status: "unpaid", due_date: "2026-11-01", notice_sent_at: null, overdue_nudge_sent_at: null },
      { id: "i2", status: "unpaid", due_date: "2026-11-01", notice_sent_at: "2026-11-01T00:00:00Z", overdue_nudge_sent_at: null },
    ],
    "2026-11-20"
  );

  assert.deepEqual(notices.map((i) => i.id), ["i1"]);
  assert.deepEqual(nudges.map((i) => i.id), ["i2"]);
});

test("dates format without timezone drift", () => {
  assert.equal(formatDay("2026-01-09"), "9 Jan 2026");
  assert.equal(formatDay("2026-12-31T18:30:00.000Z"), "31 Dec 2026");
  assert.equal(formatDay(null), "");
});
