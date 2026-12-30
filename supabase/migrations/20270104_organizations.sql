-- One read-only owner grant per group. Never use membership to authorize local writes.
CREATE TABLE public.organizations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 name text NOT NULL CHECK(length(trim(name)) BETWEEN 2 AND 80),
 owner_id uuid REFERENCES profiles(id) ON DELETE SET NULL
);
CREATE TABLE public.organization_branches (
 institute_id uuid PRIMARY KEY REFERENCES institutes(id) ON DELETE CASCADE,
 organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE
);
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_branches ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON organizations,organization_branches FROM public,anon,authenticated;
GRANT SELECT,INSERT,DELETE ON organizations,organization_branches TO service_role;

CREATE OR REPLACE FUNCTION public.change_organization(actor uuid, group_id uuid, label text, owner_user uuid, branches uuid[])
RETURNS uuid LANGUAGE plpgsql SET search_path=public AS $$
DECLARE operator_email text;
BEGIN
 SELECT email INTO STRICT operator_email FROM profiles WHERE id=actor AND role='global_admin' AND is_active FOR SHARE;
 IF group_id IS NULL THEN
   IF coalesce(cardinality(branches),0)<2 THEN RAISE EXCEPTION 'Select two or more branches'; END IF;
   PERFORM id FROM institutes WHERE id=ANY(branches) AND is_active ORDER BY id FOR UPDATE;
   IF (SELECT count(*) FROM institutes WHERE id=ANY(branches) AND is_active)<>cardinality(branches)
      THEN RAISE EXCEPTION 'Invalid branch selection'; END IF;
   PERFORM id FROM profiles WHERE id=owner_user AND institute_id=ANY(branches)
     AND role='institute_admin' AND is_active FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Invalid owner'; END IF;
   INSERT INTO organizations(name,owner_id) VALUES(trim(label),owner_user) RETURNING id INTO group_id;
   INSERT INTO organization_branches SELECT unnest(branches),group_id;
 ELSE
   SELECT name,owner_id INTO STRICT label,owner_user FROM organizations WHERE id=group_id FOR UPDATE;
   SELECT array_agg(institute_id) INTO branches FROM organization_branches WHERE organization_id=group_id;
   DELETE FROM organizations WHERE id=group_id;
 END IF;
 INSERT INTO audit_logs(institute_id,actor_id,actor_email,action,entity_type,entity_id,entity_name,metadata)
 SELECT branch,actor,operator_email,CASE WHEN EXISTS(SELECT FROM organizations WHERE id=group_id)
   THEN 'organization.link' ELSE 'organization.unlink' END,'organization',group_id,label,
   jsonb_build_object('owner',owner_user,'branches',branches) FROM unnest(branches) branch;
 RETURN group_id;
END $$;

CREATE OR REPLACE FUNCTION public.organization_summary(actor uuid) RETURNS jsonb
LANGUAGE sql STABLE SET search_path=public AS $$
 WITH eligible AS (
   SELECT i.id,i.name,b.organization_id FROM organization_branches b JOIN institutes i ON i.id=b.institute_id
   WHERE i.is_active AND i.billing_status NOT IN ('paused','stopped')
     AND (i.trial_ends_at IS NULL OR i.trial_ends_at>=now())
     AND (i.auto_renew OR i.current_period_end IS NULL OR i.current_period_end>(now() AT TIME ZONE 'Asia/Kolkata')::date)
 )
 SELECT jsonb_build_object('name',o.name,'branches',jsonb_agg(jsonb_build_object(
   'name',e.name,
   'enrolments',(SELECT count(*) FROM students WHERE institute_id=e.id AND is_active AND deleted_at IS NULL),
   'paid',(SELECT coalesce(sum(amount_paid),0) FROM fee_invoices WHERE institute_id=e.id AND status<>'cancelled'),
   'balance',(SELECT coalesce(sum(amount_due-amount_paid),0) FROM fee_invoices WHERE institute_id=e.id AND status<>'cancelled'),
   'attendance',(SELECT jsonb_build_array(count(*) FILTER(WHERE r.status='present'),count(*))
      FROM attendance_records r JOIN attendance_sessions s ON s.id=r.session_id WHERE s.institute_id=e.id AND NOT s.is_holiday)
 ) ORDER BY e.name,e.id))
 FROM profiles p JOIN eligible home ON home.id=p.institute_id
 JOIN organizations o ON o.id=home.organization_id AND o.owner_id=p.id
 JOIN eligible e ON e.organization_id=o.id
 WHERE p.id=actor AND p.role='institute_admin' AND p.is_active
 GROUP BY o.id HAVING count(*)>=2
$$;
REVOKE ALL ON FUNCTION change_organization(uuid,uuid,text,uuid,uuid[]),organization_summary(uuid) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION change_organization(uuid,uuid,text,uuid,uuid[]),organization_summary(uuid) TO service_role;
