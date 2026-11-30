-- ==============================================================================
-- PHASE A: alerting rules (absentees only, marks per test, one fee notice)
-- Additive and safe to re-run.
-- ==============================================================================

-- 1. Notification is tracked per student, not per batch. A partial save, a
--    timeout skip or a rejected send leaves that student's row NULL, so the
--    next pass messages only the families who were never reached.
ALTER TABLE public.attendance_records
  ADD COLUMN IF NOT EXISTS alert_sent_at TIMESTAMPTZ DEFAULT NULL;

ALTER TABLE public.assessment_results
  ADD COLUMN IF NOT EXISTS marks_sent_at TIMESTAMPTZ DEFAULT NULL;

-- Batch-level stamps only ever existed in an unapplied draft of this migration,
-- where one success marked the whole session or test as done. Remove them if an
-- older copy of the file ran, so nothing can resurrect that behaviour.
ALTER TABLE public.attendance_sessions DROP COLUMN IF EXISTS alerts_sent_at;
ALTER TABLE public.assessments DROP COLUMN IF EXISTS marks_sent_at;
ALTER TABLE public.institutes DROP COLUMN IF EXISTS menu_enabled;

-- 2. Exactly one due notice and one overdue nudge per invoice. The older
--    reminder_7d/2d/due booleans are left in place but no longer drive sends.
ALTER TABLE public.fee_invoices
  ADD COLUMN IF NOT EXISTS notice_sent_at TIMESTAMPTZ DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS overdue_nudge_sent_at TIMESTAMPTZ DEFAULT NULL;

-- 3. Indexes for the three pending passes.
CREATE INDEX IF NOT EXISTS idx_attendance_records_alert_pending
  ON public.attendance_records(session_id)
  WHERE status = 'absent' AND alert_sent_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_fee_invoices_notice_pending
  ON public.fee_invoices(institute_id, due_date)
  WHERE status IN ('unpaid', 'partial') AND notice_sent_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_fee_invoices_overdue_pending
  ON public.fee_invoices(institute_id, due_date)
  WHERE status IN ('unpaid', 'partial') AND overdue_nudge_sent_at IS NULL;
