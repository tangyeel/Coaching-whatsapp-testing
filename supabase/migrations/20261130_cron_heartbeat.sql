-- ==============================================================================
-- CRON HEARTBEATS
-- One row per scheduled job. The prune cron reads these and pages the operator
-- when a daily job has not run for more than 26 hours.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.cron_runs (
  key TEXT PRIMARY KEY,
  last_run_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  alerted_at TIMESTAMPTZ
);

-- Only the service role touches this table. RLS is enabled with no policy, so
-- anon and authenticated keys cannot read or write it.
ALTER TABLE public.cron_runs ENABLE ROW LEVEL SECURITY;
