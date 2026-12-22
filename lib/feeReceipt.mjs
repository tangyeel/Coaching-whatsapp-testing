export const PAYMENT_MODE_OPTIONS = [
  { value: "cash", label: "Cash" },
  { value: "upi", label: "UPI" },
  { value: "bank_transfer", label: "Bank Transfer" },
  { value: "cheque", label: "Cheque" },
  { value: "online", label: "Online" },
];

const PAYMENT_MODE_LABELS = {
  cash: "Cash",
  upi: "UPI",
  bank_transfer: "Bank Transfer",
  cheque: "Cheque",
  online: "Online",
};

export function formatPaymentModeLabel(mode) {
  const key = String(mode || "cash").trim().toLowerCase();
  if (PAYMENT_MODE_LABELS[key]) return PAYMENT_MODE_LABELS[key];
  return key ? key.replace(/_/g, " ") : "Cash";
}

function cleanParam(value, fallback = " ") {
  const str = String(value ?? "").replace(/[\r\n\t]+/g, " ").trim();
  return str || fallback;
}

/**
 * Six ordered WhatsApp template parameters for `fee_paid`:
 * student_name, amount, payment_mode, payment_date, receipt_no, school_name
 */
export function buildFeeReceiptParams(data = {}, schoolName = "School") {
  return [
    { type: "text", text: cleanParam(data.student_name, "Student") },
    { type: "text", text: cleanParam(data.amount, "0") },
    { type: "text", text: cleanParam(formatPaymentModeLabel(data.payment_mode), "Cash") },
    { type: "text", text: cleanParam(data.payment_date, "Today") },
    { type: "text", text: cleanParam(data.receipt_no, "-") },
    { type: "text", text: cleanParam(schoolName, "School") },
  ];
}
