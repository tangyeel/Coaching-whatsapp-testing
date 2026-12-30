ALTER TABLE public.profiles DROP CONSTRAINT profiles_role_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check
 CHECK(role IN ('global_admin','institute_admin','teacher','student','accountant','receptionist'));

CREATE TABLE public.staff_invitations (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  institute_id uuid NOT NULL REFERENCES public.institutes(id) ON DELETE CASCADE,
  invited_by uuid NOT NULL REFERENCES public.profiles(id),
  expires_at timestamptz NOT NULL DEFAULT now()+interval '1 hour',
  accepted_at timestamptz,
  revoked_at timestamptz
);
ALTER TABLE public.staff_invitations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.staff_invitations FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.staff_invitations TO service_role;

-- Serialize invitation, activation and removal against the same tenant row.
CREATE OR REPLACE FUNCTION public.staff_change(org uuid,actor uuid,target uuid,operation text,
 staff_role text DEFAULT NULL, staff_name text DEFAULT NULL, staff_email text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SET search_path=public AS $$
DECLARE caller text; subject profiles%ROWTYPE;
BEGIN
 PERFORM 1 FROM institutes WHERE id=org AND is_active FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Inactive institute'; END IF;
 IF operation='accept' THEN
   SELECT * INTO subject FROM profiles WHERE id=target AND id=actor AND institute_id=org
     AND NOT is_active AND lower(email)=lower(staff_email) FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Invalid invitation'; END IF;
   UPDATE staff_invitations i SET accepted_at=now()
    WHERE i.user_id=target AND i.institute_id=org AND i.accepted_at IS NULL
      AND i.revoked_at IS NULL AND i.expires_at>clock_timestamp()
      AND EXISTS (SELECT 1 FROM profiles p WHERE p.id=i.invited_by AND p.is_active
                   AND p.role='institute_admin' AND p.institute_id=org);
   IF NOT FOUND THEN RAISE EXCEPTION 'Invitation expired'; END IF;
   UPDATE profiles SET is_active=true,password_changed=true WHERE id=target;
   caller:=subject.email;
 ELSE
   SELECT email INTO caller FROM profiles WHERE id=actor AND institute_id=org AND is_active AND role='institute_admin';
   IF NOT FOUND THEN RAISE EXCEPTION 'Admin required'; END IF;
   IF operation='invite' AND staff_role IN ('institute_admin','accountant','receptionist') THEN
     INSERT INTO profiles(id,institute_id,role,email,full_name,is_active,password_changed)
      VALUES(target,org,staff_role,staff_email,staff_name,false,false);
     INSERT INTO staff_invitations(user_id,institute_id,invited_by) VALUES(target,org,actor);
   ELSIF operation='revoke' THEN
     SELECT * INTO subject FROM profiles WHERE id=target AND institute_id=org
       AND role IN ('institute_admin','accountant','receptionist') FOR UPDATE;
     IF NOT FOUND THEN RAISE EXCEPTION 'Unknown staff'; END IF;
     IF subject.role='institute_admin' AND subject.is_active AND NOT EXISTS
       (SELECT 1 FROM profiles WHERE institute_id=org AND role='institute_admin' AND is_active AND id<>target)
       THEN RAISE EXCEPTION 'Last administrator'; END IF;
     UPDATE profiles SET is_active=false WHERE id=target;
     UPDATE staff_invitations SET revoked_at=now() WHERE institute_id=org AND revoked_at IS NULL
       AND (user_id=target OR (invited_by=target AND accepted_at IS NULL));
   ELSE
     RAISE EXCEPTION 'Invalid staff change';
   END IF;
 END IF;
 INSERT INTO audit_logs(institute_id,actor_id,actor_email,action,entity_type,entity_id,metadata)
 VALUES(org,actor,caller,'staff.'||operation,'profile',target,jsonb_build_object('role',coalesce(subject.role,staff_role)));
END $$;
REVOKE ALL ON FUNCTION public.staff_change(uuid,uuid,uuid,text,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.staff_change(uuid,uuid,uuid,text,text,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.convert_admission(org uuid,application uuid,placement uuid,actor uuid,capacity integer,existing uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SET search_path=public AS $$
DECLARE lead admissions%ROWTYPE; enrolled uuid; email_address text;
BEGIN
 SELECT email INTO email_address FROM profiles WHERE id=actor AND role IN ('institute_admin','receptionist') AND is_active AND institute_id=org;
 IF NOT FOUND THEN RAISE EXCEPTION 'Admissions access required'; END IF;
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
