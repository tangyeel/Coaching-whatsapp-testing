import {createAdminClient} from "@/lib/supabase/admin";
import {guardRoute} from "@/lib/monitor.mjs";

// Pending profiles cannot enter the regular authenticated workspace.
export const POST=guardRoute("Staff activation",async request=>{
  const token=request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
  if(!token) return Response.json({error:"Sign in required"},{status:401});
  const admin=createAdminClient();
  const {data:{user},error}=await admin.auth.getUser(token);
  if(error||!user?.email_confirmed_at||!user.email) return Response.json({error:"Verify the invitation first."},{status:403});
  const {data:pending,error:lookup}=await admin.from("staff_invitations").select("institute_id")
    .eq("user_id",user.id).is("revoked_at",null).is("accepted_at",null).maybeSingle();
  if(lookup) throw lookup;
  if(pending){
    const result=await admin.rpc("staff_change",{org:pending.institute_id,actor:user.id,target:user.id,
      operation:"accept",staff_email:user.email});
    if(!result.error) return Response.json({success:true});
  }
  return Response.json({error:"Invitation expired or unavailable. Contact your institute admin."},{status:409});
});
