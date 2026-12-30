CREATE TABLE IF NOT EXISTS public.reversed_payment_keys (
  institute_id uuid REFERENCES public.institutes ON DELETE CASCADE,
  attempt text, PRIMARY KEY(institute_id,attempt)
);
ALTER TABLE public.reversed_payment_keys ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.reversed_payment_keys FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.record_fee_payment(
  p_institute_id UUID,
  p_invoice_id UUID,
  p_amount INTEGER,
  p_payment_mode TEXT,
  p_reference_no TEXT,
  p_payment_date DATE,
  p_collected_by UUID,
  p_notes TEXT,
  p_receipt_prefix TEXT DEFAULT 'REC',
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS TABLE (
  ok BOOLEAN,
  code TEXT,
  error TEXT,
  payment_id UUID,
  receipt_no TEXT,
  duplicate BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing RECORD;
  v_inv RECORD;
  v_remaining BIGINT;
  v_year INTEGER := EXTRACT(YEAR FROM CURRENT_DATE)::INTEGER;
  v_seq INTEGER;
  v_receipt TEXT;
  v_new_id UUID;
BEGIN
  IF NULLIF(trim(p_idempotency_key),'') IS NULL THEN
    RETURN QUERY SELECT false,'KEY_REQUIRED'::text,'Payment attempt required'::text,NULL::uuid,NULL::text,false;
    RETURN;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_institute_id::text || trim(p_idempotency_key),0));
  IF EXISTS (SELECT 1 FROM public.reversed_payment_keys WHERE institute_id=p_institute_id AND attempt=trim(p_idempotency_key)) THEN
    RETURN QUERY SELECT false,'CONFLICT'::text,'Receipt already reversed'::text,NULL::uuid,NULL::text,false;
    RETURN;
  END IF;
  IF p_idempotency_key IS NOT NULL THEN
    SELECT fp.* INTO v_existing
    FROM public.fee_payments fp
    WHERE fp.institute_id = p_institute_id
      AND fp.idempotency_key = trim(p_idempotency_key)
    LIMIT 1;

    IF FOUND THEN
      IF v_existing.invoice_id <> p_invoice_id OR v_existing.amount <> p_amount
         OR v_existing.payment_mode <> lower(trim(p_payment_mode))
         OR v_existing.reference_no IS DISTINCT FROM NULLIF(trim(p_reference_no),'')
         OR v_existing.payment_date <> coalesce(p_payment_date,current_date)
         OR v_existing.collected_by IS DISTINCT FROM p_collected_by THEN
        RETURN QUERY SELECT false,'CONFLICT'::text,'Payment details changed. Reconcile the original receipt.'::text,NULL::uuid,NULL::text,false;
        RETURN;
      END IF;
      RETURN QUERY SELECT true, 'DUPLICATE'::TEXT, NULL::TEXT, v_existing.id, v_existing.receipt_no::text, true;
      RETURN;
    END IF;
  END IF;

  SELECT id, student_id, amount_due, COALESCE(amount_paid, 0) AS amount_paid, status
  INTO v_inv
  FROM public.fee_invoices
  WHERE id = p_invoice_id
    AND institute_id = p_institute_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'NOT_FOUND'::TEXT, 'Invoice not found in your institute'::TEXT, NULL::UUID, NULL::TEXT, false;
    RETURN;
  END IF;

  IF v_inv.status = 'cancelled' THEN
    RETURN QUERY SELECT false, 'CANCELLED'::TEXT, 'Cannot record a payment against a cancelled invoice.'::TEXT, NULL::UUID, NULL::TEXT, false;
    RETURN;
  END IF;

  v_remaining := GREATEST(0, v_inv.amount_due - v_inv.amount_paid);
  IF v_remaining <= 0 OR v_inv.status = 'paid' THEN
    RETURN QUERY SELECT false, 'ALREADY_PAID'::TEXT, 'This invoice is already fully paid.'::TEXT, NULL::UUID, NULL::TEXT, false;
    RETURN;
  END IF;

  IF p_amount <= 0 OR p_amount > v_remaining THEN
    RETURN QUERY SELECT false, 'OVERPAYMENT'::TEXT,
      format('Payment exceeds remaining balance of Rs %s.', trim(to_char(v_remaining / 100.0, 'FM999999990.00'))),
      NULL::UUID, NULL::TEXT, false;
    RETURN;
  END IF;

  v_seq := public.next_document_number(p_institute_id, 'receipt', v_year, 1);
  v_receipt := format('%s-%s-%s', COALESCE(NULLIF(trim(p_receipt_prefix), ''), 'REC'), v_year, lpad(v_seq::TEXT, 5, '0'));

  INSERT INTO public.fee_payments (
    institute_id,
    invoice_id,
    student_id,
    receipt_no,
    amount,
    payment_mode,
    reference_no,
    payment_date,
    collected_by,
    notes,
    idempotency_key
  )
  VALUES (
    p_institute_id,
    p_invoice_id,
    v_inv.student_id,
    v_receipt,
    p_amount,
    lower(trim(p_payment_mode)),
    NULLIF(trim(COALESCE(p_reference_no, '')), ''),
    COALESCE(p_payment_date, CURRENT_DATE),
    p_collected_by,
    NULLIF(trim(COALESCE(p_notes, '')), ''),
    NULLIF(trim(COALESCE(p_idempotency_key, '')), '')
  )
  RETURNING id INTO v_new_id;


  INSERT INTO public.audit_logs(institute_id,actor_id,actor_email,action,entity_type,entity_id,entity_name,metadata)
    SELECT p_institute_id,id,email,'payment.recorded','payment',v_new_id,v_receipt,
      jsonb_build_object('amount',p_amount,'invoice_id',p_invoice_id,'student_id',v_inv.student_id,'payment_mode',p_payment_mode)
    FROM public.profiles WHERE id=p_collected_by;
  RETURN QUERY SELECT true,'OK'::text,NULL::text,v_new_id,v_receipt,false;
END;
$$;

CREATE OR REPLACE FUNCTION public.reverse_fee_payment(org uuid, payment uuid, actor uuid, reason text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE p public.fee_payments;
BEGIN
  SELECT * INTO p FROM public.fee_payments WHERE id=payment AND institute_id=org;
  IF NOT FOUND THEN RETURN false; END IF;
  IF p.idempotency_key IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(org::text || p.idempotency_key,0));
  END IF;
  PERFORM 1 FROM public.fee_invoices WHERE id=p.invoice_id AND institute_id=org FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  DELETE FROM public.fee_payments WHERE id=p.id AND institute_id=org;
  IF NOT FOUND THEN RETURN false; END IF;
  IF p.idempotency_key IS NOT NULL THEN
    INSERT INTO public.reversed_payment_keys VALUES(org,p.idempotency_key);
  END IF;
  INSERT INTO public.audit_logs(institute_id,actor_id,actor_email,action,entity_type,entity_id,entity_name,metadata)
    SELECT org,id,email,'payment.reversed','payment',p.id,p.receipt_no,
      jsonb_build_object('amount',p.amount,'invoice_id',p.invoice_id,'student_id',p.student_id,'payment_mode',p.payment_mode,'reason',reason)
    FROM public.profiles WHERE id=actor;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.reverse_fee_payment(uuid,uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reverse_fee_payment(uuid,uuid,uuid,text) TO service_role;
