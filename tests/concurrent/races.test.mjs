import test from "node:test";
import assert from "node:assert/strict";
import {isolated} from "../db/isolated.mjs";
import {randomUUID} from "node:crypto";
import {readFileSync} from "node:fs";
import {setTimeout as delay} from "node:timers/promises";
const actor="10000000-0000-0000-0000-000000000001";
const one=async (client,sql,args=[]) => (await client.query(sql,args)).rows[0];
test("isolated PostgreSQL with independent sessions",{timeout:90000},async t=>{
  const [admin,a,b]=await isolated(t);
  await admin.query(readFileSync("tests/db/fixtures.sql","utf8"));
  const {org,student,batch}=await one(admin,"select institute_id org,id student,batch_id batch from students where full_name='Morning1' and institute_id=(select id from institutes where slug='sample-a')");
  const invoice=async()=> (await one(admin,"insert into fee_invoices(institute_id,student_id,invoice_no,title,amount_due,due_date) values ($1,$2,$3,'Sample',10000,current_date) returning id",[org,student,randomUUID()])).id;
  const pay=(client,id,key,amount)=>one(client,"select * from record_payment_with_receipt($1,$2,$3,'cash',null,current_date,$4,null,'REC',$5)",[org,id,amount,actor,key]);
  // Require the second backend to be waiting on a lock held by the first.
  async function compete(first,second){
    await a.query("begin");
    let pending;
    try {
      const initial=await first();
      pending=second();
      pending.catch(()=>{});
      let blocked=false;
      for(let i=0;i<100&&!blocked;i++){
        blocked=(await one(admin,"select $1=any(pg_blocking_pids($2)) blocked",[a.processID,b.processID])).blocked;
        if(!blocked) await delay(10);
      }
      assert.ok(blocked,"Expected overlapping transactions");
      await a.query("commit");
      return [initial,await pending];
    } finally {
      await a.query("rollback");
      await pending?.catch(()=>{});
    }
  }
  await t.test("only the verified owner can see aggregates and concurrent linking cannot share a branch",async()=>{
    const operator=randomUUID();
    await admin.query("insert into auth.users(id) values($1)",[operator]);
    await admin.query("insert into profiles(id,role,email,full_name) values($1,'global_admin','operator@example.invalid','Sample')",[operator]);
    const sibling=actor.slice(0,-1)+"4";
    const link=(client,who)=>one(client,"select change_organization($1,null,'Sample',$2,array(select id from institutes where slug in ('sample-a','sample-b'))) id",[who,actor]);
    const report=async id=>(await one(admin,"select organization_summary($1) summary",[id])).summary;
    await assert.rejects(link(admin,actor));
    const [group,conflict]=await compete(()=>link(a,operator),()=>link(b,operator).catch(e=>e.code));
    assert.equal(conflict,"23505");
    assert.equal(await report(sibling),null);
    const result=await report(actor);
    assert.deepEqual(result.branches.map(r=>r.enrolments),[4,4]);
    assert.equal(JSON.stringify(result).includes("Morning1"),false);
    await admin.query("update institutes set is_active=false where slug='sample-b'");
    assert.equal(await report(actor),null);
    await admin.query("update institutes set is_active=true where slug='sample-b'");
    await admin.query("select change_organization($1,$2,null,null,null)",[operator,group.id]);
    assert.equal(await report(actor),null);
    assert.equal((await one(admin,"select count(*)::int n from students")).n,8);
  });
  await t.test("staff acceptance, isolation and simultaneous admin removal",async()=>{
    const other=(await one(admin,"select id from institutes where slug='sample-b'")).id;
    const change=(client,who,id,action,role="institute_admin",tenant=org)=>client.query(
      "select staff_change($1,$2,$3,$4,$5,'Sample',$6)",[tenant,who,id,action,role,id+"@example.invalid"]);
    const invite=async role=>{
      const id=randomUUID();
      await admin.query("insert into auth.users(id) values ($1)",[id]);
      await change(admin,actor,id,"invite",role);
      return id;
    };
    await assert.rejects(change(admin,actor,actor,"revoke"),/Last administrator/);
    const pending=await invite("accountant");
    await assert.rejects(change(admin,actor,pending,"revoke","accountant",other),/Admin required/);
    await change(admin,actor,pending,"revoke");
    await assert.rejects(change(admin,pending,pending,"accept"),/expired/);
    const expired=await invite("receptionist");
    await admin.query("update staff_invitations set expires_at=now() where user_id=$1",[expired]);
    await assert.rejects(change(admin,expired,expired,"accept"),/expired/);
    const deputy=await invite("institute_admin");
    await change(admin,deputy,deputy,"accept");
    await assert.rejects(change(admin,deputy,deputy,"accept"),/Invalid/);
    await assert.rejects(compete(()=>change(a,actor,deputy,"revoke"),()=>change(b,deputy,actor,"revoke")),/Admin required/);
    assert.equal((await one(admin,"select count(*)::int n from profiles where institute_id=$1 and is_active and role='institute_admin'",[org])).n,1);
  });
  await t.test("monthly publication is opt-in and exactly once, preserving zero marks",async()=>{
    await admin.query("update institutes set monthly_reports_from='2025-01-01' where id=$1",[org]);
    await admin.query("with exam as (insert into assessments(institute_id,batch_id,title,subject,max_marks,date) values($1,$2,'Quiz','English',10,'2025-01-12') returning id) insert into assessment_results(assessment_id,student_id,marks_obtained) select id,$3,0 from exam",[org,batch,student]);
    const publish=c=>one(c,"select publish_monthly_reports('2025-02-01') n");
    await a.query("begin");
    try{
      assert.equal((await publish(a)).n,1);
      assert.equal((await publish(b)).n,0);
    } finally {await a.query("commit");}
    assert.equal((await publish(admin)).n,0);
    const snapshot=await one(admin,"select * from monthly_reports");
    assert.equal(snapshot.institute_id,org);
    assert.equal(snapshot.scores[0].score,0);
    assert.equal(snapshot.sessions,0);
    await admin.query("update institutes set monthly_reports_from=null where id=$1",[org]);
  });
  await t.test("scheduled billing locks out duplicate workers and resumes from durable position",async()=>{
    const id=randomUUID();
    const manage=action=>admin.query("select manage_fee_schedule($1,$2,$3,$4,$5,'Term','{}',jsonb_build_array(jsonb_build_object('date',current_date+2,'subtotal',3000,'total',3000,'gst',0,'rate',0),jsonb_build_object('date',current_date+3,'subtotal',3000,'total',3000,'gst',0,'rate',0)))",[org,actor,action,id,student]);
    const run=(c,d)=>one(c,"select issue_due_fees(current_date+$1::int) result",[d]);
    await manage("create");
    assert.equal((await run(admin,0)).result.issued,0);
    await a.query("begin");
    try {
      assert.equal((await run(a,2)).result.issued,1);
      assert.equal((await run(b,2)).result.issued,0);
    } finally {await a.query("commit");}
    await manage("pause");
    assert.equal((await run(admin,3)).result.issued,0);
    await manage("resume");
    assert.equal((await run(admin,3)).result.issued,1);
    assert.equal((await run(admin,3)).result.issued,0);
    assert.equal((await one(admin,"select count(*)::int n from fee_invoices where schedule_id=$1",[id])).n,2);
  });
  await t.test("replayed attempt creates one payment, audit and queued receipt",async()=>{
    const id=await invoice(),key=randomUUID();
    const [x,y]=await compete(()=>pay(a,id,key,4000),()=>pay(b,id,key,4000));
    assert.equal(x.code,"OK");
    assert.equal(y.payment_id,x.payment_id);
    assert.ok(y.duplicate);
    assert.equal((await pay(b,id,key,5000)).code,"CONFLICT");
    const count=await one(admin,`select (select count(*)::int from fee_payments where invoice_id=$1) payments,
      (select count(*)::int from audit_logs where entity_id::text=$2::text and action='payment.recorded') audits,
      (select count(*)::int from message_recipients where source_id=$2::uuid) receipts`,[id,x.payment_id]);
    assert.deepEqual(count,{payments:1,audits:1,receipts:1});
  });
  await t.test("partial payments serialize and prevent overpayment",async()=>{
    const id=await invoice();
    const [,second]=await compete(()=>pay(a,id,randomUUID(),4000),()=>pay(b,id,randomUUID(),5000));
    assert.equal(second.code,"OK");
    const [,extra]=await compete(()=>pay(a,id,randomUUID(),700),()=>pay(b,id,randomUUID(),700));
    assert.equal(extra.code,"OVERPAYMENT");
    assert.equal((await one(admin,"select amount_paid::int from fee_invoices where id=$1",[id])).amount_paid,9700);
  });
  await t.test("cancellation wins before a blocked payment",async()=>{
    const id=await invoice();
    const [,outcome]=await compete(()=>a.query("update fee_invoices set status='cancelled' where id=$1 and amount_paid=0",[id]),()=>pay(b,id,randomUUID(),10));
    assert.equal(outcome.code,"CANCELLED");
  });
  await t.test("a reversal prevents replay of the same attempt",async()=>{
    const id=await invoice(),key=randomUUID(),p=await pay(admin,id,key,500);
    const [,replay]=await compete(()=>a.query("select reverse_fee_payment($1,$2,$3,'test')",[org,p.payment_id,actor]),()=>pay(b,id,key,500));
    assert.equal(replay.code,"CONFLICT");
  });
  await t.test("admission replay and last seat",async()=>{
    const application=async()=> (await one(admin,"insert into admissions(institute_id,student_name,parent_name,parent_phone) values ($1,'Sample','Sample','919000000001') returning id",[org])).id;
    const convert=(client,id)=>one(client,"select convert_admission($1,$2,$3,$4,6) id",[org,id,batch,actor]);
    const id=await application();
    const [x,y]=await compete(()=>convert(a,id),()=>convert(b,id));
    assert.equal(x.id,y.id);
    const first=await application(),second=await application();
    await assert.rejects(compete(()=>convert(a,first),()=>convert(b,second)),/capacity/);
    assert.equal((await one(admin,"select count(*)::int n from students where institute_id=$1",[org])).n,6);
  });
  await t.test("skip locked assigns separate recipients and a lease charges once",async()=>{
    const worker=randomUUID();
    await a.query("begin");
    try {
      const x=await one(a,"select * from claim_dispatch($1)",[worker]);
      const y=await one(b,"select * from claim_dispatch(gen_random_uuid())");
      assert.notEqual(x.id,y.id);
      assert.notEqual(x.job_id,y.job_id);
      await a.query("commit");
      const cancel=(c,tenant)=>one(c,"select cancel_dispatch($1,$2) n",[tenant,y.job_id]);
      assert.equal((await cancel(a,randomUUID())).n,0);
      const [stopped,late]=await compete(()=>cancel(a,org),()=>one(b,"select begin_dispatch($1,$2,'919000000001',100) result",[y.id,y.lease_owner]));
      assert.equal(stopped.n,1);
      assert.equal(late.result.allowed,false);
      assert.equal((await cancel(a,org)).n,0);
      const begin=c=>one(c,"select begin_dispatch($1,$2,'919000000001',100) result",[x.id,worker]);
      const [first,duplicate]=await compete(()=>begin(a),()=>begin(b));
      assert.ok(first.result.allowed);
      assert.equal(duplicate.result.allowed,false);
      const finish=c=>one(c,"select finalize_dispatch($1,$2,'failed',null,'sample') ok",[x.id,worker]);
      const [refund,replay]=await compete(()=>finish(a),()=>finish(b));
      assert.ok(refund.ok);
      assert.equal(replay.ok,false);
    } finally {await a.query("rollback");}
  });
  await t.test("parallel fee scans reach the smaller institute and drain 501 invoices exactly once",async()=>{
    await admin.query("update institutes set fee_reminder_autopilot=slug in ('sample-a','sample-b'), fee_scan_at=case when slug='sample-b' then now() end");
    await admin.query("insert into fee_invoices(institute_id,student_id,invoice_no,title,amount_due,due_date) select $1,$2,'LOAD-'||n,'Volume',100,current_date from generate_series(1,501) n",[org,student]);
    const scan=async c=>(await one(c,"select enqueue_fee_page() n")).n;
    await a.query("begin");
    try {
      assert.equal(await scan(a),50);
      assert.equal(await scan(b),1);
    } finally {await a.query("commit");}
    for(let n=0;n<15;n++) if(await scan(b)===-1) break;
    assert.equal(await scan(admin),-1);
    const result=await one(admin,"select count(*)::int n,count(distinct r.source_id)::int invoices from message_recipients r join fee_invoices f on r.source_id=f.id where f.invoice_no like 'LOAD-%'");
    assert.deepEqual(result,{n:501,invoices:501});
    await admin.query("update institutes set fee_scan_completed_at=null");
    assert.equal(await scan(a),0);
    assert.equal(await scan(b),0);
  });
});
