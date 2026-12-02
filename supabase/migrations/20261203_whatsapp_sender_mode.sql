-- ============================================================================
-- Per-institute WhatsApp sender mode.
--
--   shared  One CoachingPulse number and Meta app for every institute. The
--           credentials live in the server environment, so onboarding needs no
--           Meta work from the school.
--   custom  The institute's own number and display name, sent through its own
--           Gupshup app (or its own Meta token on older rows).
--
-- Existing rows are backfilled from the credentials they already have, so no
-- live institute changes the name its parents see.
--
-- Safe to run more than once.
-- ============================================================================

ALTER TABLE public.institutes
    ADD COLUMN IF NOT EXISTS whatsapp_sender_mode VARCHAR(20);

UPDATE public.institutes
SET whatsapp_sender_mode = CASE
        WHEN (gupshup_api_key IS NOT NULL AND gupshup_app_name IS NOT NULL)
          OR (whatsapp_token IS NOT NULL AND phone_number_id IS NOT NULL)
        THEN 'custom'
        ELSE 'shared'
    END
WHERE whatsapp_sender_mode IS NULL;

ALTER TABLE public.institutes
    ALTER COLUMN whatsapp_sender_mode SET DEFAULT 'shared';

ALTER TABLE public.institutes
    ALTER COLUMN whatsapp_sender_mode SET NOT NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'institutes_whatsapp_sender_mode_check'
    ) THEN
        ALTER TABLE public.institutes
            ADD CONSTRAINT institutes_whatsapp_sender_mode_check
            CHECK (whatsapp_sender_mode IN ('shared', 'custom'));
    END IF;
END
$$;

-- The shared number routes inbound messages by parent phone, so the senders we
-- look up per message need to be cheap to find. Partial indexes keep the table
-- small because most guardians share one number across siblings.
CREATE INDEX IF NOT EXISTS idx_students_guardian_phone
    ON public.students (institute_id, guardian_phone)
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_students_student_phone
    ON public.students (institute_id, student_phone)
    WHERE deleted_at IS NULL;
