-- ==============================================================================
-- GUPSHUP MULTI-APP ADAPTER, DELIVERY/FAILURE ALERTS, COST LEDGER & LOW-QUOTA
-- ==============================================================================

-- 1. Gupshup credentials & low-quota alert tracking on institutes
ALTER TABLE public.institutes
  ADD COLUMN IF NOT EXISTS whatsapp_provider VARCHAR(20) NOT NULL DEFAULT 'gupshup',
  ADD COLUMN IF NOT EXISTS gupshup_api_key TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS gupshup_app_name TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS gupshup_app_id TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS gupshup_source_number TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS low_quota_alert_sent_at TIMESTAMPTZ DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS exhausted_quota_alert_sent_at TIMESTAMPTZ DEFAULT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_institutes_whatsapp_provider'
  ) THEN
    ALTER TABLE public.institutes
      ADD CONSTRAINT chk_institutes_whatsapp_provider
      CHECK (whatsapp_provider IN ('gupshup', 'meta'));
  END IF;
END$$;

CREATE INDEX IF NOT EXISTS idx_institutes_gupshup_app
  ON public.institutes(gupshup_app_name)
  WHERE gupshup_app_name IS NOT NULL;

-- 2. Estimated provider cost tracking (in paise) for unit economics & margin ledger
ALTER TABLE public.message_jobs
  ADD COLUMN IF NOT EXISTS estimated_cost_paise INTEGER NOT NULL DEFAULT 0;

ALTER TABLE public.broadcasts
  ADD COLUMN IF NOT EXISTS estimated_cost_paise INTEGER NOT NULL DEFAULT 0;

-- 3. Provider delivery, failure, low-quota & operator alert table
CREATE TABLE IF NOT EXISTS public.provider_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institute_id UUID REFERENCES public.institutes(id) ON DELETE CASCADE,
  provider VARCHAR(20) NOT NULL DEFAULT 'gupshup',
  alert_type VARCHAR(40) NOT NULL,
  severity VARCHAR(20) NOT NULL DEFAULT 'warning' CHECK (severity IN ('info', 'warning', 'critical')),
  recipient_phone TEXT DEFAULT NULL,
  template_name TEXT DEFAULT NULL,
  error_code TEXT DEFAULT NULL,
  message TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  resolved BOOLEAN NOT NULL DEFAULT false,
  resolved_at TIMESTAMPTZ DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_provider_alerts_unresolved
  ON public.provider_alerts(resolved, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_provider_alerts_institute
  ON public.provider_alerts(institute_id, created_at DESC);

ALTER TABLE public.provider_alerts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Global admin manages provider alerts" ON public.provider_alerts;
CREATE POLICY "Global admin manages provider alerts"
ON public.provider_alerts FOR ALL
USING (public.get_auth_role() = 'global_admin');

-- 4. Update reserve_message_quota to clear alert timestamps automatically on cycle rollover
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
      'Your 14-day free trial has expired. Contact your account manager to resume dispatches.'::TEXT,
      v_used, v_used, v_limit, 0;
    RETURN;
  END IF;

  IF v_inst.current_period_end IS NOT NULL THEN
    IF v_inst.current_period_end <= v_today THEN
      IF NOT COALESCE(v_inst.auto_renew, true) THEN
        RETURN QUERY SELECT false, 'SUBSCRIPTION_ENDED'::TEXT,
          format('Monthly billing cycle ended on %s (auto-renew is off). Contact platform administrator to renew.', v_inst.current_period_end),
          v_used, v_used, v_limit, 0;
        RETURN;
      END IF;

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
          messages_month_reset_at = v_today,
          low_quota_alert_sent_at = NULL,
          exhausted_quota_alert_sent_at = NULL
      WHERE id = p_institute_id;
    END IF;
  ELSIF date_trunc('month', v_inst.messages_month_reset_at::timestamp)
        < date_trunc('month', (now() AT TIME ZONE 'UTC')) THEN
    v_used := 0;
    UPDATE public.institutes
    SET messages_sent_this_month = 0,
        messages_month_reset_at = v_today,
        low_quota_alert_sent_at = NULL,
        exhausted_quota_alert_sent_at = NULL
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
      format('Monthly WhatsApp message limit reached (%s/%s). Contact your administrator to raise your allowance.', v_used, v_limit),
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
