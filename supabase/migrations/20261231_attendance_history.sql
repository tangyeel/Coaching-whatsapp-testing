CREATE TABLE IF NOT EXISTS public.membership_history(
 institute_id uuid NOT NULL REFERENCES institutes ON DELETE CASCADE,
 student_id uuid NOT NULL REFERENCES students ON DELETE CASCADE,
 batch_id uuid NOT NULL REFERENCES batches ON DELETE CASCADE,
 starts_on date NOT NULL, ends_on date, source text NOT NULL,
 PRIMARY KEY(student_id,batch_id,starts_on), CHECK(ends_on IS NULL OR ends_on>=starts_on)
);
CREATE UNIQUE INDEX IF NOT EXISTS membership_open ON membership_history(student_id,batch_id) WHERE ends_on IS NULL;
ALTER TABLE membership_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON membership_history FROM public,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON membership_history TO service_role;
INSERT INTO membership_history(institute_id,student_id,batch_id,starts_on,source)
 SELECT m.institute_id,m.student_id,m.batch_id,(now() AT TIME ZONE 'Asia/Kolkata')::date,'observed'
 FROM student_batches m JOIN students s ON s.id=m.student_id WHERE s.is_active AND s.deleted_at IS NULL
 ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.track_membership() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE today date:=(now() AT TIME ZONE 'Asia/Kolkata')::date;
BEGIN
 IF TG_OP<>'INSERT' THEN
   UPDATE membership_history SET ends_on=today WHERE student_id=OLD.student_id AND batch_id=OLD.batch_id AND ends_on IS NULL;
 END IF;
 IF TG_OP<>'DELETE' THEN
   INSERT INTO membership_history(institute_id,student_id,batch_id,starts_on,source)
   SELECT NEW.institute_id,NEW.student_id,NEW.batch_id,today,'membership'
   FROM students WHERE id=NEW.student_id AND institute_id=NEW.institute_id AND is_active AND deleted_at IS NULL
   ON CONFLICT(student_id,batch_id,starts_on) DO UPDATE SET ends_on=NULL;
 END IF;
 RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS track_membership ON student_batches;
CREATE TRIGGER track_membership AFTER INSERT OR UPDATE OF student_id,batch_id OR DELETE ON student_batches
 FOR EACH ROW EXECUTE FUNCTION track_membership();
CREATE OR REPLACE FUNCTION public.track_student_activity() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NOT NEW.is_active OR NEW.deleted_at IS NOT NULL THEN
   DELETE FROM student_batches WHERE student_id=NEW.id AND institute_id=NEW.institute_id;
 ELSIF NEW.batch_id IS NOT NULL THEN
   IF NOT EXISTS(SELECT 1 FROM batches WHERE id=NEW.batch_id AND institute_id=NEW.institute_id AND is_active AND deleted_at IS NULL)
   THEN RAISE EXCEPTION 'Unavailable primary batch'; END IF;
   INSERT INTO student_batches(institute_id,student_id,batch_id) VALUES(NEW.institute_id,NEW.id,NEW.batch_id)
     ON CONFLICT(student_id,batch_id) DO NOTHING;
 END IF;
 RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS track_student_activity ON students;
CREATE TRIGGER track_student_activity AFTER INSERT OR UPDATE OF is_active,deleted_at,batch_id ON students FOR EACH ROW EXECUTE FUNCTION track_student_activity();

CREATE OR REPLACE FUNCTION public.save_roll_call(org uuid,placement uuid,day_of_class date,holiday boolean,title text,memo text,actor uuid,entries jsonb)
RETURNS public.attendance_sessions LANGUAGE plpgsql SET search_path=public AS $$
DECLARE saved attendance_sessions%ROWTYPE; previous jsonb; actor_email_address text;
BEGIN
 SELECT email INTO actor_email_address FROM profiles WHERE id=actor AND is_active AND
 (role='global_admin' OR (institute_id=org AND (role='institute_admin' OR (role='teacher' AND EXISTS(
 SELECT 1 FROM teacher_batch_assignments WHERE teacher_id=actor AND batch_id=placement AND institute_id=org)))));
 IF NOT FOUND THEN RAISE EXCEPTION 'Access denied'; END IF;
 PERFORM 1 FROM batches WHERE id=placement AND institute_id=org AND is_active AND deleted_at IS NULL FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Invalid batch'; END IF;
 INSERT INTO attendance_sessions(institute_id,batch_id,date,is_holiday,holiday_title,notes,created_by)
 VALUES(org,placement,day_of_class,holiday,CASE WHEN holiday THEN coalesce(title,'Holiday') END,memo,actor)
 ON CONFLICT(batch_id,date) DO UPDATE SET is_holiday=excluded.is_holiday,holiday_title=excluded.holiday_title,notes=excluded.notes
 RETURNING * INTO saved;
 SELECT jsonb_agg(jsonb_build_object('student_id',student_id,'status',status)) INTO previous FROM attendance_records WHERE session_id=saved.id;
 IF holiday THEN
   DELETE FROM attendance_records WHERE session_id=saved.id;
 ELSE
   IF EXISTS(SELECT 1 FROM jsonb_to_recordset(entries) r(student_id uuid,status text)
     WHERE NOT EXISTS(SELECT 1 FROM student_batches m JOIN students s ON s.id=m.student_id
      WHERE m.student_id=r.student_id AND m.batch_id=placement AND m.institute_id=org AND s.institute_id=org
      AND s.is_active AND s.deleted_at IS NULL)) THEN RAISE EXCEPTION 'Invalid roster'; END IF;
   INSERT INTO attendance_records(session_id,student_id,status)
   SELECT saved.id,r.student_id,r.status FROM jsonb_to_recordset(entries) r(student_id uuid,status text)
   ON CONFLICT(session_id,student_id) DO UPDATE SET status=excluded.status;
 END IF;
 IF previous IS NOT NULL THEN
   INSERT INTO audit_logs(institute_id,actor_id,actor_email,action,entity_type,entity_id,entity_name,metadata)
   VALUES(org,actor,actor_email_address,'attendance.corrected','attendance_session',saved.id,day_of_class::text,jsonb_build_object('previous',previous,'holiday',holiday));
 END IF;
 RETURN saved;
END $$;
REVOKE ALL ON FUNCTION public.save_roll_call(uuid,uuid,date,boolean,text,text,uuid,jsonb) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.save_roll_call(uuid,uuid,date,boolean,text,text,uuid,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.transfer_primary(org uuid,child uuid,expected uuid,destination uuid,actor uuid,reason text)
RETURNS boolean LANGUAGE plpgsql SET search_path=public AS $$
DECLARE current_batch uuid;
BEGIN
 SELECT batch_id INTO current_batch FROM students WHERE institute_id=org AND id=child AND is_active AND deleted_at IS NULL FOR UPDATE;
 IF NOT FOUND OR current_batch IS DISTINCT FROM expected OR destination=current_batch THEN RETURN false; END IF;
 PERFORM 1 FROM batches WHERE institute_id=org AND id=destination AND is_active AND deleted_at IS NULL FOR SHARE;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE students SET batch_id=destination WHERE id=child;
 INSERT INTO student_batches(institute_id,student_id,batch_id) VALUES(org,child,destination) ON CONFLICT DO NOTHING;
 IF current_batch IS NOT NULL THEN
   DELETE FROM student_batches WHERE student_id=child AND batch_id=current_batch AND institute_id=org;
   INSERT INTO student_batch_transfers(institute_id,student_id,from_batch_id,to_batch_id,transferred_by,transfer_reason)
   VALUES(org,child,current_batch,destination,actor,reason);
 END IF;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.transfer_primary(uuid,uuid,uuid,uuid,uuid,text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.transfer_primary(uuid,uuid,uuid,uuid,uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.save_marks_and_queue(org uuid,exam uuid,actor uuid,entries jsonb)
RETURNS integer LANGUAGE plpgsql SET search_path=public AS $$
DECLARE test assessments%ROWTYPE; job uuid; added integer;
BEGIN
 SELECT * INTO test FROM assessments WHERE id=exam AND institute_id=org FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Invalid exam'; END IF;
 IF EXISTS (SELECT 1 FROM jsonb_to_recordset(entries) r(student_id uuid,marks_obtained numeric)
   WHERE r.marks_obtained>test.max_marks OR NOT EXISTS(
    SELECT 1 FROM student_batches m JOIN students s ON s.id=m.student_id
    WHERE m.student_id=r.student_id AND m.batch_id=test.batch_id AND m.institute_id=org
    AND s.institute_id=org AND s.is_active AND s.deleted_at IS NULL))
 THEN RAISE EXCEPTION 'Invalid grades or roster'; END IF;
 INSERT INTO assessment_results(assessment_id,student_id,marks_obtained,grade,remarks)
 SELECT exam,r.student_id,r.marks_obtained,r.grade,r.remarks FROM jsonb_to_recordset(entries)
   r(student_id uuid,marks_obtained numeric,grade text,remarks text)
 ON CONFLICT(assessment_id,student_id) DO UPDATE SET marks_obtained=excluded.marks_obtained,grade=excluded.grade,remarks=excluded.remarks;
 INSERT INTO message_jobs(institute_id,created_by,template_key,status) VALUES(org,actor,'marks_update','processing') RETURNING id INTO job;
 INSERT INTO message_recipients(job_id,student_id,phone,status,source_kind,source_id,idempotency_key)
 SELECT job,s.id,s.guardian_phone,'pending','marks',exam,concat_ws(':',org,'marks',exam,s.id,'initial')
 FROM jsonb_to_recordset(entries) r(student_id uuid) JOIN students s ON s.id=r.student_id
 JOIN assessment_results a ON a.assessment_id=exam AND a.student_id=s.id
 WHERE a.marks_sent_at IS NULL ON CONFLICT(idempotency_key) DO NOTHING;
 GET DIAGNOSTICS added=ROW_COUNT;
 IF added=0 THEN DELETE FROM message_jobs WHERE id=job;
 ELSE UPDATE message_jobs SET total_count=added WHERE id=job; END IF;
 RETURN added;
END $$;
REVOKE ALL ON FUNCTION public.save_marks_and_queue(uuid,uuid,uuid,jsonb) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.save_marks_and_queue(uuid,uuid,uuid,jsonb) TO service_role;
