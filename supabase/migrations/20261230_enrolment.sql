ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check CHECK(role IN ('global_admin','institute_admin','teacher','student'));
-- Guardian data goes through the server after validating a child link.
CREATE OR REPLACE FUNCTION public.workspace_active()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT EXISTS (SELECT 1 FROM public.profiles p LEFT JOIN public.institutes i ON i.id=p.institute_id
 WHERE p.id=auth.uid() AND p.is_active AND (p.role='global_admin' OR
 (p.role IN ('institute_admin','teacher') AND i.is_active)));
$$;
CREATE TABLE IF NOT EXISTS public.guardian_students(
 institute_id uuid NOT NULL REFERENCES public.institutes ON DELETE CASCADE,
 guardian_id uuid NOT NULL REFERENCES public.profiles ON DELETE CASCADE,
 student_id uuid NOT NULL REFERENCES public.students ON DELETE CASCADE,
 expires_at timestamptz NOT NULL DEFAULT now()+interval '7 days',
 accepted_at timestamptz, revoked_at timestamptz,
 PRIMARY KEY(guardian_id,student_id)
);
ALTER TABLE public.guardian_students ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.guardian_students FROM public,anon,authenticated;
GRANT ALL ON public.guardian_students TO service_role;
INSERT INTO public.guardian_students(institute_id,guardian_id,student_id,accepted_at)
 SELECT s.institute_id,p.id,s.id,now() FROM public.students s JOIN public.profiles p
 ON p.id=s.auth_user_id AND p.role='student' AND p.institute_id=s.institute_id
 ON CONFLICT DO NOTHING;

ALTER TABLE public.admissions ADD COLUMN IF NOT EXISTS student_id uuid REFERENCES public.students ON DELETE SET NULL,
 ADD COLUMN IF NOT EXISTS decided_by uuid REFERENCES public.profiles ON DELETE SET NULL,
 ADD COLUMN IF NOT EXISTS decided_at timestamptz, ADD COLUMN IF NOT EXISTS follow_up date;
CREATE OR REPLACE FUNCTION public.convert_admission(org uuid,application uuid,placement uuid,actor uuid,capacity integer,existing uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SET search_path=public AS $$
DECLARE lead admissions%ROWTYPE; enrolled uuid; email_address text;
BEGIN
 SELECT email INTO email_address FROM profiles WHERE id=actor AND role='institute_admin' AND is_active AND institute_id=org;
 IF NOT FOUND THEN RAISE EXCEPTION 'Director required'; END IF;
 PERFORM 1 FROM institutes WHERE id=org AND is_active FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Inactive institute'; END IF;
 SELECT * INTO lead FROM admissions WHERE id=application AND institute_id=org FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Application not found'; END IF;
 IF lead.status='approved' AND lead.student_id IS NOT NULL THEN RETURN lead.student_id; END IF;
 IF lead.status<>'pending' THEN RAISE EXCEPTION 'Application closed'; END IF;
 PERFORM 1 FROM batches WHERE id=placement AND institute_id=org AND is_active AND deleted_at IS NULL FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Choose an active batch'; END IF;
 IF existing IS NOT NULL THEN
  SELECT id INTO enrolled FROM students WHERE id=existing AND institute_id=org AND is_active AND deleted_at IS NULL
   AND guardian_phone=lead.parent_phone FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Existing student is unavailable'; END IF;
 ELSE
 IF capacity IS NULL OR (SELECT count(*) FROM students WHERE institute_id=org AND is_active AND deleted_at IS NULL)>=capacity THEN
 RAISE EXCEPTION 'Student capacity reached'; END IF;
 INSERT INTO students(institute_id,batch_id,full_name,guardian_name,guardian_phone)
 VALUES(org,placement,lead.student_name,lead.parent_name,lead.parent_phone) RETURNING id INTO enrolled;
 END IF;
 INSERT INTO student_batches(institute_id,batch_id,student_id) VALUES(org,placement,enrolled) ON CONFLICT DO NOTHING;
 UPDATE admissions SET student_id=enrolled,batch_id=placement,status='approved',decided_by=actor,decided_at=now() WHERE id=application;
 INSERT INTO audit_logs(institute_id,actor_id,actor_email,action,entity_type,entity_id,entity_name,metadata)
 VALUES(org,actor,email_address,'admission.approved','admission',application,lead.student_name,jsonb_build_object('student_id',enrolled));
 RETURN enrolled;
END $$;
REVOKE ALL ON FUNCTION public.convert_admission(uuid,uuid,uuid,uuid,integer,uuid) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.convert_admission(uuid,uuid,uuid,uuid,integer,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.audit_guardian_acceptance() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.accepted_at IS NOT NULL AND OLD.accepted_at IS NULL THEN
  INSERT INTO audit_logs(institute_id,actor_id,actor_email,action,entity_type,entity_id,entity_name,metadata)
  SELECT NEW.institute_id,p.id,p.email,'guardian.accepted','student',NEW.student_id,s.full_name,'{}'::jsonb
  FROM profiles p JOIN students s ON s.id=NEW.student_id WHERE p.id=NEW.guardian_id;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guardian_accepted ON guardian_students;
CREATE TRIGGER guardian_accepted AFTER UPDATE OF accepted_at ON guardian_students
 FOR EACH ROW EXECUTE FUNCTION public.audit_guardian_acceptance();
