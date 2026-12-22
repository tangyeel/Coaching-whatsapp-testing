-- ==============================================================================
-- SECURITY CLEANUP: WEBHOOK DEDUPE TABLE & LEGACY RAZORPAY COLUMNS
-- ==============================================================================

-- 1. Inbound WhatsApp message ids for dedupe across serverless instances.
--    The webhook inserts each message id once; a primary key conflict means
--    another instance already handled it. Service role only, no RLS policies.
CREATE TABLE IF NOT EXISTS public.whatsapp_webhook_events (
  message_id TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.whatsapp_webhook_events ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_whatsapp_webhook_events_created
  ON public.whatsapp_webhook_events(created_at);

-- 2. Billing is recorded manually; remove the unused online gateway columns.
ALTER TABLE public.subscriptions
  ALTER COLUMN payment_method SET DEFAULT 'manual';

ALTER TABLE public.subscriptions
  DROP COLUMN IF EXISTS razorpay_order_id,
  DROP COLUMN IF EXISTS razorpay_payment_id,
  DROP COLUMN IF EXISTS razorpay_signature;
