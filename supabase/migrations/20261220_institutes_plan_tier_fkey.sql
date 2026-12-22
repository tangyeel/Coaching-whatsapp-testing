-- ==============================================================================
-- INSTITUTES.PLAN_TIER -> PLAN_DEFAULTS.TIER FOREIGN KEY
-- PostgREST needs a real foreign key to embed plan_defaults inside institutes.
-- Without it, queries such as `select=*,plan_defaults(*)` fail with PGRST200.
-- ==============================================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'institutes_plan_tier_fkey'
      AND conrelid = 'public.institutes'::regclass
  ) THEN
    ALTER TABLE public.institutes
      ADD CONSTRAINT institutes_plan_tier_fkey
      FOREIGN KEY (plan_tier)
      REFERENCES public.plan_defaults(tier)
      ON UPDATE CASCADE;
  END IF;
END$$;

NOTIFY pgrst, 'reload schema';
