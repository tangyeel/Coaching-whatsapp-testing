import director from "@/lib/directorRoute";
import { logAudit } from "@/lib/audit";

export const POST = director("Manage guardian",async (request,auth,admin)=>{
  const {student_id,email:input,revoke} = await request.json();
  const email = String(input || "").trim().toLowerCase();
  if (!email.includes("@")) return Response.json({error:"Enter a guardian email"},{status:400});
  const {data:student} = await admin.from("students").select("id,guardian_name,full_name,is_active,deleted_at")
    .eq("institute_id",auth.instituteId).eq("id",student_id).single();
  if (!student || (!revoke && (!student.is_active || student.deleted_at))) return Response.json({error:"Student unavailable"},{status:404});
  const {data:matches,error} = await admin.from("profiles").select("id,role,institute_id,is_active")
    .eq("email",email);
  if (error) throw error;
  let profile = matches[0];
  const conflict = () => Response.json({error:"Account needs review. Check the email and institute."},{status:409});
  if (matches.length>1 || (profile && (profile.role!=="student" || profile.institute_id!==auth.instituteId))) return conflict();
  if (!revoke) {
    const site = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL;
    if (!site) return Response.json({error:"Configure the portal URL first"},{status:503});
    const redirectTo = new URL("/setup-password",site).href;
    if (!profile) {
      const {data:invite,error:inviteError} = await admin.auth.admin.inviteUserByEmail(email,{redirectTo});
      if (inviteError || !invite.user) return conflict();
      const {data,error:createError} = await admin.from("profiles").insert({
        id:invite.user.id,email,role:"student",institute_id:auth.instituteId,full_name:student.guardian_name || "Guardian"
      }).select("id").single();
      if (createError) throw createError;
      profile = data;
    } else {
      const {data:account} = await admin.auth.admin.getUserById(profile.id);
      if (!profile.is_active || account?.user?.email?.toLowerCase()!==email) return conflict();
      if (!account.user.email_confirmed_at) {
        const {error:resendError} = await admin.auth.admin.inviteUserByEmail(email,{redirectTo});
        if (resendError) return conflict();
      }
    }
  }
  if (!profile) return conflict();
  const link = {guardian_id:profile.id,student_id,institute_id:auth.instituteId};
  const result = revoke
    ? await admin.from("guardian_students").update({revoked_at:new Date().toISOString()}).match(link).select("student_id").single()
    : await admin.from("guardian_students").upsert({...link,accepted_at:null,revoked_at:null,
        expires_at:new Date(Date.now()+7*86400000).toISOString()},{onConflict:"guardian_id,student_id"});
  if (result.error) return conflict();
  await logAudit({institute_id:auth.instituteId,actor_id:auth.user.id,actor_email:auth.user.email,
    action:revoke ? "guardian.revoked":"guardian.invited",entity_type:"student",entity_id:student_id,
    entity_name:student.full_name,metadata:{guardian_id:profile.id}});
  return Response.json({success:true});
});
