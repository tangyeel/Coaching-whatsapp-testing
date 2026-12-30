INSERT INTO institutes(name,slug,is_active,trial_ends_at) VALUES
 ('Sample A','sample-a',true,null), ('Sample B','sample-b',true,null),
 ('Suspended','suspended',false,null), ('Expired','expired',true,now()-interval '1 day');
INSERT INTO batches(institute_id,name)
 SELECT id, label FROM institutes CROSS JOIN (VALUES ('Morning'),('Evening')) AS t(label)
 WHERE slug IN ('sample-a','sample-b');
INSERT INTO auth.users(id) SELECT ('10000000-0000-0000-0000-00000000000'||n)::uuid FROM generate_series(1,4) n;
INSERT INTO profiles(id,institute_id,role,full_name,email)
 SELECT u.id,i.id,CASE WHEN right(u.id::text,1) IN ('1','4') THEN 'institute_admin' ELSE 'teacher' END,
 'Sample '||u.id,u.id||'@example.invalid' FROM auth.users u JOIN institutes i
 ON i.slug=CASE WHEN right(u.id::text,1)='4' THEN 'sample-b' ELSE 'sample-a' END;
INSERT INTO teacher_batch_assignments(institute_id,teacher_id,batch_id)
 SELECT i.id,'10000000-0000-0000-0000-000000000002',b.id FROM institutes i JOIN batches b ON i.id=b.institute_id
 WHERE i.slug='sample-a' AND b.name='Morning';
INSERT INTO students(institute_id,batch_id,full_name,guardian_phone)
 SELECT b.institute_id,b.id,b.name||n,'910000000000' FROM batches b CROSS JOIN generate_series(1,2) n;
INSERT INTO student_batches(institute_id,student_id,batch_id)
 SELECT institute_id,id,batch_id FROM students ON CONFLICT DO NOTHING;
INSERT INTO student_batches(institute_id,student_id,batch_id)
 SELECT s.institute_id,s.id,b.id FROM students s JOIN batches b ON b.institute_id=s.institute_id
 WHERE s.full_name='Morning1' AND b.name='Evening' ON CONFLICT DO NOTHING;
INSERT INTO fee_invoices(institute_id,student_id,invoice_no,title,amount_due,due_date)
 SELECT institute_id,id,'INV-SAMPLE','Sample',100000,current_date FROM students WHERE full_name='Morning1';
INSERT INTO fee_payments(institute_id,student_id,invoice_id,receipt_no,amount,payment_mode)
 SELECT institute_id,student_id,id,'REC-SAMPLE',20000,'cash' FROM fee_invoices;
GRANT USAGE ON SCHEMA auth TO authenticated;
