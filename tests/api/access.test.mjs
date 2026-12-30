import { createRequire } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
process.env.SUPABASE_SERVICE_ROLE_KEY = "fixture-only";
process.env.CRON_SECRET = "fixture-only";
process.env.WHATSAPP_DELIVERY_ENABLED="true"; // intercepted fixture calls only
delete process.env.TELEGRAM_BOT_TOKEN;
delete process.env.TELEGRAM_CHAT_ID;

// Exercise the compiled App Router handlers. Intercept every fetch before loading any route.
function handler(t, route, db) {
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const url = new URL(input.url || input);
    const table = url.pathname.split("/").pop();
    const result = db(table, url.searchParams, init?.method || "GET");
    return Response.json(result);
  });
  return require("../../.next/server/app/api/" + route + "/route.js").routeModule.userland;
}
const req = (body, path = "auth/profile") => new Request("http://localhost/api/" + path, {
  headers: { Authorization:"Bearer fixture-only" },
  ...(body ? { method:"POST", body:JSON.stringify(body) } : {}),
});
const institute = {id:"a",is_active:true};
const profile = {id:"staff",role:"teacher",institute_id:"a",is_active:true,institutes:institute};
const rows = {user:{id:"staff"},profiles:profile,institutes:institute};

test("ping distinguishes stale, healthy, unavailable and unauthorized", async t => {
  let stale = true;
  const { GET } = handler(t, "ping", table => {
    if (table === "institutes") return [institute];
    if (stale === null) throw new Error("offline");
    return ["fee-reminders","reset-quota","prune"].map(key => ({
      key, last_run_at:stale ? "2000-01-01" : new Date().toISOString(), alerted_at:"2000-01-02"
    }));
  });
  assert.equal((await GET(new Request("http://localhost"))).status,401);
  assert.equal((await GET(req())).status,503);
  stale = false;
  assert.equal((await GET(req())).status,200);
  stale = null;
  assert.equal((await GET(req())).status,503);
});
test("suspended institute cannot load authenticated profile", async t => {
  const { GET } = handler(t,"auth/profile",table => table === "profiles"
    ? {...profile,institutes:{...institute,is_active:false}} : rows[table]);
  assert.equal((await GET(req())).status,403);
});
test("conflicting session and batch fail before any send", async t => {
  const calls = [];
  const { POST } = handler(t,"messages/send",table => {
    calls.push(table);
    return table === "attendance_sessions" ? [{batch_id:"other"}] : rows[table];
  });
  assert.equal((await POST(req({batch_id:"morning",attendance_session_id:"s"},"messages/send"))).status,404);
  assert.deepEqual(calls,["user","profiles","institutes","attendance_sessions"]);
});
for (const route of ["attendance/sessions","assessments/[id]/results"]) {
  test(route + " rejects a mixed roster before writing", async t => {
    const calls = [];
    const { POST } = handler(t,route,(table,params,method) => {
      calls.push([table,method]);
      return ({assessments:{id:"test",batch_id:"morning",max_marks:100},
        batches:[{id:"morning",institute_id:"a"}],teacher_batch_assignments:[{id:"assignment"}],
        student_batches:[{student_id:"member"}]})[table] || rows[table];
    });
    const records = ["member","outside"].map(student_id => ({student_id,status:"present",marks_obtained:10}));
    const res = await POST(req({batch_id:"morning",date:"2026-12-01",records,results:records},route.replace("[id]","test")),{params:{id:"test"}});
    assert.equal(res.status,403,JSON.stringify(calls));
    assert.equal(calls.at(-1)[0],"student_batches");
    assert.ok(calls.every(([,method]) => method === "GET"));
  });
}

const director = {...profile,role:"institute_admin"};
test("ambiguous payment never falls back to an insert",async t=>{
  const calls=[];
  const {POST}=handler(t,"fees/payments",table=>{
    calls.push(table);
    return table==="profiles" ? director : rows[table] || [];
  });
  const res=await POST(req({invoice_id:"i",amount:"10.50",payment_mode:"cash",idempotency_key:"1234567890123456"},"fees/payments"));
  assert.equal(res.status,503);
  assert.deepEqual(calls,["user","profiles","record_fee_payment"]);
});
test("guardian cannot select an unlinked child",async t=>{
  const {GET}=handler(t,"student/profile",table=>table==="profiles" ? {...profile,role:"student"} : rows[table] || []);
  assert.equal((await GET(req(null,"student/profile?student_id=another"))).status,404);
});
test("dispatch cron rejects missing authorization before DB access",async t=>{
  const {GET}=handler(t,"cron/dispatch",()=>assert.fail("Unexpected network access"));
  assert.equal((await GET(new Request("http://localhost/api/cron/dispatch"))).status,401);
});
for (const failAt of ["whatsapp_opt_outs","message_recipients"]) {
  test("provider blocked on failed "+failAt,async t=>{
    process.env.META_WHATSAPP_TOKEN="fixture";
    process.env.META_PHONE_NUMBER_ID="fixture";
    const calls=[];
    const {POST}=handler(t,"messages/send",(table,params,method)=>{
      calls.push(table);
      if(table===failAt) throw new Error("Simulated unavailable table");
      if(table==="message_jobs") return method==="POST" ? {id:"job"} : [];
      if(table==="profiles") return director;
      if(table==="reserve_message_quota") return [{allowed:true,effective_limit:100}];
      return rows[table] || [];
    });
    const phone=failAt==="whatsapp_opt_outs"?"919000000001":"919000000002";
    const res=await POST(req({template_key:"attendance_present",recipients:[{student_id:failAt,guardian_phone:phone}]},"messages/send"));
    assert.ok(calls.includes(failAt),JSON.stringify(calls));
    assert.ok(!calls.includes("messages"));
    if(failAt==="whatsapp_opt_outs"){
      assert.equal(res.status,503);
      assert.ok(!calls.includes("reserve_message_quota"));
    } else {
      assert.ok(calls.includes("release_message_quota"),JSON.stringify(calls));
      assert.equal((await res.json()).successCount,0);
    }
  });
}

test("directors cannot send a reminder for a settled invoice",async t=>{
  const calls=[];
  const {POST}=handler(t,"messages/send",table=>{
    calls.push(table);
    if(table==="profiles") return director;
    if(table==="fee_invoices") return [{id:"i",status:"paid",student:{institute_id:"a",is_active:true}}];
    return rows[table];
  });
  const res=await POST(req({template_key:"fee_reminder",recipients:[{ref:"i",student_id:"settled"}]},"messages/send"));
  assert.equal(res.status,409);
  assert.equal(calls.at(-1),"fee_invoices");
});
test("teacher report scopes grades to assignments and never queries billing",async t=>{
  const calls=[];
  const {GET}=handler(t,"student/profile",(table,params)=>{
    calls.push([table,params]);
    if(table==="students") return [{id:"s",institute_id:"a",batch_id:"other",full_name:"Sample"}];
    if(["teacher_batch_assignments","student_batches"].includes(table)) return [{batch_id:"assigned"}];
    return rows[table] || [];
  });
  const response=await GET(req(null,"student/profile?student_id=s"));
  assert.equal(response.status,200);
  assert.ok(!calls.some(([table])=>table.startsWith("fee_")));
  assert.match(calls.find(([table])=>table==="assessment_results")[1].get("assessment.batch_id"),/assigned/);
  assert.equal((await response.json()).attendance.percentage,null);
});

test("siblings require a child choice before any academic or fee query",async t=>{
  const calls=[];
  const {GET}=handler(t,"student/profile",table=>{
    calls.push(table);
    if (table==="profiles") return {...profile,role:"student"};
    if (table==="guardian_students") return ["a","b"].map(id=>({
      student_id:id,accepted_at:"2026-01-01",student:{id,full_name:id,is_active:true,institute_id:"a"},
    }));
    return rows[table];
  });
  const json=await (await GET(req(null,"student/profile"))).json();
  assert.equal(json.children.length,2);
  assert.equal(json.student,undefined);
  assert.deepEqual(calls,["user","profiles","guardian_students"]);
});

for (const role of ["teacher","student"]) {
  test(role+" cannot view admissions or manage a guardian",async t=>{
    const calls=[];
    const {GET}=handler(t,"admissions",table=>{
      calls.push(table);
      return table==="profiles" ? {...profile,role} : rows[table];
    });
    assert.equal((await GET(req(null,"admissions"))).status,403);
    const {POST}=require("../../.next/server/app/api/students/guardian/route.js").routeModule.userland;
    assert.equal((await POST(req({},"students/guardian"))).status,403);
    assert.deepEqual(calls,["user","profiles","user","profiles"]);
  });
}

test("worker skips stale invoices and never calls a provider",async t=>{
  const before=process.env.DISPATCH_QUEUE;
  process.env.DISPATCH_QUEUE="true";
  t.after(()=>{if(before===undefined) delete process.env.DISPATCH_QUEUE; else process.env.DISPATCH_QUEUE=before;});
  const calls=[];
  const {GET}=handler(t,"cron/dispatch",table=>{
    calls.push(table);
    if(table==="enqueue_fee_page") return -1;
    if(table==="claim_dispatch") return calls.filter(c=>c===table).length===1 ?
      [{id:"r",job_id:"j",student_id:"s",source_id:"i",source_kind:"notice_sent_at",status:"leased",attempts:0}] : [];
    if(table==="message_jobs") return {id:"j",template_key:"fee_reminder",institute:{...institute,fee_reminder_autopilot:true}};
    if(table==="fee_invoices") return [{status:"paid",student:{institute_id:"a",is_active:true}}];
    return [];
  });
  const response=await GET(req(null,"cron/dispatch"));
  assert.equal(response.status,200);
  assert.deepEqual(calls,["enqueue_fee_page","claim_dispatch","message_jobs","fee_invoices","message_recipients","refresh_dispatch","claim_dispatch","cron_runs"]);
});

test("queue cancellation is director only, scoped and audited",async t=>{
  let principal=profile;
  const calls=[];
  const {POST}=handler(t,"messages/cancel",table=>{
    calls.push(table);
    if(table==="profiles") return principal;
    if(table==="cancel_dispatch") return 2;
    return rows[table] || [];
  });
  const cancel=()=>POST(req({job_id:"10000000-0000-0000-0000-000000000002"},"messages/cancel"));
  assert.equal((await cancel()).status,403);
  assert.ok(!calls.includes("cancel_dispatch"));
  principal=director;
  assert.equal((await POST(req({job_id:"bad"},"messages/cancel"))).status,400);
  assert.deepEqual(await (await cancel()).json(),{success:true,stopped:2});
  assert.deepEqual(calls.slice(-2),["cancel_dispatch","audit_logs"]);
});

test("bulk reminders require matching active ledger records and queue without provider access",async t=>{
  const previous=process.env.DISPATCH_QUEUE;
  t.after(()=>{if(previous===undefined) delete process.env.DISPATCH_QUEUE;else process.env.DISPATCH_QUEUE=previous;});
  process.env.META_WHATSAPP_TOKEN="fixture";
  process.env.META_PHONE_NUMBER_ID="fixture";
  let calls=[];
  const {POST}=handler(t,"messages/send",(table,params,method)=>{
    calls.push(table);
    if(table==="profiles") return director;
    if(table==="fee_invoices") return [{id:"invoice",student_id:"learner",amount_due:5000,amount_paid:0,due_date:"2024-01-01",
      student:{full_name:"Sample",is_active:true,institute_id:"a",guardian_phone:"919000000001"}}];
    if(table==="message_jobs" && method==="POST") return {id:"job"};
    if(table==="message_recipients" && method==="POST") return [{id:"intent"}];
    return rows[table] || [];
  });
  const remind=student_id=>POST(req({template_key:"fee_reminder",queue_overdue:true,recipients:[{ref:"invoice",student_id}]},"messages/send"));
  process.env.DISPATCH_QUEUE="false";
  assert.equal((await (await remind("learner")).json()).code,"QUEUE_DISABLED");
  process.env.DISPATCH_QUEUE="true";
  assert.equal((await remind("mismatch")).status,409);
  assert.ok(!calls.includes("message_jobs"));
  const result=await (await remind("learner")).json();
  assert.equal(result.queuedCount,1,JSON.stringify(result));
  assert.ok(!calls.includes("messages")&&!calls.includes("reserve_message_quota"));
});

for(const role of ["accountant","receptionist"]) test(role+" gets only scoped workspace data",async t=>{
  const calls=[];
  const {GET}=handler(t,"staff/workspace",(table,params)=>{
    if(table==="profiles") return {...profile,role};
    if(table==="user") return rows.user;
    calls.push({table,scope:params.get("institute_id"),fields:params.get("select")});
    return [];
  });
  const response=await GET(req(null,"staff/workspace"));
  assert.equal(response.status,200);
  assert.equal(calls.length,1);
  assert.equal(calls[0].scope,"eq.a");
  assert.equal(calls[0].table,role==="accountant"?"fee_invoices":"batches");
  assert.doesNotMatch(calls[0].fields,/guardian_phone|marks|\*/);
});
test("only institute admins can manage staff and no platform invitations",async t=>{
  let principal=profile;
  const {POST}=handler(t,"staff",table=>table==="profiles"?principal:rows[table]);
  const invite=()=>POST(req({role:"global_admin",email:"sample@example.invalid",full_name:"Sample"},"staff"));
  for(const role of ["teacher","accountant","receptionist","student","global_admin"]){
    principal={...profile,role};
    assert.equal((await invite()).status,403);
  }
  principal=director;
  assert.equal((await invite()).status,400);
});

test("default delivery policy skips even a queued reminder scan",async t=>{
  delete process.env.WHATSAPP_DELIVERY_ENABLED;
  t.after(()=>{process.env.WHATSAPP_DELIVERY_ENABLED="true";});
  const calls=[];
  const {GET}=handler(t,"cron/fee-reminders",table=>{calls.push(table);return [];});
  const result=await GET(req(null,"cron/fee-reminders"));
  assert.equal((await result.json()).disabled,true);
  assert.deepEqual(calls,["cron_runs"]);
});

test("scheduled invoice activation checks preview before writing",async t=>{
  let writes=0;
  const {POST}=handler(t,"fees/schedules",table=>{
    if(table==="profiles")return director;
    if(table==="manage_fee_schedule")writes++;
    return rows[table]||[];
  });
  const body={student_id:"child",period:"monthly",start:"2030-01-31",title:"Tuition",count:2,total:"1500"};
  const post=extras=>POST(req({...body,...extras},"fees/schedules"));
  const {items}=await (await post({action:"preview"})).json();
  assert.equal(items[1].date,"2030-02-28");
  assert.equal((await post({action:"create",total:"1200",preview:items})).status,409);
  assert.equal(writes,0);
  assert.equal((await post({action:"create",preview:items})).status,200);
  assert.equal(writes,1);
});

test("platform expenses are global only and exclude student payments",async t=>{
  const calls=[];
  let person=director;
  const {GET}=handler(t,"admin/expenses",table=>{
    calls.push(table);
    if(table==="profiles") return person;
    return rows[table]||[];
  });
  for(const role of ["institute_admin","teacher","accountant","receptionist","student"]){
    person={...profile,role};
    assert.equal((await GET(req(null,"admin/expenses?month=2026-01"))).status,403);
  }
  assert.ok(!calls.includes("subscriptions"));
  person={...profile,role:"global_admin"};
  assert.equal((await GET(req(null,"admin/expenses?month=2026-01"))).status,200);
  assert.ok(calls.includes("subscriptions")&&calls.includes("platform_expenses"));
  assert.ok(!calls.includes("fee_payments"));
});
test("branch totals use the authenticated owner and only a verified platform operator can link",async t=>{
  const calls=[];
  let person=director;
  const {GET,POST}=handler(t,"organizations",table=>{
    if(table==="profiles")return person;
    if(table!=="user")calls.push(table);
    return rows[table]||[];
  });
  const body={verified:true,name:"Sample",owner:"10000000-0000-0000-0000-000000000001",
    branches:["20000000-0000-0000-0000-000000000001","20000000-0000-0000-0000-000000000002"]};
  for(const role of ["teacher","accountant","receptionist","student"]){
    person={...profile,role};
    assert.equal((await GET(req(null,"organizations"))).status,403);
  }
  person=director;
  assert.equal((await POST(req(body,"organizations"))).status,403);
  assert.equal((await GET(req(null,"organizations"))).status,200);
  assert.deepEqual(calls,["organization_summary"]);
  person={...profile,role:"global_admin"};
  assert.equal((await POST(req({...body,verified:false},"organizations"))).status,400);
  assert.equal((await POST(req(body,"organizations"))).status,200);
  assert.equal(calls.at(-1),"change_organization");
});
