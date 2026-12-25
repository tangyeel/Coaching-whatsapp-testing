/**
 * Natural language intent parser & automated response builder
 * for inbound parent WhatsApp replies (e.g. "BALANCE", "FEES", "ATTENDANCE", "REPORT", "HELP")
 */

import { formatDay } from "./whatsappAlerts.mjs";

export function parseIntent(text) {
  if (!text) return "help";
  const clean = text.trim().toUpperCase();

  if (/^(BAL|BALANCE|FEE|FEES|PENDING|DUE|AMOUNT)/i.test(clean)) {
    return "balance";
  }

  if (/^(ATT|ATTENDANCE|PRESENT|ABSENT|CLASS|CLASSES)/i.test(clean)) {
    return "attendance";
  }

  if (/^(PAID|RECEIPT|PAYMENT|RECIEPT)/i.test(clean)) {
    return "receipt";
  }

  if (/^(REPORT|MARKS|MARK|RESULT|RESULTS|SCORE|SCORES|MARKSHEET|MARK SHEET|PROGRESS)/i.test(clean)) {
    return "report";
  }

  if (/^(STOP|UNSUBSCRIBE|OPTOUT|OPT OUT|CANCEL ALERTS)/i.test(clean)) {
    return "optout";
  }

  if (/^(START|RESUME|UNSTOP|SUBSCRIBE|OPTIN|OPT IN)/i.test(clean)) {
    return "optin";
  }

  return "help";
}

function gradeFromPercent(percent) {
  if (percent >= 90) return "A+";
  if (percent >= 80) return "A";
  if (percent >= 70) return "B+";
  if (percent >= 60) return "B";
  if (percent >= 50) return "C";
  if (percent >= 40) return "D";
  return "E";
}

export function buildInboundReply({
  intent,
  student,
  institute,
  invoices = [],
  attendanceRecords = [],
  assessmentResults = [],
}) {
  const instituteName = institute?.name || "Coaching Institute";
  const studentName = student?.full_name || "Student";

  if (intent === "balance") {
    const unpaidInvoices = (invoices || []).filter((i) => i.status !== "paid");
    if (unpaidInvoices.length === 0) {
      return `Hello! All fee installments for *${studentName}* at ${instituteName} are fully cleared. No outstanding dues! Thank you.`;
    }

    const totalDuePaise = unpaidInvoices.reduce((acc, i) => acc + (i.amount_due - (i.amount_paid || 0)), 0);
    const totalDueRupees = (totalDuePaise / 100).toLocaleString("en-IN");
    const nextDue = unpaidInvoices[0]?.due_date || "Soon";

    return `*Fee Status for ${studentName}*\n\nOutstanding Balance: *₹${totalDueRupees}*\nEarliest Due Date: *${nextDue}*\nPending Invoices: ${unpaidInvoices.length}\n\nPlease contact ${instituteName} admin office for online payment or receipt queries.`;
  }

  if (intent === "attendance") {
    const total = attendanceRecords.length;
    if (total === 0) {
      return `*Attendance for ${studentName}*\n\nNo attendance records found for this current academic session yet at ${instituteName}.`;
    }

    const presentCount = attendanceRecords.filter((r) => r.status === "present").length;
    const pct = Math.round((presentCount / total) * 100);

    return `*Attendance Report for ${studentName}*\n\nAttended: *${presentCount}* of *${total}* classes\nAttendance Rate: *${pct}%*\n\nMaintained by ${instituteName}.`;
  }

  if (intent === "receipt") {
    const paidInvoices = (invoices || []).filter((i) => (i.amount_paid || 0) > 0);
    if (paidInvoices.length === 0) {
      return `No recent payment receipts found on file for *${studentName}*. Please check with ${instituteName} front desk.`;
    }

    const lastPaid = paidInvoices[0];
    const amountRupees = ((lastPaid.amount_paid || 0) / 100).toLocaleString("en-IN");

    return `*Last Payment Acknowledgment*\n\nStudent: ${studentName}\nInvoice: ${lastPaid.invoice_no}\nAmount Paid: *₹${amountRupees}*\nStatus: ${lastPaid.status.toUpperCase()}\n\nThank you for supporting ${instituteName}!`;
  }

  if (intent === "report") {
    const rows = (assessmentResults || []).filter((row) => {
      if (!row || !row.assessment) return false;
      const marks = Number(row.marks_obtained);
      const max = Number(row.assessment.max_marks);
      return Number.isFinite(marks) && marks >= 0 && Number.isFinite(max) && max > 0;
    });

    if (rows.length === 0) {
      return `*Marks Report for ${studentName}*\n\nNo test marks have been recorded yet at ${instituteName}.`;
    }

    const recent = rows.slice(0, 8);
    const lines = recent.map((row) => {
      const assessment = row.assessment;
      const obtained = Number(row.marks_obtained);
      const max = Number(assessment.max_marks);
      const percent = Math.round((obtained / max) * 100);
      const grade = row.grade ? row.grade : gradeFromPercent(percent);
      const datePart = assessment.date ? ` (${formatDay(assessment.date)})` : "";
      const subjectPart = assessment.subject ? ` - ${assessment.subject}` : "";
      return `• ${assessment.title}${subjectPart}${datePart}\n  ${obtained}/${max} = ${percent}% (Grade ${grade})`;
    });

    let totalObtained = 0;
    let totalMax = 0;
    recent.forEach((row) => {
      totalObtained += Number(row.marks_obtained);
      totalMax += Number(row.assessment.max_marks);
    });
    const overall = totalMax > 0 ? Math.round((totalObtained / totalMax) * 100) : 0;

    return `*Marks Report for ${studentName}*\n\n${lines.join("\n")}\n\nOverall across ${recent.length} test${recent.length === 1 ? "" : "s"}: *${overall}%*\n\nMaintained by ${instituteName}.`;
  }

  if (intent === "optout") {
    return `You have been opted out of automated WhatsApp alerts for *${studentName}* at ${instituteName}. No further automated alerts will be sent to this number. Reply *START* anytime to re-enable alerts, or contact ${institute?.contact_phone || "the institute office"} if needed.`;
  }

  if (intent === "optin") {
    return `Automated WhatsApp alerts for *${studentName}* at ${instituteName} have been re-enabled for this number. Reply *STOP* anytime to opt out again.`;
  }

  // Fallback: Help menu
  return `*Welcome to ${instituteName} Automated Desk*\n\nYou can reply with any of these keywords:\n\n• *FEES* - View outstanding fee balance\n• *ATTENDANCE* - Check current class attendance %\n• *PAID* - View recent payment receipt\n• *REPORT* - Get your report card as a PDF\n• *STOP* - Opt out of automated WhatsApp alerts\n• *HELP* - Display this help guide\n\nFor personal assistance, please call ${institute?.contact_phone || "the institute office"}.`;
}
