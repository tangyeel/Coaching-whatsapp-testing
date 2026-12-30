import {getAuthContext} from "@/lib/auth";
import {createAdminClient} from "@/lib/supabase/admin";
import {guardRoute} from "@/lib/monitor.mjs";
import {platformSummary} from "@/lib/platformFinance.mjs";
import {allReportRows} from "@/lib/attendanceStats.mjs";
import {logAudit} from "@/lib/audit";

export const dynamic="force-dynamic";
const failure=(error,status=400)=>Response.json({error},{status});
async function finance(request){
  const auth=await getAuthContext(request);
  if(auth.error||!auth.isGlobalAdmin) return failure("Platform administrator required.",auth.status||403);
  const admin=createAdminClient();
  if(request.method==="GET"){
    const month=new URL(request.url).searchParams.get("month");
    if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(month))return failure("Select a month.");
    const first=month+"-01";
    const after=new Date(first);
    after.setUTCMonth(after.getUTCMonth()+1);
    const last=after.toISOString().slice(0,10);
    const [payments,expenses]=await Promise.all([
      allReportRows(admin.from("subscriptions").select("id,amount_paise,status,currency,collected_at,created_at,billing_period_start,billing_period_end")
        .eq("status","paid").eq("currency","INR")),
      allReportRows(admin.from("platform_expenses").select("id,category,description,paid_on,amount_paise")
        .gte("paid_on",first).lt("paid_on",last).order("paid_on",{ascending:false})),
    ]);
    return Response.json({summary:platformSummary(payments,expenses,month),expenses},{headers:{"Cache-Control":"private, no-store"}});
  }
  const body=await request.json().catch(()=>({}));
  const {id,paid_on,category,description,amount}=body;
  if(!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id) ||
    !/^20\d\d-\d\d-\d\d$/.test(paid_on)||!Number.isFinite(Date.parse(paid_on))||
    new Date(paid_on).toISOString().slice(0,10)!==paid_on||
    paid_on>new Date(Date.now()+19800000).toISOString().slice(0,10)||
    !["Domain","Hosting","Messaging","Support","Sales","Other"].includes(category)||
    typeof description!=="string"||!description.trim()||description.length>200||
    !/^\d{1,8}(\.\d{1,2})?$/.test(amount)||Number(amount)<=0) return failure("Check expense details.");
  const {error}=await admin.from("platform_expenses").insert({id,recorded_by:auth.user.id,category,
    description:description.trim(),amount_paise:Math.round(Number(amount)*100),paid_on});
  if(error?.code==="23505")return failure("This entry already exists. Refresh before recording another expense.",409);
  if(error)throw error;
  await logAudit({actor_id:auth.user.id,actor_email:auth.user.email,entity_type:"expense",entity_id:id,action:"expense.recorded"});
  return Response.json({success:true});
}
export const GET=guardRoute("Platform ledger",finance);
export const POST=guardRoute("Record expense",finance);
