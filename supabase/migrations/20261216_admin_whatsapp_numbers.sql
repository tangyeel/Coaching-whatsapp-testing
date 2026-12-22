-- ==============================================================================
-- OPERATOR WHATSAPP BOT: VERIFIED ADMIN NUMBERS
-- ==============================================================================

-- Numbers in this table get the admin status/metrics menu when they message
-- the shared CoachingPulse number. `phone` is the last 10 digits.
CREATE TABLE IF NOT EXISTS public.admin_whatsapp_numbers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone TEXT NOT NULL UNIQUE,
  label TEXT DEFAULT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.admin_whatsapp_numbers ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_admin_whatsapp_numbers_active
  ON public.admin_whatsapp_numbers(is_active);
