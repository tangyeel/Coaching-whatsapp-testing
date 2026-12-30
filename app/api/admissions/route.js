import director from "@/lib/directorRoute";
export const dynamic = "force-dynamic";
export const GET = director("List applications",async (request,auth,admin)=>{
  const params = new URL(request.url).searchParams;
  const offset = Math.max(0,parseInt(params.get("page"),10)||0)*20;
  const {data,error} = await admin.from("admissions").select("*").eq("institute_id",auth.instituteId)
    .eq("status",params.get("status") || "pending").order("created_at",{ascending:false}).order("id").range(offset,offset+19);
  if (error) throw error;
  if (!data.length || data[0].status!=="pending") return Response.json({data});
  const {data:matches,error:lookup} = await admin.from("students").select("id,full_name,guardian_phone,roll_no")
    .eq("institute_id",auth.instituteId).eq("is_active",true).is("deleted_at",null)
    .in("guardian_phone",[...new Set(data.map(row=>row.parent_phone))]);
  if (lookup) throw lookup;
  return Response.json({data:data.map(row=>({...row,
    matches:matches.filter(student=>student.guardian_phone===row.parent_phone)
  }))});
},"receptionist");
export const PATCH = director("Review application",async (request,auth,admin)=>{
  const {id,notes,follow_up,reject,stage,lead_source,loss_reason,demo_at,last_contact} = await request.json();
  if(stage && !["new","contacted","demo_booked","demo_attended","interested","fee_discussion"].includes(stage))
    return Response.json({error:"Invalid stage"},{status:400});
  const updates = {notes:String(notes || "").slice(0,500),follow_up:follow_up || null};
  if(stage) Object.assign(updates,{stage,lead_source:String(lead_source||"unknown").slice(0,60),
    demo_at:demo_at ? demo_at+"+05:30" : null,last_contact:last_contact||null,loss_reason:reject?String(loss_reason||"").slice(0,240):null});
  if (reject === true) Object.assign(updates,{status:"rejected",decided_at:new Date().toISOString(),decided_by:auth.user.id});
  const {data,error} = await admin.from("admissions").update(updates).eq("institute_id",auth.instituteId)
    .eq("id",id).eq("status","pending").select("id").maybeSingle();
  if (error || !data) return Response.json({error:"Cannot update application"},{status:409});
  return Response.json({success:true});
},"receptionist");
