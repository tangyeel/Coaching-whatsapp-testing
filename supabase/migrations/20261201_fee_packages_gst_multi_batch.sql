-- ============================================================================
-- Fee packages, GST on invoices, and multi-batch student membership.
--
-- A student can now sit in several batches (Science and Maths) through
-- student_batches. students.batch_id stays as the primary batch so older
-- attendance, messaging and export code keeps a stable pointer.
--
-- GST is only ever applied when the institute has a GSTIN. The invoice stores
-- the rate and tax snapshot it was raised with so a later settings change does
-- not rewrite history.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.fee_packages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institute_id UUID NOT NULL REFERENCES public.institutes(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
    period VARCHAR(20) NOT NULL DEFAULT 'monthly'
        CHECK (period IN ('monthly', 'quarterly', 'half_yearly', 'yearly', 'one_time')),
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Dropped first so this file can be re-run on a database that already has it.
DROP TRIGGER IF EXISTS set_fee_packages_updated_at ON public.fee_packages;
CREATE TRIGGER set_fee_packages_updated_at
BEFORE UPDATE ON public.fee_packages
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE INDEX IF NOT EXISTS idx_fee_packages_institute
    ON public.fee_packages(institute_id, is_active);

-- GST details live on the institute. gst_rate_percent defaults to the standard
-- 18 percent and is only used when gstin is present.
ALTER TABLE public.institutes ADD COLUMN IF NOT EXISTS gstin TEXT;
ALTER TABLE public.institutes ADD COLUMN IF NOT EXISTS gst_rate_percent NUMERIC(5, 2) NOT NULL DEFAULT 18;

ALTER TABLE public.students ADD COLUMN IF NOT EXISTS fee_package_id UUID
    REFERENCES public.fee_packages(id) ON DELETE SET NULL;

ALTER TABLE public.fee_invoices ADD COLUMN IF NOT EXISTS fee_package_id UUID
    REFERENCES public.fee_packages(id) ON DELETE SET NULL;
ALTER TABLE public.fee_invoices ADD COLUMN IF NOT EXISTS subtotal_paise BIGINT;
ALTER TABLE public.fee_invoices ADD COLUMN IF NOT EXISTS gst_rate_percent NUMERIC(5, 2);
ALTER TABLE public.fee_invoices ADD COLUMN IF NOT EXISTS gst_paise BIGINT NOT NULL DEFAULT 0;
ALTER TABLE public.fee_invoices ADD COLUMN IF NOT EXISTS gstin TEXT;

CREATE TABLE IF NOT EXISTS public.student_batches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institute_id UUID NOT NULL REFERENCES public.institutes(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    batch_id UUID NOT NULL REFERENCES public.batches(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (student_id, batch_id)
);

CREATE INDEX IF NOT EXISTS idx_student_batches_batch
    ON public.student_batches(institute_id, batch_id);
CREATE INDEX IF NOT EXISTS idx_student_batches_student
    ON public.student_batches(institute_id, student_id);

-- Existing rosters move into the join table. Runs once and is safe to repeat.
INSERT INTO public.student_batches (institute_id, student_id, batch_id)
SELECT institute_id, id, batch_id
FROM public.students
WHERE batch_id IS NOT NULL
ON CONFLICT (student_id, batch_id) DO NOTHING;

-- ============================================================================
-- RLS: memberships and packages are tenant scoped exactly like the tables they
-- extend. The API uses the service role, these policies protect direct access.
-- ============================================================================

ALTER TABLE public.fee_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_batches ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Institute admin manages fee packages" ON public.fee_packages;
CREATE POLICY "Institute admin manages fee packages"
ON public.fee_packages FOR ALL
USING (
    public.get_auth_role() = 'global_admin' OR
    (institute_id = public.get_auth_institute_id() AND public.get_auth_role() = 'institute_admin')
);

DROP POLICY IF EXISTS "Teachers read fee packages" ON public.fee_packages;
CREATE POLICY "Teachers read fee packages"
ON public.fee_packages FOR SELECT
USING (institute_id = public.get_auth_institute_id());

DROP POLICY IF EXISTS "Institute admin manages student batches" ON public.student_batches;
CREATE POLICY "Institute admin manages student batches"
ON public.student_batches FOR ALL
USING (
    public.get_auth_role() = 'global_admin' OR
    (institute_id = public.get_auth_institute_id() AND public.get_auth_role() = 'institute_admin')
);

DROP POLICY IF EXISTS "Teachers read student batches" ON public.student_batches;
CREATE POLICY "Teachers read student batches"
ON public.student_batches FOR SELECT
USING (
    institute_id = public.get_auth_institute_id() AND (
        public.get_auth_role() = 'institute_admin' OR
        batch_id IN (SELECT batch_id FROM public.teacher_batch_assignments WHERE teacher_id = auth.uid())
    )
);
