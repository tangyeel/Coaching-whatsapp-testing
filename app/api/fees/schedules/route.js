import director from "@/lib/directorRoute";
import {billingSchedule} from "@/lib/billingSchedule.mjs";

export const dynamic="force-dynamic";
export const GET=director("Fee schedules",async(request,auth,admin)=>{
  const page=Math.min(10000,Math.max(0,parseInt(new URL(request.url).searchParams.get("page"),10)||0));
  const {data,error}=await admin.from("fee_schedules")
    .select("id,title,state,next_due,next_index,failure_code,student:students(full_name,roll_no)")
    .eq("institute_id",auth.instituteId).order("created_at",{ascending:false}).order("id").range(page*25,page*25+24);
  if(error) throw error;
  return Response.json({data});
});

export const POST=director("Manage fee schedules",async(request,auth,admin)=>{
  const input=await request.json().catch(()=>null);
  const action=input?.action;
  if(!["preview","create","pause","resume","stop"].includes(action))
    return Response.json({error:"Invalid operation."},{status:400});
  const args={org:auth.instituteId,actor:auth.user.id,action,target:input.id};
  if(action==="preview" || action==="create"){
    const {period,count,total,start,dates,discount,discount_type}=input;
    const settings={period,count,total,start,dates,discount,discount_type};
    const title=String(input.title||"").trim();
    if(!title||title.length>100||!input.student_id) return Response.json({error:"Select a student and a title."},{status:400});
    let items;
    try {items=billingSchedule(settings,auth.institute);}
    catch(error){return Response.json({error:error.message},{status:400});}
    if(items.some(row=>row.total>2147483647)) return Response.json({error:"Reduce the amount."},{status:400});
    if(action==="preview") return Response.json({items});
    if(JSON.stringify(items)!==JSON.stringify(input.preview)) return Response.json({error:"Preview again before activating."},{status:409});
    Object.assign(args,{target:crypto.randomUUID(),child:input.student_id,label:title,settings,items});
  }
  if(!args.target) return Response.json({error:"Select a schedule."},{status:400});
  const {error}=await admin.rpc("manage_fee_schedule",args);
  if(error) return Response.json({error:"Check active enrolment, existing invoices, duplicate schedules and dates. Refresh before retrying."},{status:409});
  return Response.json({success:true});
});
