// Pure roster helpers shared by the Excel import modal and the students API,
// so a spreadsheet row is validated the same way on both sides.

export const ROSTER_TEMPLATE_HEADERS = [
  "Name",
  "Guardian Phone",
  "Roll No",
  "Guardian Name",
  "Batch",
  "Monthly Fee",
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

export function parseRupeeAmount(raw) {
  if (raw === null || raw === undefined || raw === "") return null;
  const cleaned = String(raw).replace(/[₹,\s]/g, "");
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.round(value * 100);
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
    pick(lower, ["name", "studentname", "fullname", "student"])
  ).trim();
  const phoneRaw = pick(lower, [
    "guardianphone",
    "phone",
    "whatsapp",
    "mobile",
    "parentphone",
    "guardianmobile",
    "contact",
    "number",
  ]);
  const phone = normalizeRosterPhone(phoneRaw);
  const roll = String(pick(lower, ["roll", "rollno", "rollnumber", "srno"])).trim();
  const guardian = String(
    pick(lower, ["guardian", "guardianname", "parent", "parentname", "fathername"])
  ).trim();
  const batchName = String(
    pick(lower, ["batch", "batchname", "class", "classname", "section"])
  ).trim();
  const monthlyFeePaise = parseRupeeAmount(
    pick(lower, ["monthlyfee", "fee", "fees", "tuitionfee", "monthlyfees"])
  );

  const issues = [];
  if (!name) issues.push("Missing student name");
  if (!phone) {
    issues.push(
      phoneRaw
        ? "Guardian phone is not a valid Indian mobile number"
        : "Missing guardian phone"
    );
  }

  return {
    rowNum,
    full_name: name,
    guardian_phone: phone,
    roll_no: roll || null,
    guardian_name: guardian || null,
    batch_name: batchName || null,
    monthly_fee_paise: monthlyFeePaise,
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
