-- Existing permissive policies still decide which rows an active user may access.
-- Restrict authenticated portal access even for policies based directly on auth.uid().
CREATE OR REPLACE FUNCTION public.workspace_active()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    LEFT JOIN public.institutes i ON i.id = p.institute_id
    WHERE p.id = auth.uid() AND p.is_active
      AND (p.role = 'global_admin' OR i.is_active)
  );
$$;
REVOKE ALL ON FUNCTION public.workspace_active() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.workspace_active() TO authenticated, service_role;

DO $$
DECLARE target text;
BEGIN
  FOREACH target IN ARRAY ARRAY[
    'institutes','profiles','batches','teacher_batch_assignments','students',
    'student_batches','student_batch_transfers','attendance_sessions','attendance_records',
    'assessments','assessment_results','fee_invoices','fee_payments','fee_packages',
    'message_jobs','message_recipients','admissions','audit_logs','broadcasts','message_templates'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS active_workspace ON public.%I', target);
    EXECUTE format('CREATE POLICY active_workspace ON %I.%I AS RESTRICTIVE
      FOR ALL TO authenticated USING ((SELECT public.workspace_active()))
      WITH CHECK ((SELECT public.workspace_active()))', 'public', target);
  END LOOP;
END;
$$;
