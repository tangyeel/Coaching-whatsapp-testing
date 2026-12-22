-- ==============================================================================
-- YEARLY CREDIT PLANS
-- 1 credit = 1 utility template message. An announcement costs 8 credits.
-- Announcements are paused for now, so only premade utility templates send.
-- The legacy column messages_sent_this_month now stores credits used.
-- ==============================================================================

UPDATE public.plan_defaults SET label = 'Starter', msg_limit = 12000, price_inr = 14999 WHERE tier = 'starter';
UPDATE public.plan_defaults SET label = 'Growth', msg_limit = 36000, price_inr = 34999 WHERE tier = 'growth';
UPDATE public.plan_defaults SET label = 'Pro', msg_limit = 100000, price_inr = 69999 WHERE tier = 'pro';
UPDATE public.plan_defaults SET label = 'Enterprise (legacy)', msg_limit = 100000, price_inr = 69999 WHERE tier = 'enterprise';
UPDATE public.plan_defaults SET label = 'Custom', msg_limit = 12000 WHERE tier = 'custom';

CREATE OR REPLACE FUNCTION public.get_msg_limit(inst_id UUID)
RETURNS INTEGER AS $$
DECLARE
  v_override INTEGER;
  v_tier public.plan_tier;
  v_default INTEGER;
BEGIN
  SELECT msg_limit_override, plan_tier
  INTO v_override, v_tier
  FROM public.institutes WHERE id = inst_id;

  IF v_override IS NOT NULL THEN
    RETURN GREATEST(0, v_override);
  END IF;

  SELECT msg_limit INTO v_default FROM public.plan_defaults WHERE tier = v_tier;
  IF v_default IS NOT NULL AND v_default > 0 THEN
    RETURN v_default;
  END IF;

  RETURN CASE v_tier::text
    WHEN 'growth' THEN 36000
    WHEN 'pro' THEN 100000
    WHEN 'enterprise' THEN 100000
    ELSE 12000
  END;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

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

  -- Resolve strict yearly credit cap (0 = paused, never unlimited)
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

  -- Yearly rollover: custom period end first, else UTC calendar year.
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
          billing_anchor_day = v_anchor
      WHERE id = p_institute_id;
    END IF;
  ELSIF v_inst.messages_month_reset_at IS NOT NULL
        AND date_trunc('year', v_inst.messages_month_reset_at::timestamp)
            < date_trunc('year', v_today::timestamp) THEN
    v_used := 0;
    UPDATE public.institutes
    SET messages_sent_this_month = 0,
        messages_month_reset_at = v_today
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
$$ LANGUAGE plpgsql SECURITY DEFINER;
