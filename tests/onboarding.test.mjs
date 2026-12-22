import test from "node:test";
import assert from "node:assert/strict";

import { computeTrialState, trialEndTimestamp, trialWriteBlock } from "../lib/trial.mjs";
import {
  currentAcademicYear,
  isValidAcademicYear,
  nextAcademicYear,
} from "../lib/academicYear.mjs";
import { checkBatchCapacity, checkStudentCapacity } from "../lib/planLimits.mjs";
import {
  mapRosterRow,
  markRosterDuplicates,
  normalizeRosterPhone,
} from "../lib/studentRoster.mjs";

const NOW = new Date("2026-11-29T10:00:00.000Z");

test("a manual trial reports days left", () => {
  const state = computeTrialState(
    { trial_ends_at: "2026-12-03T10:00:00.000Z" },
    NOW
  );
  assert.equal(state.isTrial, true);
  assert.equal(state.expired, false);
  assert.equal(state.daysLeft, 4);
  assert.equal(state.endsOn, "2026-12-03");
});

test("trial expiry blocks writes and paid institutes are never blocked", () => {
  const expired = computeTrialState(
    { trial_ends_at: "2026-11-28T10:00:00.000Z" },
    NOW
  );
  assert.equal(expired.expired, true);
  assert.equal(expired.daysLeft, 0);

  const block = trialWriteBlock({ trial_ends_at: "2026-11-28T10:00:00.000Z" }, NOW);
  assert.equal(block.code, "TRIAL_EXPIRED");
  assert.match(block.error, /2026-11-28/);

  assert.equal(trialWriteBlock({ trial_ends_at: null }, NOW), null);
});

test("academic year follows the April boundary and rolls forward", () => {
  assert.equal(
    currentAcademicYear(new Date("2026-02-15T00:00:00.000Z")),
    "2025-2026"
  );
  assert.equal(
    currentAcademicYear(new Date("2026-04-02T00:00:00.000Z")),
    "2026-2027"
  );
  assert.equal(nextAcademicYear("2026-2027", NOW), "2027-2028");
  assert.equal(nextAcademicYear("", NOW), "2027-2028");
  assert.equal(isValidAcademicYear("2027-2028"), true);
  assert.equal(isValidAcademicYear("2027"), false);
  assert.equal(isValidAcademicYear("2027-2030"), false);
  assert.equal(isValidAcademicYear("2027-2027"), false);
});

test("a date-only trial end runs to the end of that IST day", () => {
  const stamp = trialEndTimestamp("2026-12-30");
  assert.equal(stamp, "2026-12-30T23:59:59.999+05:30");

  const state = computeTrialState({ trial_ends_at: stamp }, NOW);
  assert.equal(state.expired, false);
  assert.equal(state.endsOn, "2026-12-30");

  // 23:59 IST on the 30th is still inside the trial, 00:00 IST on the 31st is not.
  assert.equal(
    computeTrialState({ trial_ends_at: stamp }, new Date("2026-12-30T18:29:00.000Z")).expired,
    false
  );
  assert.equal(
    computeTrialState({ trial_ends_at: stamp }, new Date("2026-12-30T18:30:00.000Z")).expired,
    true
  );

  assert.equal(trialEndTimestamp(null), null);
  assert.equal(trialEndTimestamp("2026-12-30T10:00:00.000Z"), "2026-12-30T10:00:00.000Z");
});

test("plan capacity stops roster growth past the tier limit", () => {
  const ok = checkStudentCapacity({ planTier: "starter", currentCount: 98, adding: 2 });
  assert.equal(ok.allowed, true);
  assert.equal(ok.remaining, 2);

  const blocked = checkStudentCapacity({ planTier: "starter", currentCount: 99, adding: 5 });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.code, "PLAN_LIMIT");
  assert.match(blocked.error, /100 students/);

  const proFits = checkStudentCapacity({ planTier: "pro", currentCount: 990, adding: 10 });
  assert.equal(proFits.allowed, true);
  assert.equal(proFits.limit, 1000);

  const proFull = checkStudentCapacity({ planTier: "pro", currentCount: 995, adding: 10 });
  assert.equal(proFull.allowed, false);
  assert.equal(proFull.code, "PLAN_LIMIT");

  const unlimitedBatches = checkBatchCapacity({ planTier: "pro", currentCount: 50, adding: 1 });
  assert.equal(unlimitedBatches.allowed, true);
  assert.equal(unlimitedBatches.limit, null);

  assert.equal(
    checkBatchCapacity({ planTier: "starter", currentCount: 5, adding: 1 }).allowed,
    false
  );
});

test("roster phone normalisation accepts common Indian formats only", () => {
  assert.equal(normalizeRosterPhone("98765 43210"), "919876543210");
  assert.equal(normalizeRosterPhone("+91 98765-43210"), "919876543210");
  assert.equal(normalizeRosterPhone("09876543210"), "919876543210");
  assert.equal(normalizeRosterPhone("12345"), "");
  assert.equal(normalizeRosterPhone("1234567890"), "");
});

test("roster rows map aliases, fee and batch, and explain problems", () => {
  const row = mapRosterRow(
    {
      "Student Name": "Aarav Sharma",
      WhatsApp: "+91 98765 43210",
      "Roll No": "101",
      Parent: "Rakesh Sharma",
      Class: "Class 10 Morning",
      "Monthly Fee": "₹2,500",
    },
    2
  );
  assert.deepEqual(row.issues, []);
  assert.equal(row.guardian_phone, "919876543210");
  assert.equal(row.batch_name, "Class 10 Morning");
  assert.equal(row.monthly_fee_paise, 250000);
  assert.equal(row.roll_no, "101");

  const bad = mapRosterRow({ Name: "Diya", Phone: "12345" }, 3);
  assert.equal(bad.is_valid, false);
  assert.match(bad.issues[0], /valid Indian mobile/);

  const nameless = mapRosterRow({ Phone: "9876543210" }, 4);
  assert.match(nameless.issues.join(" "), /Missing student name/);
});

test("roster rows read student phone, email, date and loose header names", () => {
  const row = mapRosterRow(
    {
      "Student Name": "Aarav Sharma",
      "Parent Contact No": "09876543210",
      "Student Mobile": "98111 11111",
      "Roll Number": "R-101",
      "Father's Name": "Rakesh Sharma",
      "Grade": "Class 10",
      "Monthly Fee (INR)": "2,500",
      "Student Email": "AARAV@Example.com",
      "Date of Admission": "01/04/2026",
    },
    5
  );
  assert.deepEqual(row.issues, []);
  assert.equal(row.full_name, "Aarav Sharma");
  assert.equal(row.guardian_phone, "919876543210");
  assert.equal(row.student_phone, "919811111111");
  assert.equal(row.roll_no, "R-101");
  assert.equal(row.guardian_name, "Rakesh Sharma");
  assert.equal(row.batch_name, "Class 10");
  assert.equal(row.monthly_fee_paise, 250000);
  assert.equal(row.email, "aarav@example.com");
  assert.equal(row.enrollment_date, "2026-04-01");
});

test("a single Mobile Number column can stand in for the guardian phone", () => {
  const row = mapRosterRow(
    { Name: "Diya", "Mobile Number": "+91 98765 43210", Country: "India" },
    1
  );
  assert.deepEqual(row.issues, []);
  assert.equal(row.guardian_phone, "919876543210");
  assert.equal(row.student_phone, null);
});

test("bad student phone, email or date mark the row for a fix", () => {
  const row = mapRosterRow(
    {
      Name: "Diya",
      "Guardian Phone": "9876543210",
      "Student Phone": "12345",
      Email: "not-an-email",
      "Enrollment Date": "31/02/2026",
    },
    2
  );
  assert.equal(row.is_valid, false);
  assert.match(row.issues.join(" "), /Student phone/);
  assert.match(row.issues.join(" "), /Email/);
  assert.match(row.issues.join(" "), /Enrollment date/);
});

test("duplicate rows inside one file are flagged once per pair", () => {
  const rows = markRosterDuplicates([
    mapRosterRow({ Name: "Aarav", Phone: "9876543210" }, 1),
    mapRosterRow({ Name: "Aarav", Phone: "9876543210" }, 2),
    mapRosterRow({ Name: "Diya", Phone: "9876543210" }, 3),
  ]);
  assert.equal(rows[0].duplicate_in_file, false);
  assert.equal(rows[1].duplicate_in_file, true);
  assert.equal(rows[1].duplicate_of_row, 1);
  // Same guardian, different child: a sibling, not a duplicate.
  assert.equal(rows[2].duplicate_in_file, false);
});
