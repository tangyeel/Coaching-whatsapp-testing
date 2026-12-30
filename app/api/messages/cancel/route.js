import director from "@/lib/directorRoute";
import {logAudit} from "@/lib/audit";

export const POST = director("messages/cancel",async(request,auth,admin)=>{
  const body=await request.json().catch(()=>null);
  const id=body?.job_id;
  if(typeof id!=="string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))
    return Response.json({error:"Invalid job"},{status:400});
  const {data,error}=await admin.rpc("cancel_dispatch",{org:auth.instituteId,target:id});
  if(error) throw error;
  if(!data) return Response.json({error:"No queued messages remain"},{status:409});
  await logAudit({institute_id:auth.instituteId,actor_email:auth.user.email,actor_id:auth.user.id,action:"dispatch.cancelled",
    entity_type:"message_job",entity_id:id,metadata:{stopped:data}});
  return Response.json({success:true,stopped:data});
});
