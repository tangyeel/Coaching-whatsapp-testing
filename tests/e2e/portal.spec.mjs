import * as XLSX from "xlsx";
import {test,expect} from "@playwright/test";
const institute={id:"a",name:"Sample School",is_active:true};
const children=[{id:"first",name:"Sample One"},{id:"second",name:"Sample Two"}];
async function open(page,role,path,respond) {
  page.on("pageerror",error=>{throw error;});
  const session={access_token:"fixture",refresh_token:"fixture",expires_at:Math.floor(Date.now()/1000)+3600,user:{id:"fixture"}};
  await page.context().addCookies([{url:"http://127.0.0.1:3210",name:"sb-127-auth-token",value:encodeURIComponent(JSON.stringify(session))}]);
  await page.route("**/*",route=>{
    const url=new URL(route.request().url());
    if(url.hostname!=="127.0.0.1") return route.abort();
    const result=respond?.(url,route.request());
    if(result) return route.fulfill({json:result});
    if(!url.pathname.startsWith("/api/")) return route.continue();
    const student=children.find(c=>c.id===url.searchParams.get("student_id")) || children[0];
    const json={
      "/api/auth/profile":{role,profile:{role,id:"fixture",full_name:"Sample Staff"},institute},
      "/api/batches":{data:[{id:"b",name:"Sample Batch",is_active:true}]},
      "/api/fees/invoices":{data:[{id:"invoice",invoice_no:"SAMPLE",title:"Sample Tuition",student_id:"first",
        student:{full_name:"Sample One"},amount_due:15000,amount_paid:0,status:"unpaid",due_date:"2030-01-01"}]},
      "/api/fees/payments":{error:"Retry the same attempt"},
      "/api/admissions":{data:[{id:"application",student_name:"Sample Applicant",parent_name:"Sample Parent",batch_id:"b"}]},
      "/api/students":{data:[{id:"first",full_name:"Sample One"}]},
      "/api/analytics/attendance":{success:true,students:[{studentId:"first",name:"Sample One",batchId:"b",batch:"Sample Batch",score:0,tests:1,earned:0,possible:10}]},
      "/api/student/profile":!url.searchParams.get("student_id")?{success:true,children}:{success:true,children,student:{...student,institute},invoices:[],payments:[],assessments:[],
        attendance:{percentage:null,present:0,total:0,holidays:0,recentSessions:[]}},
    }[url.pathname] || {data:[]};
    return route.fulfill({json});
  });
  await page.goto(path);
}
test("guardian switches children without inventing attendance",async ({page})=>{
  await open(page,"student","/student");
  await page.getByRole("combobox",{name:"Student",exact:true}).selectOption("first");
  await expect(page.getByRole("combobox",{name:"Student",exact:true})).toHaveValue("first");
  await page.getByRole("combobox",{name:"Student",exact:true}).selectOption("second");
  await expect(page.getByRole("combobox",{name:"Student",exact:true})).toHaveValue("second");
  await expect(page.getByText("No attendance recorded",{exact:true}).first()).toBeVisible();
});
test("teacher opens a zero score and closes the report by keyboard",async ({page})=>{
  await open(page,"teacher","/teacher");
  await page.getByText("Reports",{exact:true}).first().click();
  await expect(page.getByText("0/10 (0%)")).toBeVisible();
  await page.getByRole("button",{name:"Sample One"}).click();
  const heading=page.getByText("Student Academic Report Card",{exact:true});
  await expect(heading).toBeVisible();
  await page.emulateMedia({media:"print"});
  await expect(heading).toBeHidden();
  await expect(page.locator(".printable-area").getByText("Student Name")).toBeVisible();
  await page.emulateMedia({media:"screen"});
  await page.keyboard.press("Escape");
  await expect(heading).toBeHidden();
  await expect(page.getByRole("button",{name:"Sample One"})).toBeFocused();
});

test("director places a pending application",async ({page})=>{
  await open(page,"institute_admin","/dashboard");
  await page.getByRole("button",{name:"Essential Only"}).click({timeout:20000});
  if (page.viewportSize().width<768) await page.getByRole("button",{name:"More",exact:true}).click();
  await page.getByRole("button",{name:"Admissions",exact:true}).click({timeout:15000});
  await expect(page.getByText("Sample Applicant")).toBeVisible();
  page.once("dialog",dialog=>dialog.accept());
  const pending=page.waitForRequest("**/api/admissions/application/convert");
  await page.getByRole("button",{name:"Enrol",exact:true}).click();
  expect((await pending).postDataJSON().batch_id).toBe("b");
  await expect(page.getByText("Student enrolled.",{exact:true})).toBeVisible();
});

test("teacher saves roll call without a message",async ({page})=>{
  await open(page,"teacher","/teacher");
  await page.getByRole("button",{name:"Essential Only"}).click({timeout:15000});
  const saved=page.waitForRequest(r=>r.url().endsWith("/api/attendance/sessions") && r.method()==="POST",{timeout:12000});
  await page.getByRole("button",{name:"Save attendance"}).click({timeout:12000});
  const body=(await saved).postDataJSON();
  expect(body.batch_id).toBe("b");
  expect(body.records).toEqual([expect.objectContaining({student_id:"first",status:"present"})]);
});
test("payment retry uses the same attempt after missing confirmation",async ({page})=>{
  await open(page,"institute_admin","/dashboard");
  await page.getByRole("button",{name:"Essential Only"}).click({timeout:15000});
  await page.getByRole("button",{name:"Fees",exact:true}).click({timeout:10000});
  await page.getByRole("button",{name:"Collect",exact:true}).click({timeout:10000});
  async function pay(){
    const response=page.waitForRequest(r=>r.url().endsWith("/api/fees/payments") && r.method()==="POST",{timeout:10000});
    await page.getByRole("button",{name:"Save Payment",exact:true}).click({timeout:10000});
    return (await response).postDataJSON();
  }
  const first=await pay();
  expect(first.amount).toBe("150");
  expect(first.idempotency_key).toBeTruthy();
  expect((await pay()).idempotency_key).toBe(first.idempotency_key);
});

async function enter(page,role,path,respond){
  await open(page,role,path,respond);
  await page.getByRole("button",{name:"Essential Only"}).click({timeout:25000});
}
async function secondary(page,name){
  if(page.viewportSize().width<768) await page.getByRole("button",{name:"More",exact:true}).click();
  const menu=page.viewportSize().width<768?page.getByRole("dialog",{name:"More sections"}):page;
  await menu.getByRole("button",{name}).first().click();
}
test("operator provisions an enquiry and sees its setup link",async({page})=>{
  const link="https://sample.invalid/setup";
  await enter(page,"global_admin","/admin",url=>{
    if(url.pathname==="/api/demo-requests") return {success:true,data:[{id:"lead",institute_name:"Demo Academy",contact_email:"sample@example.invalid",status:"new"}]};
    if(url.pathname==="/api/demo-requests/onboard") return {success:true,link,email:"sample@example.invalid"};
  });
  await secondary(page,/^Enquiries/);
  const posted=page.waitForRequest("**/api/demo-requests/onboard");
  await page.getByRole("button",{name:"1-Click Onboard"}).click();
  expect((await posted).postDataJSON()).toEqual({enquiry_id:"lead"});
  await expect(page.getByText(link,{exact:true})).toBeVisible();
});
for(const flow of ["setup","reset"]) test(flow+" password with a valid session",async({page})=>{
  await enter(page,"teacher","/"+flow+"-password");
  const fields=page.locator('input[type=password]');
  for(const index of [0,1]) await fields.nth(index).fill("Test-only-Password1");
  const changed=page.waitForRequest(r=>r.url().includes("/auth/v1/user")&&r.method()==="PUT");
  await page.locator('button[type=submit]').click();
  expect((await changed).postDataJSON().password).toBe("Test-only-Password1");
  await expect(page.getByText(flow==="setup"?"Password activated":"Password updated",{exact:true})).toBeVisible();
});
test("Excel zero survives import and save",async({page})=>{
  await enter(page,"teacher","/teacher",url=>{
    if(url.pathname==="/api/assessments") return {data:[{id:"quiz",title:"Quiz",max_marks:10}]};
    if(url.pathname.endsWith("/results")) return {success:true,results:[]};
  });
  await page.getByText("Marks",{exact:true}).first().click();
  await expect(page.locator("#assessment-select")).toHaveValue("quiz");
  const book=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book,XLSX.utils.json_to_sheet([{Name:"Sample One",Marks:0}]),"Scores");
  await page.locator('input[type=file][accept*="xls"]').first().setInputFiles({
    name:"scores.xlsx",mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer:XLSX.write(book,{type:"buffer",bookType:"xlsx"})
  });
  await expect(page.getByText(/Auto-filled scores for 1/)).toBeVisible();
  const save=page.waitForRequest(r=>r.url().endsWith("/quiz/results")&&r.method()==="POST");
  await page.getByRole("button",{name:"Save scores"}).click();
  expect((await save).postDataJSON().results).toEqual([{student_id:"first",marks_obtained:0}]);
});
test("director cancels retry then confirms just the failed job after reload",async({page})=>{
  let retries=0;
  await enter(page,"institute_admin","/dashboard",url=>{
    if(url.pathname==="/api/messages/history") return {data:[{id:"job",status:"partial",created_at:"2026-01-01",total_count:2,success_count:1,failed_count:1,template_key:"attendance"}]};
    if(url.pathname==="/api/messages/retry"){retries++;return {success:true};}
  });
  await page.reload();
  await secondary(page,/^Messages/);
  const retry=page.getByRole("button",{name:/^Retry 1/}).filter({visible:true});
  await retry.click();
  await page.keyboard.press("Escape");
  await expect(page.getByText("Retry failed messages?")).toBeHidden();
  expect(retries).toBe(0);
  await retry.click();
  const sent=page.waitForRequest("**/api/messages/retry");
  await page.getByRole("button",{name:"Retry failed messages",exact:true}).click();
  expect((await sent).postDataJSON()).toEqual({job_id:"job"});
  expect(retries).toBe(1);
});
test("collect invoice then reverse receipt with reason",async({page})=>{
  const receipt={id:"receipt",receipt_no:"REC-1",amount:15000,payment_date:"2026-01-01",payment_mode:"cash",student:{full_name:"Sample One"}};
  let paid=false;
  await enter(page,"institute_admin","/dashboard",(url,req)=>{
    if(url.pathname!=="/api/fees/payments") return;
    if(req.method()==="POST"){paid=true;return {success:true,data:receipt};}
    if(req.method()==="DELETE"){paid=false;return {success:true};}
    return {data:paid?[receipt]:[]};
  });
  await page.getByRole("button",{name:"Fees",exact:true}).click();
  await page.getByRole("button",{name:"Collect",exact:true}).click();
  await page.getByRole("button",{name:"Save Payment",exact:true}).click();
  await expect(page.getByText(/Payment recorded/).first()).toBeVisible();
  await expect(page.locator("#receipt-modal-title")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button",{name:"Reverse",exact:true}).click();
  await page.getByPlaceholder("e.g. Wrong amount entered").fill("Wrong student");
  const deletion=page.waitForRequest(r=>r.method()==="DELETE");
  await page.getByRole("button",{name:"Hold to reverse"}).press("Space",{delay:1050});
  expect((await deletion).postDataJSON()).toEqual({id:"receipt",reason:"Wrong student"});
  await expect(page.getByRole("button",{name:"Reverse",exact:true})).toHaveCount(0);
});

test("director stops waiting recipients after reopening Messages",async({page})=>{
  let stopped=false;
  await enter(page,"institute_admin","/dashboard",(url,request)=>{
    if(url.pathname==="/api/messages/history") return {data:[{id:"job",status:stopped?"cancelled":"processing",can_cancel:!stopped,created_at:"2026-01-01",total_count:2,success_count:1,failed_count:0,template_key:"attendance"}]};
    if(url.pathname==="/api/messages/cancel"){
      stopped=request.postDataJSON().job_id==="job";
      return {success:true,stopped:1};
    }
  });
  await secondary(page,/^Messages/);
  const cancel=page.getByRole("button",{name:"Cancel queued",exact:true});
  await cancel.click();
  await page.getByRole("button",{name:"Stop queued messages"}).click();
  await expect(cancel).toHaveCount(0);
  expect(stopped).toBe(true);
});

test("admin can invite an additional admin without optional employees",async({page})=>{
  await enter(page,"institute_admin","/dashboard",(url,req)=>{
    if(url.pathname==="/api/staff") return req.method()==="POST"?{link:"https://sample.invalid/activate#staff=test"}:{data:[]};
  });
  await secondary(page,/^Staff access/);
  await page.getByLabel("Staff name").fill("Sample Manager");
  await page.getByLabel("Email",{exact:true}).fill("admin@example.invalid");
  await page.getByLabel("Role",{exact:true}).selectOption("institute_admin");
  await page.getByLabel("Your admin password").fill("fixture");
  page.once("dialog",dialog=>dialog.accept());
  await page.getByRole("button",{name:"Create private invitation"}).click();
  await expect(page.getByLabel("Private invitation")).toHaveValue(/staff=test/);
});
test("reception works with applications without guardian grants or money",async({page})=>{
  await enter(page,"receptionist","/dashboard",url=>url.pathname==="/api/staff/workspace"?{data:[{id:"b",name:"Sample Batch",is_active:true}]}:null);
  await expect(page.getByText("Sample Applicant")).toBeVisible();
  await expect(page.getByText("Guardian access")).toHaveCount(0);
  await expect(page.getByRole("button",{name:"Fees"})).toHaveCount(0);
});
test("accountant can collect but cannot send or reverse",async({page})=>{
  await enter(page,"accountant","/dashboard",url=>url.pathname==="/api/staff/workspace"?{data:[
    {id:"inv",invoice_no:"INV-1",amount_due:5000,amount_paid:0,student:{full_name:"Sample Student"}}
  ]}:null);
  await page.getByRole("button",{name:"Collect",exact:true}).click();
  await expect(page.getByText("Send WhatsApp receipt to parent")).toHaveCount(0);
  const payment=page.waitForRequest("**/api/fees/payments");
  await page.getByRole("button",{name:"Save Payment",exact:true}).click();
  expect((await payment).postDataJSON()).toMatchObject({invoice_id:"inv",amount:"50",send_whatsapp:false});
  await expect(page.getByText("Reverse",{exact:true})).toHaveCount(0);
});

test("admin must preview and confirm a fee schedule",async({page})=>{
  const items=[{date:"2030-01-01",total:300000,gst:0}];
  await enter(page,"institute_admin","/dashboard",(url,req)=>{
    if(url.pathname==="/api/fees/schedules"&&req.method()==="POST") return req.postDataJSON().action==="preview"?{items}:{success:true};
  });
  await secondary(page,/^Fee schedules/);
  await page.locator("select[name=student_id]").selectOption("first");
  await page.getByLabel("Invoice title").fill("Course");
  await page.getByLabel("Course total").fill("3000");
  await page.getByLabel("First due date").fill("2030-01-01");
  await page.getByLabel("Instalments",{exact:true}).fill("1");
  await page.getByRole("button",{name:"Preview instalments"}).click();
  await expect(page.getByText(/2030-01-01/)).toBeVisible();
  const post=page.waitForRequest(r=>r.url().endsWith("/api/fees/schedules")&&r.method()==="POST");
  await page.getByRole("button",{name:"Activate schedule"}).click();
  expect((await post).postDataJSON()).toMatchObject({preview:items,action:"create",student_id:"first"});
  await expect(page.getByText(/Schedule saved/)).toBeVisible();
});

test("global operator opens platform profit separately from institute fees",async({page})=>{
  await enter(page,"global_admin","/admin",url=>url.pathname==="/api/admin/expenses"?{
    summary:{received:10000,spent:1000,earned:10000,profit:9000,cash:9000,margin:90},expenses:[]}:null);
  await secondary(page,/^Platform finances/);
  await expect(page.getByText("Estimated operating profit")).toBeVisible();
  await expect(page.getByText("90%",{exact:true})).toBeVisible();
});

test("guardian sees a published zero and no invented attendance",async({page})=>{
  await enter(page,"student","/student",url=>url.pathname==="/api/student/profile"?{
    success:true,children:[children[0]],student:{...children[0],institute},invoices:[],payments:[],assessments:[],
    attendance:{percentage:null,present:0,total:0,holidays:0,recentSessions:[]},
    monthlyReports:[{period:"2026-01-01",sessions:0,present:0,scores:[{subject:"English",title:"Sample quiz",score:0,max:10}]}]
  }:null);
  await page.getByText(/2026-01 · No attendance recorded/).click();
  await expect(page.getByText(/Sample quiz · 0\/10/)).toBeVisible();
});
test("teacher checks a subject and individual score breakdown",async({page})=>{
  await enter(page,"teacher","/teacher",url=>url.pathname==="/api/analytics/attendance"?{success:true,students:[],
    subjects:[{batch:"Morning",batchId:"b",subject:"English",average:50,median:50,lowest:50,highest:50,
      learners:[{id:"s",name:"Sample Learner",percentage:50,results:[{title:"Reading",date:"2026-01-01",score:5,maximum:10}]}]}]}:null);
  await page.getByText("Reports",{exact:true}).first().click();
  await page.getByText("English · Morning").click();
  await page.getByText(/Sample Learner · 50%/).click();
  await expect(page.getByText(/Reading · 5\/10/)).toBeVisible();
});
test("branch owner sees weighted attendance and combined enrolments",async({page})=>{
  await enter(page,"institute_admin","/dashboard",url=>url.pathname==="/api/organizations"?{data:{
    name:"Sample group",branches:[
      {name:"East",attendance:[1,1],paid:10000,balance:0,enrolments:2},
      {name:"West",attendance:[0,3],paid:0,balance:4000,enrolments:5}
    ]}}:null);
  await secondary(page,/^Attendance/);
  await expect(page.getByText("25.0% present",{exact:true})).toBeVisible();
  await expect(page.getByText("7 enrolments",{exact:true})).toBeVisible();
});
