ALTER TABLE admissions ADD COLUMN lead_source text NOT NULL DEFAULT 'website',
 ADD COLUMN stage text NOT NULL DEFAULT 'new', ADD COLUMN demo_at timestamptz,
 ADD COLUMN loss_reason text, ADD COLUMN last_contact date;
UPDATE admissions SET lead_source='unknown',
 stage=CASE status WHEN 'approved' THEN 'enrolled' WHEN 'rejected' THEN 'lost' ELSE 'new' END;
CREATE INDEX admissions_follow_up ON admissions(institute_id,follow_up) WHERE status='pending';
CREATE OR REPLACE FUNCTION public.admission_stage() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF new.status='approved' THEN new.stage:='enrolled';
 ELSIF new.status='rejected' THEN new.stage:='lost'; END IF;
 RETURN new;
END $$;
CREATE TRIGGER sync_stage BEFORE UPDATE OF status ON admissions FOR EACH ROW EXECUTE FUNCTION admission_stage();

ALTER TABLE institutes ADD COLUMN monthly_reports_from date;
CREATE TABLE monthly_reports(
 institute_id uuid NOT NULL REFERENCES institutes ON DELETE CASCADE,
 student_id uuid NOT NULL REFERENCES students ON DELETE CASCADE,
 period date NOT NULL,
 present int NOT NULL, sessions int NOT NULL, scores jsonb NOT NULL,
 published_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(institute_id,student_id,period)
);
ALTER TABLE monthly_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON monthly_reports FROM PUBLIC,anon,authenticated;
GRANT ALL ON monthly_reports TO service_role;

-- Keep the month cursor until the entire snapshot commits. Include recorded observations only.
CREATE OR REPLACE FUNCTION public.publish_monthly_reports(run_day date DEFAULT (now() AT TIME ZONE 'Asia/Kolkata')::date)
RETURNS integer LANGUAGE plpgsql SET search_path=public AS $$
DECLARE tenant record; first_day date; next_day date; inserted int; total int:=0;
BEGIN
 FOR tenant IN SELECT id,monthly_reports_from FROM institutes WHERE is_active
    AND billing_status NOT IN ('paused','stopped') AND (trial_ends_at IS NULL OR trial_ends_at>=now())
    AND (auto_renew OR current_period_end IS NULL OR current_period_end>run_day)
    AND monthly_reports_from<date_trunc('month',run_day)::date
    ORDER BY monthly_reports_from,id LIMIT 10 FOR UPDATE SKIP LOCKED
 LOOP
   first_day:=tenant.monthly_reports_from;
   next_day:=(first_day+interval '1 month')::date;
   WITH roll AS (
     SELECT r.student_id,count(*) FILTER(WHERE r.status='present') AS attended,count(*) AS sessions
     FROM attendance_records r JOIN attendance_sessions a ON a.id=r.session_id
     WHERE a.institute_id=tenant.id AND NOT a.is_holiday AND a.date>=first_day AND a.date<next_day
     GROUP BY r.student_id
   ), grades AS (
     SELECT r.student_id,jsonb_agg(jsonb_build_object('title',a.title,'subject',a.subject,
       'score',r.marks_obtained,'max',a.max_marks,'date',a.date) ORDER BY a.date,a.id) AS scores
     FROM assessment_results r JOIN assessments a ON a.id=r.assessment_id
     WHERE a.institute_id=tenant.id AND a.date>=first_day AND a.date<next_day
     GROUP BY r.student_id
   )
   INSERT INTO monthly_reports(institute_id,student_id,period,present,sessions,scores)
   SELECT tenant.id,s.id,first_day,coalesce(r.attended,0),coalesce(r.sessions,0),coalesce(g.scores,'[]'::jsonb)
   FROM students s LEFT JOIN roll r ON r.student_id=s.id LEFT JOIN grades g ON g.student_id=s.id
   WHERE s.institute_id=tenant.id AND s.is_active AND s.deleted_at IS NULL AND (r.sessions>0 OR g.scores IS NOT NULL)
   ON CONFLICT DO NOTHING;
   GET DIAGNOSTICS inserted=ROW_COUNT;
   total:=total+inserted;
   UPDATE institutes SET monthly_reports_from=next_day WHERE id=tenant.id;
 END LOOP;
 RETURN total;
END $$;
REVOKE ALL ON FUNCTION publish_monthly_reports(date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION publish_monthly_reports(date) TO service_role;

ALTER TABLE subscriptions ADD COLUMN collected_at timestamptz;
CREATE OR REPLACE FUNCTION public.stamp_subscription_payment() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF new.status='paid' AND (TG_OP='INSERT' OR old.status<>'paid') THEN new.collected_at:=now(); END IF;
 RETURN new;
END $$;
CREATE TRIGGER stamp_payment BEFORE INSERT OR UPDATE OF status ON subscriptions
 FOR EACH ROW EXECUTE FUNCTION stamp_subscription_payment();

CREATE TABLE platform_expenses(
 id uuid PRIMARY KEY, recorded_by uuid NOT NULL REFERENCES profiles,
 category text NOT NULL, description text NOT NULL, amount_paise bigint NOT NULL CHECK(amount_paise>0),
 paid_on date NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX platform_expenses_date ON platform_expenses(paid_on);
ALTER TABLE platform_expenses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON platform_expenses FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON platform_expenses TO service_role;

-- Record the event and the preference together so a failed write is retryable.
CREATE OR REPLACE FUNCTION public.apply_consent_event(event_key text,scope text,org uuid,tail text,blocked boolean)
RETURNS boolean LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF tail !~ '^[0-9]{10}$' OR scope IS DISTINCT FROM coalesce(org::text,'shared') THEN
   RAISE EXCEPTION 'Invalid consent scope';
 END IF;
 INSERT INTO whatsapp_webhook_events(message_id) VALUES(event_key) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RETURN false; END IF;
 IF blocked THEN
   INSERT INTO whatsapp_opt_outs(scope_key,phone_tail,institute_id) VALUES(scope,tail,org)
   ON CONFLICT(scope_key,phone_tail) DO UPDATE SET opted_out_at=now();
 ELSE DELETE FROM whatsapp_opt_outs WHERE scope_key=scope AND phone_tail=tail;
 END IF;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION apply_consent_event(text,text,uuid,text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION apply_consent_event(text,text,uuid,text,boolean) TO service_role;
