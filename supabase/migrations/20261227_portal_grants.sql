-- Portal mutations go through the authorized server routes.
DO $$
DECLARE target text;
BEGIN
  FOREACH target IN ARRAY ARRAY[
    'institutes','profiles','batches','teacher_batch_assignments','students',
    'student_batches','student_batch_transfers','attendance_sessions','attendance_records',
    'assessments','assessment_results','fee_invoices','fee_payments','fee_packages',
    'message_jobs','message_recipients','admissions','audit_logs','broadcasts','message_templates',
    'plan_defaults','demo_requests','subscriptions','provider_alerts','cron_runs',
    'document_counters','whatsapp_webhook_events','admin_whatsapp_numbers','whatsapp_opt_outs','rate_limits'
  ] LOOP
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated',target);
    EXECUTE format('GRANT ALL ON TABLE public.%I TO service_role',target);
  END LOOP;
END;
$$;
DROP POLICY IF EXISTS "Teachers read fee packages" ON public.fee_packages;
DROP POLICY IF EXISTS "Teachers see students in assigned batches" ON public.students;
CREATE POLICY assigned_student_read ON public.students FOR SELECT TO authenticated
USING (deleted_at IS NULL AND institute_id=public.get_auth_institute_id()
  AND public.get_auth_role()='teacher' AND EXISTS (
    SELECT 1 FROM public.student_batches sb JOIN public.teacher_batch_assignments a
      ON a.batch_id=sb.batch_id AND a.institute_id=sb.institute_id
    WHERE sb.student_id=students.id AND sb.institute_id=students.institute_id AND a.teacher_id=auth.uid()
  ));
GRANT SELECT ON public.batches, public.teacher_batch_assignments, public.student_batches,
  public.attendance_sessions, public.attendance_records, public.assessments, public.assessment_results,
  public.fee_packages, public.fee_invoices, public.fee_payments TO authenticated;
GRANT SELECT (id,full_name) ON public.profiles TO authenticated;
GRANT SELECT (id,institute_id,full_name,roll_no,guardian_name,guardian_phone,batch_id,deleted_at,is_active)
  ON public.students TO authenticated;
GRANT SELECT (id,name,logo_url,banner_color) ON public.institutes TO authenticated;
