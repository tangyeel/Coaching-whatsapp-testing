-- ==============================================================================
-- STRICT PLAN-BASED WHATSAPP QUOTA ENFORCEMENT (ZERO OVERAGE / RACE-SAFE)
-- ==============================================================================

-- 1. Ensure 'custom' tier never defaults to 0 (unlimited) when no override exists
UPDATE public.plan_defaults
SET msg_limit = 500
WHERE tier = 'custom' AND msg_limit <= 0;

-- 2. Update get_msg_limit helper: msg_limit_override = 0 strictly means 0 (paused)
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
    WHEN 'growth' THEN 2000
    WHEN 'pro' THEN 5000
    WHEN 'enterprise' THEN 15000
    ELSE 500
  END;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

-- 3. Atomic reserve-before-dispatch RPC with FOR UPDATE row lock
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

  -- Resolve strict plan cap (0 = paused, never unlimited)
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

  -- Auto-rollover monthly usage if reset date belongs to an earlier month (UTC)
  IF date_trunc('month', v_inst.messages_month_reset_at::timestamp)
     < date_trunc('month', (now() AT TIME ZONE 'UTC')) THEN
    v_used := 0;
    UPDATE public.institutes
    SET messages_sent_this_month = 0,
        messages_month_reset_at = (now() AT TIME ZONE 'UTC')::date
    WHERE id = p_institute_id;
  ELSE
    v_used := GREATEST(0, COALESCE(v_inst.messages_sent_this_month, 0));
  END IF;

  IF NOT COALESCE(v_inst.is_active, false) THEN
    RETURN QUERY SELECT false, 'INSTITUTE_SUSPENDED'::TEXT,
      'This institute workspace is suspended. Contact platform administrator.'::TEXT,
      v_used, v_used, v_limit, 0;
    RETURN;
  END IF;

  IF v_inst.trial_ends_at IS NOT NULL AND v_inst.trial_ends_at < now() THEN
    RETURN QUERY SELECT false, 'TRIAL_EXPIRED'::TEXT,
      'Your 14-day free trial has expired. Upgrade to a paid plan to resume WhatsApp dispatches.'::TEXT,
      v_used, v_used, v_limit, 0;
    RETURN;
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

-- 4. Atomic refund RPC for slots that failed prior to provider acceptance
CREATE OR REPLACE FUNCTION public.release_message_quota(
  p_institute_id UUID,
  p_count INTEGER
)
RETURNS INTEGER AS $$
DECLARE
  v_next INTEGER;
BEGIN
  IF p_count IS NULL OR p_count <= 0 THEN
    SELECT GREATEST(0, COALESCE(messages_sent_this_month, 0))
    INTO v_next
    FROM public.institutes
    WHERE id = p_institute_id;
    RETURN COALESCE(v_next, 0);
  END IF;

  UPDATE public.institutes
  SET messages_sent_this_month = GREATEST(0, COALESCE(messages_sent_this_month, 0) - p_count)
  WHERE id = p_institute_id
  RETURNING messages_sent_this_month INTO v_next;

  RETURN COALESCE(v_next, 0);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
