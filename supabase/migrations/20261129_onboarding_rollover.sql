-- Trial lifecycle, institute-wide onboarding state, enrollment fee capture,
-- and academic-year rollover support.
--
-- Storage note: three nullable columns and one small partial index. No new
-- tables, so this stays inside a free-tier database comfortably.

ALTER TABLE public.institutes
  ADD COLUMN IF NOT EXISTS whatsapp_verified_at TIMESTAMPTZ DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS onboarding_dismissed_at TIMESTAMPTZ DEFAULT NULL;

ALTER TABLE public.students
  ADD COLUMN IF NOT EXISTS monthly_fee_paise INTEGER DEFAULT NULL;

-- Duplicate and sibling lookups query by guardian phone inside one institute.
CREATE INDEX IF NOT EXISTS idx_students_guardian_phone
  ON public.students (institute_id, guardian_phone)
  WHERE deleted_at IS NULL;

-- Rollover filters active batches of one institute by academic year.
CREATE INDEX IF NOT EXISTS idx_batches_institute_academic_year
  ON public.batches (institute_id, academic_year)
  WHERE deleted_at IS NULL;
