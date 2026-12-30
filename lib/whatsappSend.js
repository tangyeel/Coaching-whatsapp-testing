import { assertRoster } from "@/lib/academicAccess.mjs";
/**
 * Server-side resolvers and dispatchers for the three Phase A alert streams.
 *
 * Recipients are always read from the database here, never from the request
 * body, so the rules hold whichever client calls:
 *   - attendance alerts go to absentees of a saved session, once per student
 *   - marks go out for every scored test, once per student
 *   - fee invoices get one due notice and one nudge seven days past due
 *
 * "Once" is a per-row stamp written after each send is accepted, never a stamp
 * on the whole batch: a partial save, a rejected number or a timeout skip must
 * leave the unreached families pending for the next pass.
 *
 * Everything dispatches through lib/whatsappDispatch.js, so provider choice,
 * quota reservation, the cost ledger and failure alerts stay in one place.
 */

import {
  ATTENDANCE_ALERT_TEMPLATE,
  FEE_REMINDER_TEMPLATE,
  MARKS_ALERT_TEMPLATE,
  buildAttendanceRecipients,
  buildFeeRecipients,
  buildMarksRecipients,
  isOverdueForNudge,
  needsFeeNotice,
} from "@/lib/whatsappAlerts.mjs";
import { dispatchTemplateBatch } from "@/lib/whatsappDispatch";

function failure(code, error) {
  return { ok: false, code, error };
}

/**
 * Stamps only the rows whose own message the provider accepted. Rows that were
 * skipped for time, failed, or had no usable phone stay NULL so a later pass
 * retries them without re-messaging the families already reached.
 */
async function stampNotified({ admin, table, field, scopeColumn, scopeValue, results }) {
  const refs = [
    ...new Set(
      (results || [])
        .filter((row) => row.success)
        .map((row) => row.ref)
        .filter(Boolean)
    ),
  ];
  if (refs.length === 0) return { stamped: 0, stampError: null };

  const { error } = await admin
    .from(table)
    .update({ [field]: new Date().toISOString() })
    .eq(scopeColumn, scopeValue)
    .in("student_id", refs);

  if (error) {
    console.error(`Alert stamp failed on ${table}.${field}: ${error.message}`);
    return { stamped: 0, stampError: error.message };
  }
  return { stamped: refs.length, stampError: null };
}

/* ------------------------------------------------------------------ */
/* Attendance: absentees of one saved session                          */
/* ------------------------------------------------------------------ */

export async function resolveAttendanceRecipients({ admin, institute, sessionId, batchId, date, resend = false }) {
  if (!institute?.id) return failure("INSTITUTE_NOT_FOUND", "Institute record not found");

  let query = admin
    .from("attendance_sessions")
    .select("id, batch_id, date, is_holiday, batches(name)")
    .eq("institute_id", institute.id);

  if (sessionId) {
    query = query.eq("id", sessionId);
  } else if (batchId && date) {
    query = query.eq("batch_id", batchId).eq("date", date);
  } else {
    return failure("SESSION_REQUIRED", "A session id, or a batch and date, is required.");
  }

  const { data: session, error } = await query.maybeSingle();
  if (error) return failure("LOOKUP_FAILED", error.message);
  if (!session) return failure("SESSION_NOT_FOUND", "Attendance session not found for this date.");
  if (session.is_holiday) return failure("HOLIDAY", "This date is marked as a holiday, so there are no absences to report.");

  const { data: records, error: recErr } = await admin
    .from("attendance_records")
    .select(
      "student_id, status, alert_sent_at, student:students(id, full_name, guardian_name, guardian_phone, student_phone)"
    )
    .eq("session_id", session.id)
    .eq("status", "absent");

  if (recErr) return failure("LOOKUP_FAILED", recErr.message);

  const absent = records || [];
  const access = await assertRoster(admin, institute.id, session.batch_id, absent.map(row => row.student_id));
  if (!access.ok) return { ...access, ok: false, code: "ROSTER_CHECK" };
  if (absent.length === 0) {
    return failure("NO_ABSENTEES", "No student is marked absent for this session, so no alerts were sent.");
  }

  if (!resend && absent.every((record) => record.alert_sent_at)) {
    return failure(
      "ALREADY_SENT",
      "Every absent student for this session has already been alerted. Nothing was sent again."
    );
  }

  const recipients = buildAttendanceRecipients({
    records: absent,
    batchName: session.batches?.name,
    date: session.date,
    resend,
  });

  return { ok: true, sessionId: session.id, recipients };
}

export async function dispatchAttendanceAlerts({
  admin,
  institute,
  sessionId,
  batchId,
  date,
  resend = false,
  createdBy = null,
  deadlineMs = null,
}) {
  const resolved = await resolveAttendanceRecipients({ admin, institute, sessionId, batchId, date, resend });
  if (!resolved.ok) return resolved;

  let stampedTotal = 0;
  let lastStampError = null;

  const result = await dispatchTemplateBatch({
    admin,
    institute,
    templateKey: ATTENDANCE_ALERT_TEMPLATE,
    source: { kind: "absence", id: resolved.sessionId, revision: resend ? crypto.randomUUID() : null },
    recipients: resolved.recipients,
    createdBy,
    deadlineMs,
    onChunkComplete: async (chunkResults) => {
      const stamp = await stampNotified({
        admin,
        table: "attendance_records",
        field: "alert_sent_at",
        scopeColumn: "session_id",
        scopeValue: resolved.sessionId,
        results: chunkResults,
      });
      stampedTotal += stamp.stamped;
      if (stamp.stampError) lastStampError = stamp.stampError;
    },
  });

  if (result.ok) {
    return {
      ...result,
      stamped: stampedTotal,
      stampError: lastStampError,
      sessionId: resolved.sessionId,
    };
  }

  return { ...result, sessionId: resolved.sessionId };
}

/* ------------------------------------------------------------------ */
/* Marks: every scored student on one assessment                       */
/* ------------------------------------------------------------------ */

export async function resolveMarksRecipients({ admin, institute, assessmentId, resend = false }) {
  if (!institute?.id) return failure("INSTITUTE_NOT_FOUND", "Institute record not found");
  if (!assessmentId) return failure("ASSESSMENT_REQUIRED", "An assessment id is required.");

  const { data: assessment, error } = await admin
    .from("assessments")
    .select("id, batch_id, title, subject, max_marks, date")
    .eq("id", assessmentId)
    .eq("institute_id", institute.id)
    .maybeSingle();

  if (error) return failure("LOOKUP_FAILED", error.message);
  if (!assessment) return failure("ASSESSMENT_NOT_FOUND", "Assessment not found for this institute.");

  const { data: results, error: resErr } = await admin
    .from("assessment_results")
    .select(
      "student_id, marks_obtained, marks_sent_at, student:students(id, full_name, guardian_name, guardian_phone, student_phone)"
    )
    .eq("assessment_id", assessment.id);

  if (resErr) return failure("LOOKUP_FAILED", resErr.message);

  const saved = results || [];
  const access = await assertRoster(admin, institute.id, assessment.batch_id, saved.map(row => row.student_id));
  if (!access.ok) return { ...access, ok: false, code: "ROSTER_CHECK" };
  if (saved.length === 0) {
    return failure("NO_RESULTS", "No marks have been saved for this assessment yet.");
  }

  if (!resend && saved.every((row) => row.marks_sent_at)) {
    return failure("ALREADY_SENT", "Every scored student has already received the marks for this test.");
  }

  const recipients = buildMarksRecipients({ results: saved, assessment, resend });
  return { ok: true, assessmentId: assessment.id, recipients };
}

export async function dispatchMarksAlerts({
  admin,
  institute,
  assessmentId,
  resend = false,
  createdBy = null,
  deadlineMs = null,
}) {
  const resolved = await resolveMarksRecipients({ admin, institute, assessmentId, resend });
  if (!resolved.ok) return resolved;

  let stampedTotal = 0;
  let lastStampError = null;

  const result = await dispatchTemplateBatch({
    admin,
    institute,
    templateKey: MARKS_ALERT_TEMPLATE,
    source: { kind: "marks", id: resolved.assessmentId, revision: resend ? crypto.randomUUID() : null },
    recipients: resolved.recipients,
    createdBy,
    deadlineMs,
    onChunkComplete: async (chunkResults) => {
      const stamp = await stampNotified({
        admin,
        table: "assessment_results",
        field: "marks_sent_at",
        scopeColumn: "assessment_id",
        scopeValue: resolved.assessmentId,
        results: chunkResults,
      });
      stampedTotal += stamp.stamped;
      if (stamp.stampError) lastStampError = stamp.stampError;
    },
  });

  if (result.ok) {
    return {
      ...result,
      stamped: stampedTotal,
      stampError: lastStampError,
      assessmentId: resolved.assessmentId,
    };
  }

  return { ...result, assessmentId: resolved.assessmentId };
}

/* ------------------------------------------------------------------ */
/* Fees: one due notice, one nudge at seven days overdue               */
/* ------------------------------------------------------------------ */

async function dispatchFeeBatch({
  admin,
  institute,
  invoices,
  stampField,
  createdBy = null,
  deadlineMs = null,
}) {
  const recipients = buildFeeRecipients({ invoices });
  if (recipients.length === 0) return failure("NO_RECIPIENTS", "No outstanding invoice to notify.");

  let stampedTotal = 0;
  let lastStampError = null;

  const result = await dispatchTemplateBatch({
    admin,
    institute,
    templateKey: FEE_REMINDER_TEMPLATE,
    source: { kind: stampField },
    recipients,
    createdBy,
    deadlineMs,
    onChunkComplete: async (chunkResults) => {
      const sentIds = chunkResults.filter((row) => row.success && row.ref).map((row) => row.ref);
      if (sentIds.length === 0) return;
      const { error: stampErr } = await admin
        .from("fee_invoices")
        .update({ [stampField]: new Date().toISOString() })
        .in("id", sentIds);
      if (stampErr) {
        console.error(`Fee notice stamp failed on fee_invoices.${stampField}:`, stampErr.message);
        lastStampError = stampErr.message;
      } else {
        stampedTotal += sentIds.length;
      }
    },
  });

  if (!result.ok) return result;
  return { ...result, stamped: stampedTotal, stampError: lastStampError };
}

/** The single due notice, sent when an invoice is created. */
export function dispatchFeeNotice({ admin, institute, invoice, createdBy = null, deadlineMs = null }) {
  if (!invoice || !needsFeeNotice(invoice)) {
    return Promise.resolve(failure("ALREADY_SENT", "This invoice already had its notice."));
  }
  return dispatchFeeBatch({
    admin,
    institute,
    invoices: [invoice],
    stampField: "notice_sent_at",
    createdBy,
    deadlineMs,
  });
}

/** Due notices still owed for invoices created in bulk. */
export function dispatchPendingFeeNotices({ admin, institute, invoices, createdBy = null, deadlineMs = null }) {
  const pending = (invoices || []).filter((invoice) => needsFeeNotice(invoice));
  if (pending.length === 0) return Promise.resolve(failure("NO_RECIPIENTS", "No due notice outstanding."));
  return dispatchFeeBatch({
    admin,
    institute,
    invoices: pending,
    stampField: "notice_sent_at",
    createdBy,
    deadlineMs,
  });
}

/** The single nudge, on or after the seventh day past the due date. */
export function dispatchOverdueNudges({ admin, institute, invoices, createdBy = null, deadlineMs = null }) {
  const overdue = (invoices || []).filter((invoice) => isOverdueForNudge(invoice, new Date()));
  if (overdue.length === 0) return Promise.resolve(failure("NO_RECIPIENTS", "No overdue invoice to nudge."));
  return dispatchFeeBatch({
    admin,
    institute,
    invoices: overdue,
    stampField: "overdue_nudge_sent_at",
    createdBy,
    deadlineMs,
  });
}
