import director from "@/lib/directorRoute";
import { checkStudentCapacity } from "@/lib/planLimits.mjs";

export const POST = director("Convert application",async (request,auth,admin,context)=>{
  const {id} = await context.params;
  const {batch_id,existing} = await request.json();
  const {limit} = checkStudentCapacity({planTier:auth.institute.plan_tier,currentCount:0});
  const {data,error} = await admin.rpc("convert_admission",{
    org:auth.instituteId,application:id,placement:batch_id,actor:auth.user.id,capacity:limit,existing:existing || null,
  });
  if (error) return Response.json({error:error.code==="P0001" ? error.message : "Could not enrol student"},{status:409});
  return Response.json({student_id:data});
},"receptionist");
