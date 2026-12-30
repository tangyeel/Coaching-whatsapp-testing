import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { uuid_ossp } from "@electric-sql/pglite/contrib/uuid_ossp";

const bootstrap = readFileSync("tests/db/bootstrap.sql","utf8");
const sql = readFileSync("supabase/setup_all.sql", "utf8");
const sections = sql.split(/^-- supabase\//m).slice(1);
for (const upgrade of [false, true]) {
  test(upgrade ? "upgrade populated schema" : "fresh schema bundle", async t => {
    const db = new PGlite({ extensions: { pgcrypto, uuid_ossp } });
    t.after(() => db.close());
    await db.exec(bootstrap);
    for (const section of sections) {
      const [file, ...lines] = section.split("\n");
      try {
        if (upgrade && file.includes("20261221_yearly")) {
          await db.exec("insert into institutes(name,slug) values ('Sample','sample')");
        }
        await db.exec(lines.join("\n"));
      } catch (e) {
        throw new Error(file + " " + e.message + " near " + lines.join("\n").slice(Math.max(0, Number(e.position)-50), Number(e.position)+90));
      }
    }
    if (upgrade) assert.equal((await db.query("select slug from institutes")).rows[0].slug,"sample");
    const { rows } = await db.query(`
      select has_function_privilege('anon','public.get_auth_role()', 'execute') as anon,
        has_function_privilege('authenticated','public.get_auth_role()', 'execute') as staff,
        has_function_privilege('authenticated','public.reserve_message_quota(uuid,integer,integer)','execute') as quota,
        (select relrowsecurity from pg_class where oid='public.students'::regclass) as rls`);
    assert.deepEqual(rows[0], { anon: false, staff: true, quota: false, rls: true });
    await db.exec(readFileSync("tests/db/fixtures.sql", "utf8"));
    const consent=async (key,value)=>(await db.query("select apply_consent_event($1,'shared',null,'9999999999',$2) changed",[key,value])).rows[0].changed;
    assert.equal(await consent("a",false),true);
    assert.equal(await consent("b",true),true);
    assert.equal(await consent("a",false),false);
    assert.equal((await db.query("select count(*)::int n from whatsapp_opt_outs")).rows[0].n,1);
    assert.equal(await consent("c",false),true);
    const payment = async (amount, key="attempt") => (await db.query(`
      select r.* from fee_invoices f join profiles p on p.institute_id=f.institute_id
      cross join lateral record_fee_payment(f.institute_id,f.id,$1::integer,'cash',null,current_date,p.id,null,'REC',$2) r
      where p.id='10000000-0000-0000-0000-000000000001'`, [amount,key])).rows[0];
    await db.exec("begin");
    await db.exec("update institutes set fee_reminder_autopilot=true where slug='sample-a'");
    const scan=async ()=>(await db.query("select enqueue_fee_page() n")).rows[0].n;
    assert.equal(await scan(),1);
    assert.equal(await scan(),-1);
    await db.exec("update institutes set fee_scan_completed_at=null");
    assert.equal(await scan(),0);
    const actor="10000000-0000-0000-0000-000000000001";
    const lease=(await db.query("select * from claim_dispatch($1)",[actor])).rows[0];
    const begin=async worker=>(await db.query("select begin_dispatch($1,$2,'123',5) result",[lease.id,worker])).rows[0].result;
    assert.equal((await begin(lease.id)).allowed,false);
    const reserved=await begin(actor);
    assert.equal(reserved.allowed,true,JSON.stringify(reserved));
    assert.equal((await begin(actor)).allowed,false);
    const finish=async ()=>(await db.query("select finalize_dispatch($1,$2,'failed',null,'fixture') ok",[lease.id,actor])).rows[0].ok;
    assert.equal(await finish(),true);
    assert.equal(await finish(),false);
    assert.equal((await db.query("select messages_sent_this_month n from institutes where slug='sample-a'")).rows[0].n,reserved.used_before);
    const paid = "select r.* from fee_invoices f join profiles p on p.institute_id=f.institute_id cross join lateral record_payment_with_receipt(f.institute_id,f.id,5000,'cash',null,current_date,p.id,null,'REC','queued') r where p.id='10000000-0000-0000-0000-000000000001'";
    assert.equal((await db.query(paid)).rows[0].duplicate,false);
    assert.equal((await db.query(paid)).rows[0].duplicate,true);
    assert.equal((await db.query("select * from message_recipients where source_kind='receipt'")).rows.length,1);
    await db.exec("rollback");
    const first = await payment(5000);
    assert.equal(first.code,"OK");
    assert.equal((await payment(5000)).payment_id,first.payment_id);
    assert.equal((await payment(6000)).code,"CONFLICT");
    assert.equal((await payment(90000,"other")).code,"OVERPAYMENT");
    assert.equal((await db.query("select count(*)::int n from audit_logs where action='payment.recorded'")).rows[0].n,1);
    await db.query("select reverse_fee_payment(institute_id,id,collected_by,'correction') from fee_payments where id=$1",[first.payment_id]);
    assert.equal((await payment(5000)).code,"CONFLICT");
    await db.exec(`insert into message_jobs(institute_id,template_key,total_count)
      select id,'fee_reminder',1 from institutes where slug='sample-a';
      insert into message_recipients(job_id,phone,idempotency_key,status)
      select id,'123','unique-event','pending' from message_jobs limit 1;`);
    const claim = async () => (await db.query("select id from claim_dispatch(gen_random_uuid())")).rows;
    assert.equal((await claim()).length,1);
    assert.equal((await claim()).length,0);
    await db.exec("update message_recipients set lease_until=now()-interval '1 minute'");
    assert.equal((await claim()).length,1);
    await db.exec("update message_recipients set status='sending',lease_until=now()-interval '1 minute'");
    assert.equal((await claim()).length,0);
    await db.exec("select refresh_dispatch(id) from message_jobs");
    assert.equal((await db.query("select status from message_recipients where idempotency_key='unique-event'")).rows[0].status,"held");
    await db.exec("begin; insert into admissions(institute_id,student_name,parent_name,parent_phone) select id,'Sample','Parent','123' from institutes where slug='sample-a'");
    const enrol = (limit,slug="sample-a") => db.query("select convert_admission(a.institute_id,a.id,b.id,'10000000-0000-0000-0000-000000000001',$1) id from admissions a cross join batches b join institutes i on i.id=b.institute_id where i.slug=$2 limit 1",[limit,slug]);
    await db.exec("savepoint blocked");
    await assert.rejects(enrol(4),/capacity/);
    await db.exec("rollback to blocked");
    await assert.rejects(enrol(5,"sample-b"),/active batch/);
    await db.exec("rollback to blocked");
    const enrolled = (await enrol(5)).rows[0].id;
    assert.equal((await enrol(5)).rows[0].id,enrolled);
    assert.equal((await db.query("select * from student_batches where student_id=$1",[enrolled])).rows.length,1);
    await db.exec("insert into admissions(institute_id,student_name,parent_name,parent_phone) select id,'Sibling','Parent','123' from institutes where slug='sample-a'");
    const linked=await db.query("select convert_admission(a.institute_id,a.id,s.batch_id,'10000000-0000-0000-0000-000000000001',5,s.id) id from admissions a join students s on a.institute_id=s.institute_id where a.status='pending' and s.id=$1",[enrolled]);
    assert.equal(linked.rows[0].id,enrolled);
    await db.query("insert into assessments(institute_id,batch_id,title,subject,max_marks,date) select institute_id,batch_id,'Sample','Math',10,current_date from students where id=$1",[enrolled]);
    const mark=async score=>(await db.query("select save_marks_and_queue(institute_id,id,'10000000-0000-0000-0000-000000000001',jsonb_build_array(jsonb_build_object('student_id',$1::uuid,'marks_obtained',$2::int))) n from assessments",[enrolled,score])).rows[0].n;
    assert.equal(await mark(0),1);
    assert.equal(await mark(5),0);
    assert.equal(Number((await db.query("select marks_obtained from assessment_results")).rows[0].marks_obtained),5);
    const save = holiday => db.query("select (save_roll_call(institute_id,batch_id,current_date,$2,null,null,'10000000-0000-0000-0000-000000000001',jsonb_build_array(jsonb_build_object('student_id',id,'status','present')))).id from students where id=$1",[enrolled,holiday]);
    const count = async table => (await db.query("select * from "+table+" where student_id=$1",[enrolled])).rows.length;
    assert.equal(await count("membership_history"),1);
    await save(false);
    assert.equal(await count("attendance_records"),1);
    await save(true);
    assert.equal(await count("attendance_records"),0);
    await save(false);
    assert.equal(await count("attendance_records"),1);
    await db.query("update students set is_active=false where id=$1",[enrolled]);
    assert.ok((await db.query("select ends_on from membership_history where student_id=$1",[enrolled])).rows[0].ends_on);
    await db.query("update students set is_active=true where id=$1",[enrolled]);
    const move=await db.query("select transfer_primary(s.institute_id,s.id,s.batch_id,b.id,'10000000-0000-0000-0000-000000000001','test') ok from students s join batches b on s.institute_id=b.institute_id and s.batch_id<>b.id where s.id=$1",[enrolled]);
    assert.equal(move.rows[0].ok,true);
    assert.equal(await count("student_batch_transfers"),1);
    assert.equal(await count("student_batches"),1);
    assert.equal(await count("membership_history"),2);
    await db.exec("rollback");
    const privileges = await db.query("select has_column_privilege('authenticated','institutes','whatsapp_token','select') as secret, has_column_privilege('authenticated','students','monthly_fee_paise','select') as fee, has_table_privilege('authenticated','fee_payments','insert') as direct");
    assert.deepEqual(privileges.rows[0], {secret:false,fee:false,direct:false});
    const counts = async (id) => {
      await db.exec(`set role authenticated; set request.jwt.claim.sub='10000000-0000-0000-0000-00000000000${id}'`);
      return (await db.query(`select
        (select count(*)::int from batches) batches,
        (select count(*)::int from students) students,
        (select count(*)::int from fee_invoices where status='partial' and amount_paid=20000) invoices,
        (select count(*)::int from students where institute_id <> get_auth_institute_id()) foreign_rows`)).rows[0];
    };
    for (const id of [1,4]) {
      assert.deepEqual(await counts(id), { batches:2, students:4, invoices:1, foreign_rows:0 });
    }
    assert.deepEqual(await counts(2), { batches:1, students:2, invoices:0, foreign_rows:0 });
    assert.deepEqual(await counts(3), { batches:0, students:0, invoices:0, foreign_rows:0 });
    await db.exec("reset role; update institutes set is_active=false where slug='sample-a'");
    assert.deepEqual(await counts(1), { batches:0, students:0, invoices:0, foreign_rows:0 });
    assert.deepEqual(await counts(2), { batches:0, students:0, invoices:0, foreign_rows:0 });
    assert.equal((await counts(4)).students, 4);
    await db.exec("reset role; update institutes set is_active=true where slug='sample-a'");
    assert.equal((await counts(1)).students, 4);
    await db.exec("reset role; update profiles set role='student' where id='10000000-0000-0000-0000-000000000003'");
    assert.deepEqual(await counts(3),{batches:0,students:0,invoices:0,foreign_rows:0});
    for(const role of ["accountant","receptionist"]){
      await db.exec("reset role; update profiles set role='"+role+"' where id='10000000-0000-0000-0000-000000000003'");
      assert.deepEqual(await counts(3),{batches:0,students:0,invoices:0,foreign_rows:0});
      for(const table of ["staff_invitations","fee_schedules","monthly_reports","platform_expenses"]){
        const {rows}=await db.query("select has_table_privilege(current_user,$1,'select') allowed",[table]);
        assert.equal(rows[0].allowed,false);
      }
    }
    await db.exec("reset role; update profiles set is_active=false where role='teacher'");
    assert.equal((await counts(2)).students, 0);
  });
}
