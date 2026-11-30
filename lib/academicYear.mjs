// Indian academic years run April to March and are stored as "2026-2027".

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function currentAcademicYear(now = new Date()) {
  // Academic years flip at midnight IST, not midnight UTC.
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const year = ist.getUTCMonth() >= 3 ? ist.getUTCFullYear() : ist.getUTCFullYear() - 1;
  return `${year}-${year + 1}`;
}

function startYearOf(label) {
  const match = String(label || "").match(/(\d{4})/);
  return match ? Number(match[1]) : null;
}

/**
 * Returns the academic year after `label`. If the label is missing or already
 * behind the current year, the next rollover starts from the current year.
 */
export function nextAcademicYear(label, now = new Date()) {
  const current = startYearOf(currentAcademicYear(now));
  const start = Math.max(startYearOf(label) ?? current, current);
  return `${start + 1}-${start + 2}`;
}

export function isValidAcademicYear(label) {
  const match = String(label || "").trim().match(/^(\d{4})-(\d{4})$/);
  if (!match) return false;
  return Number(match[2]) === Number(match[1]) + 1;
}
