ALTER TABLE public.message_recipients
 DROP CONSTRAINT IF EXISTS message_recipients_status_check,
 ADD COLUMN IF NOT EXISTS source_kind text,
 ADD COLUMN IF NOT EXISTS source_id uuid,
 ADD COLUMN IF NOT EXISTS original_id uuid,
 ADD COLUMN IF NOT EXISTS available_at timestamptz DEFAULT now(),
 ADD COLUMN IF NOT EXISTS lease_until timestamptz,
 ADD COLUMN IF NOT EXISTS lease_owner uuid,
 ADD COLUMN IF NOT EXISTS attempts integer NOT NULL DEFAULT 0;
ALTER TABLE public.message_recipients ADD CONSTRAINT message_recipients_status_check
 CHECK(status IN ('queued','sent','delivered','read','failed','skipped','retried','held','pending','leased','sending'));
CREATE INDEX IF NOT EXISTS dispatch_due ON public.message_recipients(available_at,job_id)
 WHERE status IN ('pending','leased');
ALTER TABLE public.institutes ADD COLUMN IF NOT EXISTS dispatch_turn timestamptz;
ALTER TABLE public.institutes ADD COLUMN IF NOT EXISTS dispatch_paused boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.claim_dispatch(worker uuid)
RETURNS SETOF public.message_recipients LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF worker IS NULL THEN RAISE EXCEPTION 'worker required'; END IF;
 UPDATE message_recipients SET status='held',error_message='Check provider before retry'
 WHERE status='sending' AND lease_until < now();
 RETURN QUERY WITH candidate AS (
  SELECT r.id FROM message_recipients r JOIN message_jobs j ON j.id=r.job_id
  JOIN institutes i ON i.id=j.institute_id
  WHERE i.is_active AND NOT i.dispatch_paused AND j.status <> 'cancelled'
  AND (r.status='pending' OR (r.status='leased' AND r.lease_until < now()))
  AND r.available_at <= now() AND r.attempts<5
  ORDER BY i.dispatch_turn NULLS FIRST,r.available_at,r.id LIMIT 1 FOR UPDATE OF r SKIP LOCKED
 )
 UPDATE message_recipients r SET status='leased',lease_owner=worker,lease_until=now()+interval '90 seconds'
 FROM candidate c WHERE r.id=c.id RETURNING r.*;
 -- Rotation is advisory. A worker holding the institute lock must not stall a second claim.
 WITH turn AS (
   SELECT i.id FROM institutes i JOIN message_jobs j ON j.institute_id=i.id
   JOIN message_recipients r ON r.job_id=j.id WHERE r.lease_owner=worker AND r.status='leased'
   FOR UPDATE OF i SKIP LOCKED
 )
 UPDATE institutes SET dispatch_turn=clock_timestamp() WHERE id IN (SELECT id FROM turn);
END $$;
REVOKE ALL ON FUNCTION public.claim_dispatch(uuid) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_dispatch(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.refresh_dispatch(target uuid)
RETURNS void LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 PERFORM 1 FROM message_jobs WHERE id=target FOR UPDATE;
 UPDATE message_jobs SET success_count=t.ok,failed_count=t.bad,updated_at=now(),
 status=CASE WHEN t.waiting>0 THEN 'processing' WHEN t.bad>0 AND t.ok=0 THEN 'failed' ELSE 'completed' END
 FROM (SELECT count(*) FILTER(WHERE status IN ('sent','read','delivered')) ok,
 count(*) FILTER(WHERE status IN ('failed','held')) bad,
 count(*) FILTER(WHERE status IN ('pending','leased','sending','queued')) waiting
 FROM message_recipients WHERE job_id=target) t WHERE id=target AND status<>'cancelled';
END $$;
REVOKE ALL ON FUNCTION public.refresh_dispatch(uuid) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_dispatch(uuid) TO service_role;

-- Write the requested receipt and its pending dispatch in the same transaction.
CREATE OR REPLACE FUNCTION public.record_payment_with_receipt(
 p_institute_id uuid,p_invoice_id uuid,p_amount integer,p_payment_mode text,p_reference_no text,
 p_payment_date date,p_collected_by uuid,p_notes text,p_receipt_prefix text,p_idempotency_key text)
RETURNS TABLE(ok boolean,code text,error text,payment_id uuid,receipt_no text,duplicate boolean)
LANGUAGE plpgsql SET search_path=public AS $$
DECLARE result record; job uuid;
BEGIN
 SELECT * INTO result FROM public.record_fee_payment(p_institute_id,p_invoice_id,p_amount,p_payment_mode,
   p_reference_no,p_payment_date,p_collected_by,p_notes,p_receipt_prefix,p_idempotency_key);
 IF result.ok AND NOT result.duplicate THEN
   INSERT INTO message_jobs(institute_id,created_by,template_key,status,total_count)
   VALUES(p_institute_id,p_collected_by,'fee_paid','processing',1) RETURNING id INTO job;
   INSERT INTO message_recipients(job_id,student_id,phone,status,source_kind,source_id,idempotency_key)
   SELECT job,s.id,s.guardian_phone,'pending','receipt',p.id,
     concat_ws(':',p_institute_id,'receipt',p.id,s.id,'initial')
   FROM fee_payments p JOIN students s ON s.id=p.student_id AND s.institute_id=p_institute_id
   WHERE p.id=result.payment_id;
   IF NOT FOUND THEN RAISE EXCEPTION 'Receipt recipient unavailable'; END IF;
 END IF;
 RETURN QUERY SELECT result.ok,result.code,result.error,result.payment_id,result.receipt_no,result.duplicate;
END $$;
REVOKE ALL ON FUNCTION public.record_payment_with_receipt(uuid,uuid,integer,text,text,date,uuid,text,text,text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_payment_with_receipt(uuid,uuid,integer,text,text,date,uuid,text,text,text) TO service_role;

ALTER TABLE institutes ADD COLUMN IF NOT EXISTS fee_scan_at timestamptz;
ALTER TABLE institutes ADD COLUMN IF NOT EXISTS fee_scan_completed_at timestamptz;
-- The unique event key is the durable per-invoice cursor. Rotate institutes between pages.
CREATE OR REPLACE FUNCTION public.enqueue_fee_page()
RETURNS integer LANGUAGE plpgsql SET search_path=public AS $$
DECLARE org uuid; job uuid; added integer; today date:=(now() AT TIME ZONE 'Asia/Kolkata')::date;
BEGIN
 SELECT id INTO org FROM institutes WHERE is_active AND fee_reminder_autopilot AND NOT dispatch_paused
 AND (fee_scan_completed_at IS NULL OR (fee_scan_completed_at AT TIME ZONE 'Asia/Kolkata')::date<today)
 ORDER BY fee_scan_at NULLS FIRST,id LIMIT 1 FOR UPDATE SKIP LOCKED;
 IF org IS NULL THEN RETURN -1; END IF;
 INSERT INTO message_jobs(institute_id,template_key,status) VALUES(org,'fee_reminder','processing') RETURNING id INTO job;
 WITH eligible AS (
  SELECT f.id,f.student_id,s.guardian_phone,f.due_date,
    CASE WHEN f.notice_sent_at IS NULL THEN 'notice_sent_at' ELSE 'overdue_nudge_sent_at' END stage
  FROM fee_invoices f JOIN students s ON s.id=f.student_id AND s.institute_id=f.institute_id
  WHERE f.institute_id=org AND f.status IN ('unpaid','partial') AND s.is_active AND s.deleted_at IS NULL
    AND (f.notice_sent_at IS NULL OR (f.overdue_nudge_sent_at IS NULL AND f.due_date<=today-7))
 ), events AS (
  SELECT *,concat_ws(':',org,stage,id,student_id,'initial') event_key FROM eligible
 )
 INSERT INTO message_recipients(job_id,student_id,phone,source_kind,source_id,status,idempotency_key)
 SELECT job,e.student_id,e.guardian_phone,e.stage,e.id,'pending',e.event_key FROM events e
 WHERE NOT EXISTS(SELECT 1 FROM message_recipients r WHERE r.idempotency_key=e.event_key)
 ORDER BY e.due_date,e.id LIMIT 50 ON CONFLICT(idempotency_key) DO NOTHING;
 GET DIAGNOSTICS added=ROW_COUNT;
 IF added=0 THEN DELETE FROM message_jobs WHERE id=job;
 ELSE UPDATE message_jobs SET total_count=added WHERE id=job; END IF;
 UPDATE institutes SET fee_scan_at=clock_timestamp(),fee_scan_completed_at=CASE WHEN added<50 THEN now() ELSE fee_scan_completed_at END WHERE id=org;
 RETURN added;
END $$;
REVOKE ALL ON FUNCTION public.enqueue_fee_page() FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_fee_page() TO service_role;

-- Charge only a valid lease. A crash before this transaction leaves a recoverable lease.
ALTER TABLE message_recipients ADD COLUMN IF NOT EXISTS reserved_credits integer NOT NULL DEFAULT 0;
CREATE OR REPLACE FUNCTION public.begin_dispatch(target uuid,worker uuid,destination text,daily_limit integer)
RETURNS jsonb LANGUAGE plpgsql SET search_path=public AS $$
DECLARE org uuid; response record;
BEGIN
 SELECT j.institute_id INTO org FROM message_recipients r JOIN message_jobs j ON j.id=r.job_id
 WHERE r.id=target AND r.status='leased' AND r.lease_owner=worker AND r.lease_until>now()
 AND j.status<>'cancelled' FOR UPDATE OF r,j;
 IF NOT FOUND THEN RETURN '{"allowed":false,"code":"LEASE_LOST"}'; END IF;
 PERFORM 1 FROM institutes WHERE id=org AND is_active AND NOT dispatch_paused FOR UPDATE;
 IF NOT FOUND THEN RETURN '{"allowed":false,"code":"PAUSED"}'; END IF;
 IF daily_limit>0 AND (SELECT count(*) FROM message_recipients r JOIN message_jobs j ON j.id=r.job_id
   WHERE j.institute_id=org AND (r.sent_at>now()-interval '24 hours' OR r.status IN ('sending','held')))>=daily_limit
 THEN RETURN '{"allowed":false,"code":"SHARED_DAILY_CAP"}'; END IF;
 SELECT * INTO response FROM reserve_message_quota(org,1,1);
 IF response.allowed THEN
   UPDATE message_recipients SET status='sending',attempts=attempts+1,phone=destination,reserved_credits=1 WHERE id=target;
 END IF;
 RETURN to_jsonb(response);
END $$;
CREATE OR REPLACE FUNCTION public.finalize_dispatch(target uuid,worker uuid,outcome text,provider_id text,detail text)
RETURNS boolean LANGUAGE plpgsql SET search_path=public AS $$
DECLARE org uuid; credits integer;
BEGIN
 IF outcome NOT IN ('sent','failed','held') THEN RAISE EXCEPTION 'Invalid delivery status'; END IF;
 SELECT j.institute_id,r.reserved_credits INTO org,credits FROM message_recipients r JOIN message_jobs j ON j.id=r.job_id
 WHERE r.id=target AND r.lease_owner=worker AND r.status='sending' FOR UPDATE OF r;
 IF NOT FOUND THEN RETURN false; END IF;
 IF outcome='failed' THEN PERFORM release_message_quota(org,credits); END IF;
 UPDATE message_recipients SET status=outcome,error_message=detail,provider_message_id=provider_id,
 sent_at=CASE WHEN outcome='sent' THEN now() END,reserved_credits=CASE WHEN outcome='held' THEN credits ELSE 0 END
 WHERE id=target;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.begin_dispatch(uuid,uuid,text,integer),public.finalize_dispatch(uuid,uuid,text,text,text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.begin_dispatch(uuid,uuid,text,integer),public.finalize_dispatch(uuid,uuid,text,text,text) TO service_role;

-- Lock recipients before the job, matching begin_dispatch. In-flight sends keep their outcome.
CREATE OR REPLACE FUNCTION public.cancel_dispatch(org uuid,target uuid)
RETURNS integer LANGUAGE plpgsql SET search_path=public AS $$
DECLARE stopped integer;
BEGIN
 PERFORM r.id FROM message_recipients r JOIN message_jobs j ON j.id=r.job_id
 WHERE j.id=target AND j.institute_id=org AND r.status IN ('pending','leased')
 ORDER BY r.id FOR UPDATE OF r;
 IF NOT FOUND THEN RETURN 0; END IF;
 UPDATE message_jobs SET status='cancelled',updated_at=now()
 WHERE id=target AND institute_id=org AND status IN ('pending','processing');
 IF NOT FOUND THEN RETURN 0; END IF;
 UPDATE message_recipients SET status='skipped',lease_owner=NULL,lease_until=NULL,error_message='Cancelled by director'
 WHERE job_id=target AND status IN ('pending','leased');
 GET DIAGNOSTICS stopped=ROW_COUNT;
 RETURN stopped;
END $$;
REVOKE ALL ON FUNCTION public.cancel_dispatch(uuid,uuid) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_dispatch(uuid,uuid) TO service_role;
