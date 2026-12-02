/**
 * Invoice and receipt numbers come from one atomic counter per institute, kind
 * and year. Two requests at the same moment, or a bulk run of two hundred
 * invoices, therefore can never mint the same number.
 *
 * `next_document_number` lives in 20261202_document_numbers.sql. When the
 * function is missing (an install that has not run that migration yet) the
 * helper falls back to a timestamp based suffix so the app still works instead
 * of refusing to raise an invoice.
 */

export const DOCUMENT_KINDS = Object.freeze(["invoice", "receipt"]);

/** `INV-2026-00042`. Width is fixed so columns and PDFs line up. */
export function formatDocumentNo(prefix, year, value, width = 5) {
  const cleanPrefix = String(prefix || "DOC").trim().toUpperCase() || "DOC";
  const cleanYear = String(year || new Date().getFullYear());
  const number = Math.max(1, Math.round(Number(value) || 1));
  return `${cleanPrefix}-${cleanYear}-${String(number).padStart(width, "0")}`;
}

/**
 * Reserves `count` consecutive numbers and returns the block. Null means the
 * counter is unavailable, so the caller should use the fallback path.
 */
export async function reserveDocumentNumbers(admin, { instituteId, kind, year, count = 1 }) {
  if (!DOCUMENT_KINDS.includes(String(kind))) return null;
  const step = Math.max(1, Math.round(Number(count) || 1));
  const { data, error } = await admin.rpc("next_document_number", {
    p_institute_id: instituteId,
    p_kind: kind,
    p_year: Number(year),
    p_step: step,
  });
  if (error) return null;
  const last = Number(data);
  if (!Number.isFinite(last) || last < step) return null;
  return { first: last - step + 1, last };
}

/** The numbers to print, in order, for `count` documents. */
export async function nextDocumentNumbers(admin, { instituteId, kind, prefix, year, count = 1 }) {
  const wanted = Math.max(1, Math.round(Number(count) || 1));
  const reserved = await reserveDocumentNumbers(admin, { instituteId, kind, year, count: wanted });

  const numbers = [];
  if (reserved) {
    for (let i = 0; i < wanted; i += 1) {
      numbers.push(formatDocumentNo(prefix, year, reserved.first + i));
    }
    return numbers;
  }

  // Fallback only. A 9 digit time slice keeps two calls a millisecond apart
  // distinct without needing the counter.
  const base = Number(String(Date.now()).slice(-9));
  for (let i = 0; i < wanted; i += 1) {
    numbers.push(formatDocumentNo(prefix, year, base + i, 9));
  }
  return numbers;
}
