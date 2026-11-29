-- ==============================================================================
-- SUPER ADMIN: CUSTOM MONTHLY CYCLES, AUTO-RENEWAL, CONTACTS & PAYMENT LEDGER
-- ==============================================================================

-- 1. Institute contact details + custom monthly billing cycle columns
ALTER TABLE public.institutes
  ADD COLUMN IF NOT EXISTS contact_person TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS contact_email TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS contact_whatsapp TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS operator_notes TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS billing_status VARCHAR(20) NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS billing_anchor_day INTEGER DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS current_period_start DATE DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS current_period_end DATE DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS auto_renew BOOLEAN NOT NULL DEFAULT true;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_institutes_billing_status'
  ) THEN
    ALTER TABLE public.institutes
      ADD CONSTRAINT chk_institutes_billing_status
      CHECK (billing_status IN ('active', 'paused', 'stopped', 'trial'));
  END IF;
END$$;

-- 2. Extend subscriptions table for manual / UPI / bank payment recording
ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS payment_method VARCHAR(30) NOT NULL DEFAULT 'razorpay',
  ADD COLUMN IF NOT EXISTS reference_no TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS notes TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS recorded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS billing_period_start DATE DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS billing_period_end DATE DEFAULT NULL;

CREATE INDEX IF NOT EXISTS idx_subscriptions_inst_created
  ON public.subscriptions(institute_id, created_at DESC);

-- 3. Month-wise date helper preserving anchor day (e.g. 31st -> Feb 28 -> Mar 31)
CREATE OR REPLACE FUNCTION public.advance_billing_month(
  p_date DATE,
  p_anchor_day INTEGER DEFAULT NULL
)
RETURNS DATE AS $$
DECLARE
  v_anchor INTEGER := COALESCE(p_anchor_day, EXTRACT(DAY FROM p_date)::INTEGER);
  v_next_month_first DATE := (date_trunc('month', p_date)::date + INTERVAL '1 month')::date;
  v_last_day INTEGER := EXTRACT(DAY FROM (v_next_month_first + INTERVAL '1 month - 1 day')::date)::INTEGER;
BEGIN
  RETURN (v_next_month_first + (LEAST(GREATEST(v_anchor, 1), v_last_day) - 1))::date;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- 4. Update reserve_message_quota to respect custom month-wise cycles,
--    auto-renewal until manually stopped, and manual stop/pause states.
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
) AS $$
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

  -- Resolve strict plan cap (plan-independent msg_limit_override takes priority; 0 = paused)
  IF v_inst.msg_limit_override IS NOT NULL THEN
    v_limit := GREATEST(0, v_inst.msg_limit_override);
  ELSIF v_inst.plan_default_limit IS NOT NULL AND v_inst.plan_default_limit > 0 THEN
    v_limit := v_inst.plan_default_limit;
  ELSE
    v_limit := CASE v_inst.plan_tier::text
      WHEN 'growth' THEN 2000
      WHEN 'pro' THEN 5000
      WHEN 'enterprise' THEN 15000
      ELSE 500
    END;
  END IF;

  v_used := GREATEST(0, COALESCE(v_inst.messages_sent_this_month, 0));

  IF NOT COALESCE(v_inst.is_active, false) THEN
    RETURN QUERY SELECT false, 'INSTITUTE_SUSPENDED'::TEXT,
      'This institute workspace is suspended. Contact platform administrator.'::TEXT,
      v_used, v_used, v_limit, 0;
    RETURN;
  END IF;

  IF COALESCE(v_inst.billing_status, 'active') IN ('paused', 'stopped') THEN
    RETURN QUERY SELECT false, 'SUBSCRIPTION_STOPPED'::TEXT,
      'This institute subscription has been stopped or paused. Contact platform administrator.'::TEXT,
      v_used, v_used, v_limit, 0;
    RETURN;
  END IF;

  IF v_inst.trial_ends_at IS NOT NULL AND v_inst.trial_ends_at < now() THEN
    RETURN QUERY SELECT false, 'TRIAL_EXPIRED'::TEXT,
      'Your 14-day free trial has expired. Upgrade to a paid plan to resume WhatsApp dispatches.'::TEXT,
      v_used, v_used, v_limit, 0;
    RETURN;
  END IF;

  -- Handle custom month-wise billing cycle rollover OR fallback calendar-month rollover
  IF v_inst.current_period_end IS NOT NULL THEN
    IF v_inst.current_period_end <= v_today THEN
      IF NOT COALESCE(v_inst.auto_renew, true) THEN
        RETURN QUERY SELECT false, 'SUBSCRIPTION_ENDED'::TEXT,
          format('Monthly billing cycle ended on %s (auto-renew is off). Contact platform administrator to renew.', v_inst.current_period_end),
          v_used, v_used, v_limit, 0;
        RETURN;
      END IF;

      -- Advance month-wise continuously until period covers today
      v_period_start := v_inst.current_period_start;
      v_period_end := v_inst.current_period_end;
      v_anchor := COALESCE(v_inst.billing_anchor_day, EXTRACT(DAY FROM COALESCE(v_period_start, v_period_end))::INTEGER);

      WHILE v_period_end <= v_today LOOP
        v_period_start := v_period_end;
        v_period_end := public.advance_billing_month(v_period_end, v_anchor);
      END LOOP;

      v_used := 0;
      UPDATE public.institutes
      SET current_period_start = v_period_start,
          current_period_end = v_period_end,
          billing_anchor_day = v_anchor,
          messages_sent_this_month = 0,
          messages_month_reset_at = v_today
      WHERE id = p_institute_id;
    END IF;
  ELSIF date_trunc('month', v_inst.messages_month_reset_at::timestamp)
        < date_trunc('month', (now() AT TIME ZONE 'UTC')) THEN
    v_used := 0;
    UPDATE public.institutes
    SET messages_sent_this_month = 0,
        messages_month_reset_at = v_today
    WHERE id = p_institute_id;
  END IF;

  IF v_limit <= 0 THEN
    RETURN QUERY SELECT false, 'QUOTA_PAUSED'::TEXT,
      'Outbound WhatsApp messaging is paused for this institute (monthly limit is 0). Contact platform administrator.'::TEXT,
      v_used, v_used, v_limit, 0;
    RETURN;
  END IF;

  v_needed := GREATEST(v_count, COALESCE(p_total_required, v_count));

  IF (v_limit - v_used) <= 0 THEN
    RETURN QUERY SELECT false, 'QUOTA_EXCEEDED'::TEXT,
      format('Monthly WhatsApp message limit reached (%s/%s). Upgrade your plan to continue.', v_used, v_limit),
      v_used, v_used, v_limit, 0;
    RETURN;
  END IF;

  IF (v_used + v_needed) > v_limit THEN
    RETURN QUERY SELECT false, 'QUOTA_PARTIAL'::TEXT,
      format('Insufficient quota: %s remaining this month (%s/%s used), but %s required.',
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
$$ LANGUAGE plpgsql SECURITY DEFINER;
