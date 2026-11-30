-- ==============================================================================
-- OPS ROUND 2: TRIAL REMINDER STAMP
-- One email is sent two days before a manual trial ends; this stamp keeps the
-- daily cron from repeating it. Clearing or changing the trial date resets it.
-- ==============================================================================

ALTER TABLE public.institutes
  ADD COLUMN IF NOT EXISTS trial_reminder_sent_at TIMESTAMPTZ DEFAULT NULL;
