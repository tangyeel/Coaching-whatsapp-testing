// Pure roster helpers shared by the Excel import modal and the students API,
// so a spreadsheet row is validated the same way on both sides.

export const ROSTER_TEMPLATE_HEADERS = [
  "Name",
  "Guardian Phone",
  "Student Phone",
  "Roll No",
  "Guardian Name",
  "Batch",
  "Monthly Fee",
  "Email",
  "Enrollment Date",
];

function canonicalHeader(key) {
  return String(key || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/** Returns a 91XXXXXXXXXX number for a valid Indian mobile, else "". */
export function normalizeRosterPhone(raw) {
  if (raw === null || raw === undefined) return "";
  let digits = String(raw).replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) return `91${digits}`;
  if (digits.length === 12 && /^91[6-9]\d{9}$/.test(digits)) return digits;
  return "";
}

function pick(map, keys) {
  for (const key of keys) {
    const value = map[key];
    if (value !== undefined && value !== null && String(value).trim() !== "") {
      return value;
    }
  }
  return "";
}

function hasValue(value) {
  return value !== undefined && value !== null && String(value).trim() !== "";
}

function looksLikePhoneHeader(key) {
  return (
    /(phone|mobile|whatsapp|contact|cell)/.test(key) ||
    key === "number" ||
    key === "phoneno" ||
    key === "mobileno"
  );
}

function isStudentPhoneHeader(key) {
  return /(student|child|kid)/.test(key);
}

function isGuardianPhoneHeader(key) {
  return /(guardian|parent|father|mother|mom|dad)/.test(key);
}

function isEmailHeader(key) {
  return /email/.test(key) || key === "mail" || key === "mailid";
}

function parseRosterDate(raw) {
  if (!hasValue(raw)) return { value: null, present: false, valid: true };

  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) return { value: null, present: true, valid: false };
    return { value: raw.toISOString().slice(0, 10), present: true, valid: true };
  }

  // Excel stores dates as day counts from 30 December 1899.
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0 && raw < 100000) {
    const d = new Date(Math.round((raw - 25569) * 86400 * 1000));
    if (!Number.isNaN(d.getTime())) {
      return { value: d.toISOString().slice(0, 10), present: true, valid: true };
    }
  }

  const text = String(raw).trim();
  let match = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (match) return buildDate(match[1], match[2], match[3]);

  match = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (match) {
    let year = Number(match[3]);
    if (year < 100) year += 2000;
    return buildDate(year, match[2], match[1]);
  }

  const parsed = Date.parse(text);
  if (!Number.isNaN(parsed)) {
    return { value: new Date(parsed).toISOString().slice(0, 10), present: true, valid: true };
  }
  return { value: null, present: true, valid: false };
}

function buildDate(year, month, day) {
  const y = Number(year);
  const m = Number(month);
  const d = Number(day);
  if (y < 1900 || y > 2200 || m < 1 || m > 12 || d < 1 || d > 31) {
    return { value: null, present: true, valid: false };
  }
  const date = new Date(Date.UTC(y, m - 1, d));
  if (
    date.getUTCFullYear() !== y ||
    date.getUTCMonth() !== m - 1 ||
    date.getUTCDate() !== d
  ) {
    return { value: null, present: true, valid: false };
  }
  return { value: date.toISOString().slice(0, 10), present: true, valid: true };
}

export function parseRupeeAmount(raw) {
  if (raw === null || raw === undefined || raw === "") return null;
  const cleaned = String(raw).replace(/[₹,\s]/g, "");
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.round(value * 100);
}

/**
 * Picks the phone numbers out of a row. Column names can say Student,
 * Parent, Guardian, or nothing at all. A row with only one mobile column
 * uses that number as the guardian contact, so WhatsApp messages still work.
 */
function pickPhones(lower) {
  let student = "";
  let guardian = "";
  let generic = "";
  for (const [key, value] of Object.entries(lower)) {
    if (!looksLikePhoneHeader(key) || !hasValue(value)) continue;
    if (isStudentPhoneHeader(key)) {
      if (!student) student = value;
    } else if (isGuardianPhoneHeader(key)) {
      if (!guardian) guardian = value;
    } else if (!generic) {
      generic = value;
    }
  }
  return { student, guardian: guardian || generic };
}

function pickEmail(lower) {
  let preferred = "";
  let fallback = "";
  for (const [key, value] of Object.entries(lower)) {
    if (!isEmailHeader(key) || !hasValue(value)) continue;
    const text = String(value).trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) {
      return { value: text, present: true, valid: false };
    }
    if (isStudentPhoneHeader(key) || !isGuardianPhoneHeader(key)) {
      if (!preferred) preferred = text.toLowerCase();
    } else if (!fallback) {
      fallback = text.toLowerCase();
    }
  }
  if (preferred) return { value: preferred, present: true, valid: true };
  if (fallback) return { value: fallback, present: true, valid: true };
  return { value: null, present: false, valid: true };
}

/**
 * Maps one spreadsheet row (any header casing/aliases) into a student record
 * plus a list of human-readable problems.
 */
export function mapRosterRow(raw, rowNum = null) {
  const lower = {};
  Object.keys(raw || {}).forEach((key) => {
    const value = raw[key];
    if (value === undefined) return;
    lower[canonicalHeader(key)] = value;
  });

  const name = String(
    pick(lower, [
      "name",
      "studentname",
      "fullname",
      "student",
      "nameofstudent",
      "studentsname",
      "candidate",
    ])
  ).trim();
  const phones = pickPhones(lower);
  const guardianPhoneRaw = phones.guardian || phones.student;
  const guardianPhone = normalizeRosterPhone(guardianPhoneRaw);
  const studentPhone = normalizeRosterPhone(phones.student);
  const roll = String(
    pick(lower, [
      "roll",
      "rollno",
      "rollnum",
      "rollnumber",
      "studentrollno",
      "studentroll",
      "srno",
      "serialno",
    ])
  ).trim();
  const guardian = String(
    pick(lower, [
      "guardian",
      "guardianname",
      "parent",
      "parentname",
      "fathername",
      "fathersname",
      "mothername",
      "mothersname",
    ])
  ).trim();
  const batchName = String(
    pick(lower, [
      "batch",
      "batchname",
      "class",
      "classname",
      "section",
      "grade",
      "std",
      "standard",
      "course",
    ])
  ).trim();
  const monthlyFeePaise = parseRupeeAmount(
    pick(lower, [
      "monthlyfee",
      "monthlyfeeinr",
      "monthlyfees",
      "fee",
      "fees",
      "feeamount",
      "monthlyamount",
      "tuitionfee",
    ])
  );
  const email = pickEmail(lower);
  const enrollmentRaw = pick(lower, [
    "enrollmentdate",
    "dateofadmission",
    "admissiondate",
    "joiningdate",
    "dateofjoining",
    "enrolledon",
    "admission",
  ]);
  const enrollment = parseRosterDate(enrollmentRaw);

  const issues = [];
  if (!name) issues.push("Missing student name");
  if (!guardianPhone) {
    issues.push(
      guardianPhoneRaw
        ? "Guardian phone is not a valid Indian mobile number"
        : "Missing guardian phone"
    );
  }
  if (phones.student && !studentPhone) {
    issues.push("Student phone is not a valid Indian mobile number");
  }
  if (!email.valid) issues.push("Email is not valid");
  if (!enrollment.valid) issues.push("Enrollment date is not a valid date");

  return {
    rowNum,
    full_name: name,
    guardian_phone: guardianPhone,
    student_phone: studentPhone || null,
    roll_no: roll || null,
    guardian_name: guardian || null,
    batch_name: batchName || null,
    monthly_fee_paise: monthlyFeePaise,
    email: email.value,
    enrollment_date: enrollment.value,
    issues,
    is_valid: issues.length === 0,
  };
}

export function rosterRowKey(row) {
  return `${String(row.full_name || "").trim().toLowerCase()}|${row.guardian_phone || ""}`;
}

/** Flags repeated (name + phone) pairs inside a single file so they import once. */
export function markRosterDuplicates(rows) {
  const seen = new Map();
  return rows.map((row) => {
    if (!row.full_name || !row.guardian_phone) {
      return { ...row, duplicate_in_file: false, duplicate_of_row: null };
    }
    const key = rosterRowKey(row);
    if (seen.has(key)) {
      return { ...row, duplicate_in_file: true, duplicate_of_row: seen.get(key) };
    }
    seen.set(key, row.rowNum);
    return { ...row, duplicate_in_file: false, duplicate_of_row: null };
  });
}
