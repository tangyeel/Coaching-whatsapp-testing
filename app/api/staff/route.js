import director from "@/lib/directorRoute";
import {checkDurableRateLimit,tooManyRequests} from "@/lib/rateLimit.mjs";

const roles=["institute_admin","receptionist","accountant"];
const fail=(error,status=400)=>Response.json({error},{status});

export const dynamic="force-dynamic";
export const GET=director("Staff list",async(request,auth,admin)=>{
  const {data,error}=await admin.from("profiles")
    .select("id,full_name,email,role,is_active,staff_invitations!staff_invitations_user_id_fkey(expires_at,accepted_at,revoked_at)")
    .eq("institute_id",auth.instituteId).in("role",roles).order("full_name");
  if(error) throw error;
  return Response.json({data},{headers:{"Cache-Control":"private, no-store"}});
});

async function verifyAdmin(auth,admin,password){
  const limit=await checkDurableRateLimit(admin,"staff:"+auth.user.id,6,900000);
  if(!limit.allowed) return tooManyRequests(limit.resetInMs,"Please wait before trying again.");
  if(!auth.user.email || typeof password!=="string" || !password) return fail("Confirm your password.");
  const response=await fetch(process.env.NEXT_PUBLIC_SUPABASE_URL+"/auth/v1/token?grant_type=password",{
    method:"POST",headers:{"Content-Type":"application/json",apikey:process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY},
    body:JSON.stringify({email:auth.user.email,password}),
  });
  if(!response.ok || (await response.json()).user?.id!==auth.user.id) return fail("Password verification failed.",403);
}

export const POST=director("Invite staff",async(request,auth,admin)=>{
  const {email,full_name,role,password}=await request.json().catch(()=>({}));
  if(!roles.includes(role)||typeof email!=="string"||!/^\S+@\S+\.\S+$/.test(email.trim())||
     typeof full_name!=="string"||!full_name.trim()||full_name.length>100) return fail("Check the name, email and role.");
  const denied=await verifyAdmin(auth,admin,password);
  if(denied) return denied;
  const origin=process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL;
  if(!origin || !/^https:\/\//.test(origin)) return fail("Configure the trusted HTTPS site before inviting staff.",503);
  const address=email.trim().toLowerCase();
  // Generate an invitation only for a new identity. Never reset an existing user's password.
  const {data,error}=await admin.auth.admin.generateLink({type:"invite",email:address});
  const id=data?.user?.id;
  const token=data?.properties?.hashed_token;
  if(error||!id||!token||data.user.email?.toLowerCase()!==address) return fail("Cannot invite this address. Check existing accounts.",409);
  const result=await admin.rpc("staff_change",{actor:auth.user.id,org:auth.instituteId,target:id,
    operation:"invite",staff_role:role,staff_email:address,staff_name:full_name.trim()});
  if(result.error) return fail("Could not complete setup. Ask the operator to check the pending account.",409);
  const link=new URL("/activate",origin);
  link.hash=new URLSearchParams({staff:token}).toString();
  return Response.json({link:link.href},{headers:{"Cache-Control":"no-store"}});
});

export const DELETE=director("Revoke staff",async(request,auth,admin)=>{
  const {id,password}=await request.json().catch(()=>({}));
  if(!id||id===auth.user.id) return fail("Ask another administrator to revoke your access.");
  const denied=await verifyAdmin(auth,admin,password);
  if(denied) return denied;
  const {error}=await admin.rpc("staff_change",{actor:auth.user.id,org:auth.instituteId,target:id,operation:"revoke"});
  if(error) return fail("Unable to revoke this account.",409);
  return Response.json({success:true});
});
