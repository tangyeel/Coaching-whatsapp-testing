CREATE TABLE public.fee_schedules(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 institute_id uuid NOT NULL REFERENCES public.institutes ON DELETE CASCADE,
 student_id uuid NOT NULL REFERENCES public.students ON DELETE CASCADE,
 created_by uuid REFERENCES public.profiles ON DELETE SET NULL,
 title text NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 100),
 terms jsonb NOT NULL,
 instalments jsonb NOT NULL CHECK(jsonb_array_length(instalments) BETWEEN 1 AND 36),
 state text NOT NULL DEFAULT 'active' CHECK(state IN ('active','paused','stopped','completed')),
 next_index integer NOT NULL DEFAULT 0,
 next_due date,
 created_at timestamptz NOT NULL DEFAULT now(),
 failure_code text,
 UNIQUE(institute_id,id)
);
CREATE UNIQUE INDEX schedule_active_name ON fee_schedules(institute_id,student_id,lower(trim(title)))
 WHERE state IN ('active','paused');
CREATE INDEX schedule_due ON fee_schedules(next_due,institute_id) WHERE state='active';
ALTER TABLE fee_schedules ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON fee_schedules FROM PUBLIC,anon,authenticated;
GRANT ALL ON fee_schedules TO service_role;
ALTER TABLE fee_invoices ADD COLUMN schedule_id uuid, ADD COLUMN instalment integer,
 ADD CONSTRAINT scheduled_invoice_scope FOREIGN KEY(institute_id,schedule_id)
 REFERENCES fee_schedules(institute_id,id);
CREATE UNIQUE INDEX one_scheduled_invoice ON fee_invoices(schedule_id,instalment) WHERE schedule_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.manage_fee_schedule(org uuid,actor uuid,action text,
 target uuid, child uuid DEFAULT NULL, label text DEFAULT NULL, settings jsonb DEFAULT NULL, items jsonb DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SET search_path=public AS $$
DECLARE email_address text;
BEGIN
 PERFORM 1 FROM institutes WHERE id=org AND is_active FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Inactive institute'; END IF;
 SELECT email INTO email_address FROM profiles WHERE id=actor AND is_active AND role='institute_admin' AND institute_id=org;
 IF NOT FOUND THEN RAISE EXCEPTION 'Admin required'; END IF;
 IF action='create' THEN
   PERFORM 1 FROM students WHERE id=child AND institute_id=org AND is_active AND deleted_at IS NULL FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Inactive student'; END IF;
   IF (items->0->>'date')::date < (now() AT TIME ZONE 'Asia/Kolkata')::date THEN RAISE EXCEPTION 'Past due date'; END IF;
   IF EXISTS (SELECT 1 FROM fee_invoices i WHERE i.institute_id=org AND i.student_id=child
       AND lower(trim(i.title))=lower(trim(label)) AND i.status<>'cancelled'
       AND i.due_date IN (SELECT (item->>'date')::date FROM jsonb_array_elements(items) item))
     THEN RAISE EXCEPTION 'Invoice already exists'; END IF;
   INSERT INTO fee_schedules(id,institute_id,student_id,created_by,title,terms,instalments,next_due)
   VALUES(target,org,child,actor,trim(label),settings,items,(items->0->>'date')::date);
 ELSIF action IN ('pause','resume','stop') THEN
   UPDATE fee_schedules SET state=CASE action WHEN 'pause' THEN 'paused' WHEN 'resume' THEN 'active' ELSE 'stopped' END,
     failure_code=NULL
   WHERE id=target AND institute_id=org AND
     ((action='pause' AND state='active') OR (action='resume' AND state='paused')
        OR (action='stop' AND state IN ('active','paused')));
   IF NOT FOUND THEN RAISE EXCEPTION 'Schedule changed'; END IF;
 ELSE RAISE EXCEPTION 'Unknown operation'; END IF;
 INSERT INTO audit_logs(institute_id,actor_id,actor_email,action,entity_type,entity_id)
 VALUES(org,actor,email_address,'fee_schedule.'||action,'fee_schedule',target);
END $$;

-- Each locked schedule is its own durable cursor. Failure of one student must not block the rest.
CREATE OR REPLACE FUNCTION public.issue_due_fees(run_day date DEFAULT (now() AT TIME ZONE 'Asia/Kolkata')::date)
RETURNS jsonb LANGUAGE plpgsql SET search_path=public AS $$
DECLARE plan fee_schedules%ROWTYPE; entry jsonb; prefix text; serial integer; doc uuid;
 issued int:=0; held int:=0; stopped int:=0; yr integer:=extract(year FROM run_day);
BEGIN
 FOR plan IN SELECT s.* FROM fee_schedules s JOIN institutes i ON i.id=s.institute_id
  WHERE s.state='active' AND s.next_due<=run_day AND i.is_active AND i.billing_status NOT IN ('paused','stopped')
    AND (i.trial_ends_at IS NULL OR i.trial_ends_at>=now())
    AND (i.auto_renew OR i.current_period_end IS NULL OR i.current_period_end>(now() AT TIME ZONE 'Asia/Kolkata')::date)
  ORDER BY s.next_due,s.institute_id,s.id LIMIT 100 FOR UPDATE OF s SKIP LOCKED
 LOOP
  BEGIN
   PERFORM 1 FROM students WHERE id=plan.student_id AND institute_id=plan.institute_id
     AND is_active AND deleted_at IS NULL FOR UPDATE;
   IF NOT FOUND THEN
     UPDATE fee_schedules SET state='stopped',failure_code='inactive_student' WHERE id=plan.id;
     stopped:=stopped+1;
     CONTINUE;
   END IF;
   IF EXISTS (SELECT 1 FROM fee_invoices WHERE institute_id=plan.institute_id AND student_id=plan.student_id
     AND due_date=plan.next_due AND lower(trim(title))=lower(trim(plan.title)) AND status<>'cancelled')
     THEN RAISE EXCEPTION 'Duplicate invoice'; END IF;
   entry:=plan.instalments->plan.next_index;
   SELECT upper(trim(invoice_prefix)) INTO prefix FROM institutes WHERE id=plan.institute_id;
   serial:=next_document_number(plan.institute_id,'invoice',yr,1);
   INSERT INTO fee_invoices(institute_id,student_id,invoice_no,title,due_date,amount_due,subtotal_paise,
     gst_paise,gst_rate_percent,gstin,created_by,schedule_id,instalment)
   VALUES(plan.institute_id,plan.student_id,concat_ws('-',prefix,yr,lpad(serial::text,greatest(5,length(serial::text)),'0')),
     plan.title,plan.next_due,(entry->>'total')::bigint,(entry->>'subtotal')::bigint,
     (entry->>'gst')::bigint,nullif((entry->>'rate')::numeric,0),entry->>'gstin',plan.created_by,plan.id,plan.next_index+1)
     RETURNING id INTO doc;
   UPDATE fee_schedules SET next_index=next_index+1,next_due=(instalments->(next_index+1)->>'date')::date,
     state=CASE WHEN next_index+1=jsonb_array_length(instalments) THEN 'completed' ELSE 'active' END
     WHERE id=plan.id;
   INSERT INTO audit_logs(institute_id,actor_email,action,entity_type,entity_id,metadata)
    VALUES(plan.institute_id,'system','fee_schedule.issued','invoice',doc,jsonb_build_object('schedule_id',plan.id));
   issued:=issued+1;
  EXCEPTION WHEN OTHERS THEN
   UPDATE fee_schedules SET state='paused',failure_code=SQLSTATE WHERE id=plan.id;
   held:=held+1;
  END;
 END LOOP;
 RETURN jsonb_build_object('issued',issued,'held',held,'stopped',stopped);
END $$;
REVOKE ALL ON FUNCTION manage_fee_schedule(uuid,uuid,text,uuid,uuid,text,jsonb,jsonb),issue_due_fees(date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION manage_fee_schedule(uuid,uuid,text,uuid,uuid,text,jsonb,jsonb),issue_due_fees(date) TO service_role;
