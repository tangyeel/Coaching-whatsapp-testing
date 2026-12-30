import {getAuthContext} from "@/lib/auth";
import {createAdminClient} from "@/lib/supabase/admin";
import {guardRoute} from "@/lib/monitor.mjs";

export const dynamic="force-dynamic";
const fail=(error,status)=>Response.json({error},{status});
const uuid=value=>typeof value==="string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);

async function organizations(request){
  const auth=await getAuthContext(request);
  if(auth.error)return fail(auth.error,auth.status);
  const admin=createAdminClient();
  if(request.method==="GET"){
    if(!auth.isGlobalAdmin&&!auth.isInstituteAdmin)return fail("Access denied.",403);
    const {data,error}=auth.isGlobalAdmin
      ? await admin.from("organizations").select("id,name,owner_id,organization_branches(institute_id)")
      : await admin.rpc("organization_summary",{actor:auth.user.id});
    if(error)return fail("Cannot read branch groups.",500);
    return Response.json({data},{headers:{"Cache-Control":"private, no-store"}});
  }
  if(!auth.isGlobalAdmin)return fail("Platform administrator required.",403);
  const body=await request.json().catch(()=>null);
  const remove=request.method==="DELETE";
  if(remove ? !uuid(body?.id) : (
    body?.verified!==true||typeof body.name!=="string"||body.name.trim().length<2||
    body.name.length>80||!uuid(body.owner)||!Array.isArray(body.branches)||
    body.branches.length<2||!body.branches.every(uuid)
  ))return fail("Verify the owner and select at least two branches.",400);
  const {error}=await admin.rpc("change_organization",{
    actor:auth.user.id,group_id:remove?body.id:null,label:remove?null:body.name,
    owner_user:remove?null:body.owner,branches:remove?null:body.branches
  });
  if(error)return fail("Could not update the group. Refresh and verify branch eligibility.",409);
  return Response.json({success:true});
}
export const GET=guardRoute("Branch summary",organizations);
export const POST=guardRoute("Link branches",organizations);
export const DELETE=guardRoute("Unlink branches",organizations);
