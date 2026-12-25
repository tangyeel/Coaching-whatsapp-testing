-- ==============================================================================
-- PRODUCTION HARDENING: SECURITY, FREE-TIER INDEXES, OPT-OUTS & ATOMIC RPCS
-- Safe to run more than once (fully idempotent).
-- ==============================================================================

-- 1. Remove anonymous privilege-escalation helper.
-- Promote a Global Admin strictly from the Supabase SQL Editor via:
--   UPDATE public.profiles SET role = 'global_admin', institute_id = NULL WHERE email = '...';
DROP FUNCTION IF EXISTS public.make_global_admin(TEXT);

-- 2. Lock down overly broad browser-JWT RLS write policies on institutes & profiles.
-- All portal mutations run server-side through Next.js API routes using service_role.
DROP POLICY IF EXISTS "Institute admin updates their institute" ON public.institutes;
DROP POLICY IF EXISTS "Institute admin manages profiles in their institute" ON public.profiles;

-- Add missing tenant-scoped policies on student_batch_transfers (RLS enabled in schema.sql)
DROP POLICY IF EXISTS "Tenant reads own batch transfers" ON public.student_batch_transfers;
CREATE POLICY "Tenant reads own batch transfers"
ON public.student_batch_transfers FOR SELECT
USING (
  public.get_auth_role() = 'global_admin' OR
  institute_id = public.get_auth_institute_id()
);

-- Allow students linked via auth_user_id to read their own row safely
DROP POLICY IF EXISTS "Students read their own record" ON public.students;
CREATE POLICY "Students read their own record"
ON public.students FOR SELECT
USING (auth_user_id = auth.uid() AND deleted_at IS NULL);

-- Revoke direct PostgREST column read on provider secrets & operator notes
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'institutes' AND column_name = 'gupshup_api_key'
  ) THEN
    EXECUTE 'REVOKE SELECT (gupshup_api_key) ON public.institutes FROM PUBLIC, anon, authenticated';
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'institutes' AND column_name = 'whatsapp_token'
  ) THEN
    EXECUTE 'REVOKE SELECT (whatsapp_token) ON public.institutes FROM PUBLIC, anon, authenticated';
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'institutes' AND column_name = 'operator_notes'
  ) THEN
    EXECUTE 'REVOKE SELECT (operator_notes) ON public.institutes FROM PUBLIC, anon, authenticated';
  END IF;
END $$;

-- 3. Ensure public storage bucket for institute logos exists on fresh projects.
INSERT INTO storage.buckets (id, name, public)
VALUES ('institute-assets', 'institute-assets', true)
ON CONFLICT (id) DO UPDATE
SET public = true;

-- 4. Allow students to exist without a primary batch (after batch removal/rollover).
ALTER TABLE public.students ALTER COLUMN batch_id DROP NOT NULL;

-- 5. Track pruned message_jobs so retention cron never stalls after 500 old jobs.
ALTER TABLE public.message_jobs ADD COLUMN IF NOT EXISTS pruned_at TIMESTAMPTZ;

-- 6. Expand message_recipients.status CHECK for full lifecycle & idempotent skip/retry.
DO $$
DECLARE
  v_constraint TEXT;
BEGIN
  SELECT conname INTO v_constraint
  FROM pg_constraint
  WHERE conrelid = 'public.message_recipients'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) ILIKE '%status%';

  IF v_constraint IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.message_recipients DROP CONSTRAINT %I', v_constraint);
  END IF;
END $$;

ALTER TABLE public.message_recipients
  ADD CONSTRAINT message_recipients_status_check
  CHECK (status IN ('queued', 'sent', 'delivered', 'read', 'failed', 'skipped', 'retried'));

-- 7. Idempotency key on fee_payments to block double-recorded receipts.
ALTER TABLE public.fee_payments ADD COLUMN IF NOT EXISTS idempotency_key TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_fee_payments_idempotency
  ON public.fee_payments(institute_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- 8. Persistent WhatsApp STOP / opt-out suppression table (service_role only).
-- scope_key is 'shared' for platform shared sender, or institute UUID text for custom senders.
CREATE TABLE IF NOT EXISTS public.whatsapp_opt_outs (
  scope_key TEXT NOT NULL,
  phone_tail TEXT NOT NULL,
  institute_id UUID REFERENCES public.institutes(id) ON DELETE CASCADE,
  opted_out_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reason TEXT NOT NULL DEFAULT 'STOP',
  PRIMARY KEY (scope_key, phone_tail)
);
ALTER TABLE public.whatsapp_opt_outs ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_whatsapp_opt_outs_tail
  ON public.whatsapp_opt_outs(phone_tail);

-- 9. Durable Postgres rate-limiting table for Vercel serverless (service_role only).
CREATE TABLE IF NOT EXISTS public.rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 1,
  window_start TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_rate_limits_window_start
  ON public.rate_limits(window_start);

CREATE OR REPLACE FUNCTION public.consume_rate_limit(
  p_key TEXT,
  p_limit INTEGER,
  p_window_seconds INTEGER
)
RETURNS TABLE (
  allowed BOOLEAN,
  current_count INTEGER,
  retry_after_seconds INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_window INTERVAL := make_interval(secs => GREATEST(1, COALESCE(p_window_seconds, 60)));
  v_limit INTEGER := GREATEST(1, COALESCE(p_limit, 10));
  v_row public.rate_limits%ROWTYPE;
  v_retry INTEGER;
BEGIN
  INSERT INTO public.rate_limits (key, count, window_start)
  VALUES (p_key, 1, v_now)
  ON CONFLICT (key) DO UPDATE
    SET count = CASE
                  WHEN public.rate_limits.window_start + v_window <= v_now THEN 1
                  ELSE public.rate_limits.count + 1
                END,
        window_start = CASE
                         WHEN public.rate_limits.window_start + v_window <= v_now THEN v_now
                         ELSE public.rate_limits.window_start
                       END
  RETURNING * INTO v_row;

  IF v_row.count > v_limit THEN
    v_retry := GREATEST(1, CEIL(EXTRACT(EPOCH FROM ((v_row.window_start + v_window) - v_now)))::INTEGER);
    RETURN QUERY SELECT false, v_row.count, v_retry;
  ELSE
    RETURN QUERY SELECT true, v_row.count, 0;
  END IF;
END;
$$;

-- 10. Hot-query indexes & cleanup of duplicate unique indexes.
DROP INDEX IF EXISTS public.fee_invoices_institute_no_uidx;
DROP INDEX IF EXISTS public.fee_payments_institute_receipt_uidx;

CREATE INDEX IF NOT EXISTS idx_message_recipients_provider_id
  ON public.message_recipients(provider_message_id)
  WHERE provider_message_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_message_recipients_sent_at
  ON public.message_recipients(sent_at)
  WHERE sent_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_message_jobs_unpruned_created
  ON public.message_jobs(created_at)
  WHERE pruned_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_attendance_records_student
  ON public.attendance_records(student_id);

CREATE INDEX IF NOT EXISTS idx_assessment_results_student
  ON public.assessment_results(student_id);

CREATE INDEX IF NOT EXISTS idx_fee_payments_student
  ON public.fee_payments(student_id);

CREATE INDEX IF NOT EXISTS idx_fee_payments_inst_created
  ON public.fee_payments(institute_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_students_guardian_tail_global
  ON public.students ((right(regexp_replace(COALESCE(guardian_phone, ''), '\D', '', 'g'), 10)))
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_students_student_tail_global
  ON public.students ((right(regexp_replace(COALESCE(student_phone, ''), '\D', '', 'g'), 10)))
  WHERE deleted_at IS NULL AND student_phone IS NOT NULL;

-- 11. Indexed phone-tail lookup RPC (replaces full-table ILIKE '%tail%' scans).
CREATE OR REPLACE FUNCTION public.find_students_by_phone_tail(
  p_tail TEXT,
  p_institute_id UUID DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  institute_id UUID,
  full_name TEXT,
  guardian_phone TEXT,
  student_phone TEXT,
  batch_id UUID
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT s.id, s.institute_id, s.full_name, s.guardian_phone, s.student_phone, s.batch_id
  FROM public.students s
  WHERE s.deleted_at IS NULL
    AND length(p_tail) = 10
    AND (p_institute_id IS NULL OR s.institute_id = p_institute_id)
    AND (
      right(regexp_replace(COALESCE(s.guardian_phone, ''), '\D', '', 'g'), 10) = p_tail
      OR (
        s.student_phone IS NOT NULL
        AND right(regexp_replace(s.student_phone, '\D', '', 'g'), 10) = p_tail
      )
    )
  LIMIT 25;
$$;

-- 12. Fix yearly quota rollover so low/exhausted alert flags reset on new billing cycle.
CREATE OR REPLACE FUNCTION public.reserve_message_quota(
  p_institute_id UUID,
  p_count INTEGER,
  p_total_required INTEGER DEFAULT NULL
)
RETURNS TABLE (
  allowed BOOLEAN,
  code TEXT,
  error TEXT,
  used_before INTEGER,
  used_after INTEGER,
  effective_limit INTEGER,
  remaining INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inst RECORD;
  v_limit INTEGER;
  v_used INTEGER;
  v_needed INTEGER;
  v_count INTEGER := GREATEST(1, COALESCE(p_count, 1));
  v_today DATE := (now() AT TIME ZONE 'UTC')::date;
  v_period_start DATE;
  v_period_end DATE;
  v_anchor INTEGER;
  v_guard INTEGER;
BEGIN
  SELECT i.*, pd.msg_limit AS plan_default_limit
  INTO v_inst
  FROM public.institutes i
  LEFT JOIN public.plan_defaults pd ON pd.tier = i.plan_tier
  WHERE i.id = p_institute_id
  FOR UPDATE OF i;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'INSTITUTE_NOT_FOUND'::TEXT, 'Institute record not found'::TEXT, 0, 0, 0, 0;
    RETURN;
  END IF;

  IF v_inst.msg_limit_override IS NOT NULL THEN
    v_limit := GREATEST(0, v_inst.msg_limit_override);
  ELSIF v_inst.plan_default_limit IS NOT NULL AND v_inst.plan_default_limit > 0 THEN
    v_limit := v_inst.plan_default_limit;
  ELSE
    v_limit := CASE v_inst.plan_tier::text
      WHEN 'growth' THEN 36000
      WHEN 'pro' THEN 100000
      WHEN 'enterprise' THEN 100000
      ELSE 12000
    END;
  END IF;

  v_used := GREATEST(0, COALESCE(v_inst.messages_sent_this_month, 0));

  IF NOT COALESCE(v_inst.is_active, false) THEN
    RETURN QUERY SELECT false, 'INSTITUTE_SUSPENDED'::TEXT,
      'This institute workspace is suspended. Contact platform administrator.'::TEXT,
      v_used, v_used, v_limit, 0;
    RETURN;
  END IF;

  IF v_inst.billing_status IN ('stopped', 'paused') THEN
    RETURN QUERY SELECT false, 'SUBSCRIPTION_STOPPED'::TEXT,
      'This institute subscription has been stopped or paused. Contact platform administrator.'::TEXT,
      v_used, v_used, v_limit, 0;
    RETURN;
  END IF;

  IF v_inst.current_period_end IS NOT NULL THEN
    IF v_inst.current_period_end <= v_today THEN
      IF NOT COALESCE(v_inst.auto_renew, true) THEN
        RETURN QUERY SELECT false, 'SUBSCRIPTION_ENDED'::TEXT,
          format('Yearly billing cycle ended on %s (auto-renew is off). Contact platform administrator to renew.',
                 v_inst.current_period_end),
          v_used, v_used, v_limit, 0;
        RETURN;
      END IF;

      v_period_start := COALESCE(v_inst.current_period_start, v_inst.current_period_end);
      v_period_end := v_inst.current_period_end;
      v_anchor := COALESCE(
        v_inst.billing_anchor_day,
        EXTRACT(DAY FROM v_inst.current_period_end)::INTEGER,
        1
      );
      v_guard := 0;
      WHILE v_period_end <= v_today AND v_guard < 12 LOOP
        v_period_start := v_period_end;
        v_period_end := (v_period_end + INTERVAL '1 year')::DATE;
        v_guard := v_guard + 1;
      END LOOP;

      v_used := 0;
      UPDATE public.institutes
      SET messages_sent_this_month = 0,
          messages_month_reset_at = v_today,
          current_period_start = v_period_start,
          current_period_end = v_period_end,
          billing_anchor_day = v_anchor,
          low_quota_alert_sent_at = NULL,
          exhausted_quota_alert_sent_at = NULL
      WHERE id = p_institute_id;
    END IF;
  ELSIF v_inst.messages_month_reset_at IS NOT NULL
        AND date_trunc('year', v_inst.messages_month_reset_at::timestamp)
            < date_trunc('year', v_today::timestamp) THEN
    v_used := 0;
    UPDATE public.institutes
    SET messages_sent_this_month = 0,
        messages_month_reset_at = v_today,
        low_quota_alert_sent_at = NULL,
        exhausted_quota_alert_sent_at = NULL
    WHERE id = p_institute_id;
  END IF;

  IF v_inst.trial_ends_at IS NOT NULL AND v_inst.trial_ends_at < now() THEN
    RETURN QUERY SELECT false, 'TRIAL_EXPIRED'::TEXT,
      'Your free trial has expired. Upgrade to a paid plan to resume WhatsApp dispatches.'::TEXT,
      v_used, v_used, v_limit, 0;
    RETURN;
  END IF;

  IF v_limit <= 0 THEN
    RETURN QUERY SELECT false, 'QUOTA_PAUSED'::TEXT,
      'Outbound WhatsApp messaging is paused for this institute (yearly credit limit is 0). Contact platform administrator.'::TEXT,
      v_used, v_used, v_limit, 0;
    RETURN;
  END IF;

  v_needed := GREATEST(v_count, COALESCE(p_total_required, v_count));

  IF (v_limit - v_used) <= 0 THEN
    RETURN QUERY SELECT false, 'QUOTA_EXCEEDED'::TEXT,
      format('Yearly WhatsApp credit limit reached (%s/%s credits). Upgrade your plan to continue.', v_used, v_limit),
      v_used, v_used, v_limit, 0;
    RETURN;
  END IF;

  IF (v_used + v_needed) > v_limit THEN
    RETURN QUERY SELECT false, 'QUOTA_PARTIAL'::TEXT,
      format('Insufficient credits: %s remaining this year (%s/%s used), but %s required.',
             GREATEST(0, v_limit - v_used), v_used, v_limit, v_needed),
      v_used, v_used, v_limit, GREATEST(0, v_limit - v_used);
    RETURN;
  END IF;

  UPDATE public.institutes
  SET messages_sent_this_month = v_used + v_count
  WHERE id = p_institute_id;

  RETURN QUERY SELECT true, 'OK'::TEXT, NULL::TEXT,
    v_used, v_used + v_count, v_limit, GREATEST(0, v_limit - (v_used + v_count));
END;
$$;

-- 13. Atomic fee payment recording RPC (prevents race overpayments & double-clicks).
CREATE OR REPLACE FUNCTION public.record_fee_payment(
  p_institute_id UUID,
  p_invoice_id UUID,
  p_amount INTEGER,
  p_payment_mode TEXT,
  p_reference_no TEXT,
  p_payment_date DATE,
  p_collected_by UUID,
  p_notes TEXT,
  p_receipt_prefix TEXT DEFAULT 'REC',
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS TABLE (
  ok BOOLEAN,
  code TEXT,
  error TEXT,
  payment_id UUID,
  receipt_no TEXT,
  duplicate BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing RECORD;
  v_inv RECORD;
  v_remaining INTEGER;
  v_year INTEGER := EXTRACT(YEAR FROM CURRENT_DATE)::INTEGER;
  v_seq INTEGER;
  v_receipt TEXT;
  v_new_id UUID;
BEGIN
  IF p_idempotency_key IS NOT NULL AND length(trim(p_idempotency_key)) > 0 THEN
    SELECT id, fp.receipt_no INTO v_existing
    FROM public.fee_payments fp
    WHERE fp.institute_id = p_institute_id
      AND fp.idempotency_key = trim(p_idempotency_key)
    LIMIT 1;

    IF FOUND THEN
      RETURN QUERY SELECT true, 'DUPLICATE'::TEXT, NULL::TEXT, v_existing.id, v_existing.receipt_no, true;
      RETURN;
    END IF;
  END IF;

  SELECT id, student_id, amount_due, COALESCE(amount_paid, 0) AS amount_paid, status
  INTO v_inv
  FROM public.fee_invoices
  WHERE id = p_invoice_id
    AND institute_id = p_institute_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'NOT_FOUND'::TEXT, 'Invoice not found in your institute'::TEXT, NULL::UUID, NULL::TEXT, false;
    RETURN;
  END IF;

  IF v_inv.status = 'cancelled' THEN
    RETURN QUERY SELECT false, 'CANCELLED'::TEXT, 'Cannot record a payment against a cancelled invoice.'::TEXT, NULL::UUID, NULL::TEXT, false;
    RETURN;
  END IF;

  v_remaining := GREATEST(0, v_inv.amount_due - v_inv.amount_paid);
  IF v_remaining <= 0 OR v_inv.status = 'paid' THEN
    RETURN QUERY SELECT false, 'ALREADY_PAID'::TEXT, 'This invoice is already fully paid.'::TEXT, NULL::UUID, NULL::TEXT, false;
    RETURN;
  END IF;

  IF p_amount <= 0 OR p_amount > v_remaining THEN
    RETURN QUERY SELECT false, 'OVERPAYMENT'::TEXT,
      format('Payment exceeds remaining balance of Rs %s.', trim(to_char(v_remaining / 100.0, 'FM999999990.00'))),
      NULL::UUID, NULL::TEXT, false;
    RETURN;
  END IF;

  v_seq := public.next_document_number(p_institute_id, 'receipt', v_year, 1);
  v_receipt := format('%s-%s-%s', COALESCE(NULLIF(trim(p_receipt_prefix), ''), 'REC'), v_year, lpad(v_seq::TEXT, 5, '0'));

  INSERT INTO public.fee_payments (
    institute_id,
    invoice_id,
    student_id,
    receipt_no,
    amount,
    payment_mode,
    reference_no,
    payment_date,
    collected_by,
    notes,
    idempotency_key
  )
  VALUES (
    p_institute_id,
    p_invoice_id,
    v_inv.student_id,
    v_receipt,
    p_amount,
    lower(trim(p_payment_mode)),
    NULLIF(trim(COALESCE(p_reference_no, '')), ''),
    COALESCE(p_payment_date, CURRENT_DATE),
    p_collected_by,
    NULLIF(trim(COALESCE(p_notes, '')), ''),
    NULLIF(trim(COALESCE(p_idempotency_key, '')), '')
  )
  RETURNING id INTO v_new_id;

  RETURN QUERY SELECT true, 'OK'::TEXT, NULL::TEXT, v_new_id, v_receipt, false;
END;
$$;

-- 14. Atomic academic-year batch rollover RPC (all-or-nothing transaction).
CREATE OR REPLACE FUNCTION public.rollover_academic_year(
  p_institute_id UUID,
  p_next_academic_year TEXT,
  p_archive_previous BOOLEAN,
  p_deactivate_left BOOLEAN,
  p_plan JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item JSONB;
  v_old_batch RECORD;
  v_new_batch_id UUID;
  v_new_name TEXT;
  v_carried UUID[];
  v_left UUID[];
  v_created JSONB := '[]'::jsonb;
  v_moved_total INTEGER := 0;
  v_removed_total INTEGER := 0;
  v_left_total INTEGER := 0;
  v_old_ids UUID[] := ARRAY[]::UUID[];
BEGIN
  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_plan, '[]'::jsonb))
  LOOP
    SELECT id, name, subject_tags INTO v_old_batch
    FROM public.batches
    WHERE id = (v_item->>'batch_id')::UUID
      AND institute_id = p_institute_id
      AND deleted_at IS NULL
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Batch % not found in institute', v_item->>'batch_id';
    END IF;

    v_new_name := COALESCE(NULLIF(trim(v_item->>'name'), ''), v_old_batch.name);

    INSERT INTO public.batches (
      institute_id, name, academic_year, subject_tags, is_active, deleted_at
    )
    VALUES (
      p_institute_id, v_new_name, p_next_academic_year, COALESCE(v_old_batch.subject_tags, ARRAY[]::TEXT[]), true, NULL
    )
    RETURNING id INTO v_new_batch_id;

    -- Copy assigned teachers
    INSERT INTO public.teacher_batch_assignments (institute_id, teacher_id, batch_id)
    SELECT p_institute_id, tba.teacher_id, v_new_batch_id
    FROM public.teacher_batch_assignments tba
    WHERE tba.institute_id = p_institute_id AND tba.batch_id = v_old_batch.id
    ON CONFLICT DO NOTHING;

    SELECT COALESCE(array_agg(x::UUID), ARRAY[]::UUID[]) INTO v_carried
    FROM jsonb_array_elements_text(COALESCE(v_item->'carried_ids', '[]'::jsonb)) x;

    SELECT COALESCE(array_agg(x::UUID), ARRAY[]::UUID[]) INTO v_left
    FROM jsonb_array_elements_text(COALESCE(v_item->'left_ids', '[]'::jsonb)) x;

    IF array_length(v_carried, 1) > 0 THEN
      INSERT INTO public.student_batches (institute_id, student_id, batch_id)
      SELECT p_institute_id, s.id, v_new_batch_id
      FROM public.students s
      WHERE s.institute_id = p_institute_id AND s.id = ANY(v_carried) AND s.deleted_at IS NULL
      ON CONFLICT (student_id, batch_id) DO NOTHING;

      UPDATE public.students
      SET batch_id = v_new_batch_id
      WHERE institute_id = p_institute_id
        AND batch_id = v_old_batch.id
        AND id = ANY(v_carried);

      v_moved_total := v_moved_total + array_length(v_carried, 1);
    END IF;

    IF array_length(v_left, 1) > 0 THEN
      DELETE FROM public.student_batches
      WHERE institute_id = p_institute_id
        AND batch_id = v_old_batch.id
        AND student_id = ANY(v_left);

      UPDATE public.students
      SET batch_id = NULL
      WHERE institute_id = p_institute_id
        AND batch_id = v_old_batch.id
        AND id = ANY(v_left);

      IF p_deactivate_left THEN
        UPDATE public.students
        SET is_active = false
        WHERE institute_id = p_institute_id
          AND id = ANY(v_left);
        v_left_total := v_left_total + array_length(v_left, 1);
      END IF;

      v_removed_total := v_removed_total + array_length(v_left, 1);
    END IF;

    v_old_ids := array_append(v_old_ids, v_old_batch.id);
    v_created := v_created || jsonb_build_object(
      'from', jsonb_build_object('id', v_old_batch.id, 'name', v_old_batch.name),
      'to', jsonb_build_object('id', v_new_batch_id, 'name', v_new_name),
      'carried', COALESCE(array_length(v_carried, 1), 0)
    );
  END LOOP;

  IF p_archive_previous AND array_length(v_old_ids, 1) > 0 THEN
    DELETE FROM public.student_batches
    WHERE institute_id = p_institute_id
      AND batch_id = ANY(v_old_ids);

    UPDATE public.batches
    SET is_active = false, deleted_at = NOW()
    WHERE institute_id = p_institute_id
      AND id = ANY(v_old_ids);
  END IF;

  RETURN jsonb_build_object(
    'created', v_created,
    'movedStudents', v_moved_total,
    'removedFromBatch', v_removed_total,
    'leftStudents', v_left_total
  );
END;
$$;

-- 15. Lock down ALL service-only SECURITY DEFINER functions to service_role ONLY.
REVOKE ALL ON FUNCTION public.reserve_message_quota(UUID, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_message_quota(UUID, INTEGER, INTEGER) TO service_role;

REVOKE ALL ON FUNCTION public.release_message_quota(UUID, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_message_quota(UUID, INTEGER) TO service_role;

REVOKE ALL ON FUNCTION public.get_msg_limit(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_msg_limit(UUID) TO service_role;

REVOKE ALL ON FUNCTION public.next_document_number(UUID, TEXT, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.next_document_number(UUID, TEXT, INTEGER, INTEGER) TO service_role;

REVOKE ALL ON FUNCTION public.consume_rate_limit(TEXT, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_rate_limit(TEXT, INTEGER, INTEGER) TO service_role;

REVOKE ALL ON FUNCTION public.find_students_by_phone_tail(TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.find_students_by_phone_tail(TEXT, UUID) TO service_role;

REVOKE ALL ON FUNCTION public.record_fee_payment(UUID, UUID, INTEGER, TEXT, TEXT, DATE, UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_fee_payment(UUID, UUID, INTEGER, TEXT, TEXT, DATE, UUID, TEXT, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.rollover_academic_year(UUID, TEXT, BOOLEAN, BOOLEAN, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rollover_academic_year(UUID, TEXT, BOOLEAN, BOOLEAN, JSONB) TO service_role;
