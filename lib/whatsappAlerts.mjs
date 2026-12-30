/**
 * Pure selection rules for the three Phase A alert streams.
 *
 * Nothing here touches Supabase or the network, so `node --test` can exercise
 * the rules that decide who gets a message. That matters more than it sounds:
 * every extra recipient is a billed utility message, and the whole point of
 * Phase A is that attendance never alerts a present student.
 */

import { formatCurrency } from "./money.mjs";

export const ATTENDANCE_ALERT_TEMPLATE = "attendance_absent";
export const MARKS_ALERT_TEMPLATE = "marks_update";
export const FEE_REMINDER_TEMPLATE = "fee_reminder";

/** Days a fee invoice must be past its due date before the single nudge. */
export const OVERDUE_NUDGE_DAYS = 7;
export const REMINDER_DESCRIPTION = `Invoice notice and one reminder after ${OVERDUE_NUDGE_DAYS} days overdue`;

const DAY_MS = 24 * 60 * 60 * 1000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Normalises a date or timestamp to "YYYY-MM-DD" without timezone drift. */
export function toDateOnly(value) {
  if (!value) return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return value.toISOString().slice(0, 10);
  }
  const text = String(value);
  return text.length >= 10 ? text.slice(0, 10) : text;
}

/** Formats a date as "26 Nov 2026" without pulling in a date library. */
export function formatDay(value) {
  const iso = toDateOnly(value);
  if (!iso) return "";
  const parts = iso.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return iso;
  const [year, month, day] = parts;
  return `${day} ${MONTHS[month - 1] || ""} ${year}`.trim();
}

function studentOf(row) {
  return row?.student || row || null;
}

/**
 * Absentees only, and only those whose own record has not been alerted yet.
 * A record is a candidate only when its status is exactly "absent"; present
 * records are dropped even if a caller passes them in. Each record carries its
 * own `alert_sent_at`, so one failed send never silences the rest of the class.
 */
export function buildAttendanceRecipients({ records = [], batchName = "Class", date, resend = false }) {
  const dayLabel = formatDay(date);
  return (records || [])
    .filter((record) => record && record.status === "absent")
    .filter((record) => resend || !record.alert_sent_at)
    .map((record) => {
      const student = studentOf(record);
      if (!student || !student.full_name) return null;
      return {
        ref: student.id || record.student_id,
        student_id: student.id || record.student_id || null,
        student_name: student.full_name,
        guardian_name: student.guardian_name || null,
        guardian_phone: student.guardian_phone || student.student_phone || null,
        batch_name: batchName || "Class",
        attendance_date: dayLabel,
      };
    })
    .filter(Boolean);
}

/**
 * One message per scored student, for every test. Results without a student
 * join are skipped rather than guessed at, and a result whose `marks_sent_at`
 * is already set is skipped too: a partial save or a timeout retries only the
 * students whose message never went out.
 */
export function buildMarksRecipients({ results = [], assessment, resend = false }) {
  if (!assessment) return [];
  return (results || [])
    .filter((row) => row && (resend || !row.marks_sent_at))
    .map((row) => {
      const student = studentOf(row);
      if (!student || !student.full_name) return null;
      const marks = Number(row.marks_obtained);
      if (!Number.isFinite(marks) || marks < 0) return null;
      return {
        ref: row.student_id || student.id,
        student_id: row.student_id || student.id || null,
        student_name: student.full_name,
        guardian_name: student.guardian_name || null,
        guardian_phone: student.guardian_phone || student.student_phone || null,
        test_name: assessment.title,
        max_marks: assessment.max_marks,
        marks_obtained: row.marks_obtained,
        test_date: formatDay(assessment.date),
      };
    })
    .filter(Boolean);
}

/** Fee reminders carry the outstanding balance, not the invoice total. */
export function buildFeeRecipients({ invoices = [] }) {
  return (invoices || [])
    .map((invoice) => {
      const student = studentOf(invoice);
      if (!student || !student.full_name) return null;
      const balance = Number(invoice.amount_due) - Number(invoice.amount_paid || 0);
      if (!Number.isFinite(balance) || balance <= 0) return null;
      return {
        ref: invoice.id,
        student_id: invoice.student_id || student.id || null,
        student_name: student.full_name,
        guardian_name: student.guardian_name || student.full_name,
        guardian_phone: student.guardian_phone || student.student_phone || null,
        invoice_no: invoice.invoice_no,
        amount_due: formatCurrency(balance),
        due_date: formatDay(invoice.due_date),
      };
    })
    .filter(Boolean);
}

/** True while an invoice has never had its one due notice. */
export function needsFeeNotice(invoice) {
  if (!invoice) return false;
  if (invoice.notice_sent_at) return false;
  return invoice.status === "unpaid" || invoice.status === "partial";
}

/**
 * True once, on or after the seventh day past the due date, for an invoice
 * that is still outstanding and has never been nudged.
 */
export function isOverdueForNudge(invoice, today, days = OVERDUE_NUDGE_DAYS) {
  if (!invoice || !invoice.due_date) return false;
  if (invoice.status !== "unpaid" && invoice.status !== "partial") return false;
  if (invoice.overdue_nudge_sent_at) return false;

  const due = Date.parse(`${toDateOnly(invoice.due_date)}T00:00:00Z`);
  const now = Date.parse(`${toDateOnly(today || new Date())}T00:00:00Z`);
  if (Number.isNaN(due) || Number.isNaN(now)) return false;

  return now - due >= days * DAY_MS;
}

/** Splits a queue of invoices into the notice pass and the single nudge pass. */
export function splitFeeQueue(invoices, today) {
  const notices = [];
  const nudges = [];
  for (const invoice of invoices || []) {
    if (needsFeeNotice(invoice)) notices.push(invoice);
    else if (isOverdueForNudge(invoice, today)) nudges.push(invoice);
  }
  return { notices, nudges };
}
