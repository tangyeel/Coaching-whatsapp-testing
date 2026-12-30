import director from "@/lib/directorRoute";

export const dynamic="force-dynamic";
export const GET=director("Report schedule",async(request,auth)=>{
  return Response.json({next:auth.institute.monthly_reports_from || null});
});
export const POST=director("Monthly report settings",async(request,auth,admin)=>{
  const {enabled}=await request.json();
  if(typeof enabled!=="boolean") return Response.json({error:"Invalid report setting"},{status:400});
  const month=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Kolkata"}).format(new Date()).slice(0,7)+"-01";
  const {error}=await admin.from("institutes").update({monthly_reports_from:enabled?(auth.institute.monthly_reports_from||month):null})
    .eq("id",auth.instituteId);
  if(error) throw error;
  return Response.json({next:enabled?(auth.institute.monthly_reports_from||month):null});
});
