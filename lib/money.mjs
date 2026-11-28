/**
 * Money formatting for paise-in, rupees-out storage.
 *
 * Kept in an .mjs module alongside the rest of lib so the pure logic can be
 * exercised by `node --test` without a bundler.
 */

/**
 * @param {number|string|null|undefined} amountInPaise stored amount in paise
 * @param {string} currency ISO currency code
 */
export function formatCurrency(amountInPaise, currency = "INR") {
  const paise = Number(amountInPaise);
  const rupees = Number.isFinite(paise) ? paise / 100 : 0;
  // Whole rupee amounts stay clean (₹1,499); a part-rupee amount shows both
  // decimal places so a receipt never reads ₹1,499.5.
  const hasPaise = Math.abs(rupees % 1) > 0.0000001;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    minimumFractionDigits: hasPaise ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(rupees);
}

/**
 * Parses an operator-typed rupee amount ("1,500", "₹1,500.50") into paise.
 * Returns null for anything that is not a finite number, so callers can reject
 * the input instead of silently recording a zero.
 */
export function parseRupeesToPaise(input) {
  if (input === null || input === undefined || input === "") return null;
  const cleaned = String(input).replace(/[^0-9.-]/g, "");
  if (!cleaned || cleaned === "-" || cleaned === ".") return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value)) return null;
  return Math.round(value * 100);
}
