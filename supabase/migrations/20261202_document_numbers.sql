-- ============================================================================
-- Atomic invoice and receipt numbering.
--
-- Numbers used to be a random 5 digit suffix, which can collide and reads badly
-- on a printed receipt. One counter row per institute, kind and year makes the
-- sequence gapless per tenant and safe under concurrent requests.
--
-- Safe to run more than once.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.document_counters (
    institute_id UUID NOT NULL REFERENCES public.institutes(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('invoice', 'receipt')),
    year INTEGER NOT NULL,
    last_value INTEGER NOT NULL DEFAULT 0 CHECK (last_value >= 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (institute_id, kind, year)
);

-- Only the API (service role) may touch counters. Enabling RLS without any
-- policy means the anon and authenticated roles cannot read or write them.
ALTER TABLE public.document_counters ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.next_document_number(
    p_institute_id UUID,
    p_kind TEXT,
    p_year INTEGER,
    p_step INTEGER DEFAULT 1
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_last INTEGER;
    v_step INTEGER := GREATEST(COALESCE(p_step, 1), 1);
BEGIN
    INSERT INTO public.document_counters (institute_id, kind, year, last_value, updated_at)
    VALUES (p_institute_id, p_kind, p_year, v_step, NOW())
    ON CONFLICT (institute_id, kind, year) DO UPDATE
        SET last_value = public.document_counters.last_value + v_step,
            updated_at = NOW()
    RETURNING last_value INTO v_last;

    RETURN v_last;
END;
$$;

-- The counter is the only writer, so these can never be violated in practice.
-- They exist to turn any future bug into a loud error instead of a duplicate
-- receipt number in a parent's hand.
CREATE UNIQUE INDEX IF NOT EXISTS fee_invoices_institute_no_uidx
    ON public.fee_invoices(institute_id, invoice_no);
CREATE UNIQUE INDEX IF NOT EXISTS fee_payments_institute_receipt_uidx
    ON public.fee_payments(institute_id, receipt_no);

-- The fee ledger lists newest first for one tenant at a time.
CREATE INDEX IF NOT EXISTS idx_fee_invoices_ledger
    ON public.fee_invoices(institute_id, created_at DESC);
