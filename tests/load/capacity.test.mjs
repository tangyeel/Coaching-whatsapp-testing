import test from "node:test";
import assert from "node:assert/strict";
import {isolated} from "../db/isolated.mjs";
import {capacity} from "../../scripts/capacity-report.mjs";

// No URL or credentials accepted. Each scenario owns an empty local cluster.
for(const size of (process.env.CAPACITY_TARGET_ONLY==='true'?[100]:[100,350,1000])) test("12 months, 10 institutes x "+size,{timeout:360000},async t=>{
  const [db]=await isolated(t,1);
  await db.query("set statement_timeout='120s'");
  await db.query(`
    insert into institutes(name,slug,is_active) select 'Sample '||i,'sample-'||i,true from generate_series(1,10)i;
    insert into batches(institute_id,name) select id,'Group '||i from institutes cross join generate_series(1,${size/50})i;
    insert into students(institute_id,batch_id,full_name,guardian_phone,roll_no)
      select institute_id,id,'Sample Student '||i,'919000000001',i::text from batches cross join generate_series(1,50)i;
    insert into student_batches(institute_id,student_id,batch_id) select institute_id,id,batch_id from students on conflict do nothing;
  `);
  await db.query("update institutes set monthly_reports_from='2025-01-01'");
  for(let month=0;month<12;month++){
    const date="2025-"+String(month+1).padStart(2,"0")+"-01";
    await db.query(`with sessions as (
      insert into attendance_sessions(institute_id,batch_id,date)
      select institute_id,id,$1::date+i from batches cross join generate_series(0,21)i returning id,batch_id)
      insert into attendance_records(session_id,student_id,status)
      select a.id,s.id,'present' from sessions a join students s on s.batch_id=a.batch_id`,[date]);
    await db.query(`with exams as (
      insert into assessments(institute_id,batch_id,date,title,subject,max_marks)
      select institute_id,id,$1::date+i,'Quiz','Maths',100 from batches cross join generate_series(0,3)i returning id,batch_id)
      insert into assessment_results(assessment_id,student_id,marks_obtained)
      select a.id,s.id,75 from exams a join students s on s.batch_id=a.batch_id`,[date]);
    await db.query(`insert into fee_invoices(institute_id,student_id,invoice_no,title,amount_due,due_date)
      select institute_id,id,'F'||$1::date||'-'||row_number() over(),'Tuition',300000,$1::date from students`,[date]);
    if(size===100){
      await db.query(`insert into fee_payments(institute_id,invoice_id,student_id,receipt_no,amount,payment_mode,payment_date)
        select institute_id,id,student_id,'R'||invoice_no,amount_due,'cash',due_date from fee_invoices where due_date=$1`,[date]);
      const {rows:[published]}=await db.query("select publish_monthly_reports(($1::date+interval '1 month')::date) n",[date]);
      assert.equal(published.n,1000);
    }
    const result={...await capacity(db),paymentsAndReports:size===100};
    t.diagnostic(JSON.stringify({size,month:month+1,...result}));
  }
  const {rows:[counts]}=await db.query(`select
    (select count(*)::int from attendance_records) roll,
    (select count(*)::int from assessment_results) scores,
    (select count(*)::int from fee_invoices) bills`);
  assert.deepEqual(counts,{roll:size*10*22*12,scores:size*10*4*12,bills:size*10*12});
});
