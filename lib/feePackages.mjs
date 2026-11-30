export const PACKAGE_PERIODS = [
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly (3 months)" },
  { value: "half_yearly", label: "Half-yearly (6 months)" },
  { value: "yearly", label: "Yearly" },
  { value: "one_time", label: "One time" },
];

export const PACKAGE_PERIOD_VALUES = PACKAGE_PERIODS.map((p) => p.value);

/** Compact labels for dropdowns and list rows, where the long form is too wide. */
export const PACKAGE_PERIOD_SHORT_LABELS = Object.freeze({
  monthly: "Monthly",
  quarterly: "Quarterly",
  half_yearly: "Half-yearly",
  yearly: "Yearly",
  one_time: "One time",
});

export function isPackagePeriod(value) {
  return PACKAGE_PERIOD_VALUES.includes(String(value || ""));
}

/** GSTINs are 15 characters: 2 state digits, PAN, entity code, Z, checksum. */
export function normalizeGstin(value) {
  return String(value || "")
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "")
    .slice(0, 15);
}

export function isValidGstin(value) {
  const gstin = normalizeGstin(value);
  if (!gstin) return true;
  return /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/.test(gstin);
}

export function gstRateFor(institute) {
  const rate = Number(institute?.gst_rate_percent ?? 18);
  if (!Number.isFinite(rate) || rate <= 0) return 0;
  return Math.min(rate, 100);
}

export function gstDetailsFor(institute) {
  const gstin = normalizeGstin(institute?.gstin) || null;
  return { gstin, rate: gstin ? gstRateFor(institute) : 0 };
}

/**
 * A package price or a typed fee is the pre-tax figure. When the institute has
 * a GSTIN, tax is added on top and the invoice total carries it. Without a
 * GSTIN nothing is added and no tax line is ever printed.
 */
export function computeInvoiceTotals(basePaise, institute) {
  const subtotal = Math.max(0, Math.round(Number(basePaise) || 0));
  const { gstin, rate } = gstDetailsFor(institute);
  const gst = rate > 0 ? Math.round((subtotal * rate) / 100) : 0;
  return {
    subtotal,
    gst,
    rate: gst > 0 ? rate : 0,
    total: subtotal + gst,
    gstin,
  };
}

/**
 * Editing works on the invoice total, so the tax is split back out of it. This
 * keeps the receipt arithmetic exact after an amount correction.
 */
export function splitTotalWithGst(totalPaise, ratePercent) {
  const total = Math.max(0, Math.round(Number(totalPaise) || 0));
  const rate = Number(ratePercent) || 0;
  if (rate <= 0) return { subtotal: total, gst: 0 };
  const subtotal = Math.round((total * 100) / (100 + rate));
  return { subtotal, gst: total - subtotal };
}

/**
 * UI preview: the institute types rupees, the invoice carries paise. The tax
 * arithmetic itself lives in computeInvoiceTotals so screens and routes can
 * never disagree about a total.
 */
export function gstPreviewFromRupees(rupees, institute) {
  const paise = Math.max(0, Math.round((Number(rupees) || 0) * 100));
  const { subtotal, gst, total } = computeInvoiceTotals(paise, institute);
  return { subtotal, gst, total };
}

export function packageAmountPaise(value) {
  if (Number.isInteger(value) && value > 0) return value;
  const rupees = Number(value);
  if (!Number.isFinite(rupees) || rupees <= 0) return null;
  return Math.round(rupees * 100);
}
