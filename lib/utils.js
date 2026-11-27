import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amountInPaise, currency = "INR") {
  const amount = (Number(amountInPaise || 0) / 100).toFixed(2);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatDate(dateString) {
  if (!dateString) return "-";
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return dateString;
    const dd = String(date.getDate()).padStart(2, "0");
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const yyyy = date.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  } catch {
    return dateString;
  }
}

/**
 * Returns WCAG AA contrasting ink ("#0D1224" or "#FFFFFF") for any hex background color.
 */
export function getContrastInk(hex) {
  if (!hex || typeof hex !== "string") return "#FFFFFF";
  let clean = hex.trim().replace("#", "");
  if (clean.length === 3) {
    clean = clean
      .split("")
      .map((c) => c + c)
      .join("");
  }
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return "#FFFFFF";
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const toLinear = (c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const L = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return L > 0.179 ? "#0D1224" : "#FFFFFF";
}

export function normalizePhone(rawPhone) {
  if (!rawPhone) return "";
  let digits = String(rawPhone).replace(/\D/g, "");
  if (digits.length === 10) {
    digits = "91" + digits;
  } else if (digits.length === 12 && digits.startsWith("91")) {
    // Already normalized
  } else if (digits.startsWith("0") && digits.length === 11) {
    digits = "91" + digits.substring(1);
  }
  return digits;
}

export function calculateAttendancePercentage(presentCount, totalCount, holidayCount = 0) {
  const netActiveClasses = Math.max(0, (totalCount || 0) - (holidayCount || 0));
  if (netActiveClasses === 0) return 100; // No active classes yet
  return Math.min(100, Math.round(((presentCount || 0) / netActiveClasses) * 100));
}
