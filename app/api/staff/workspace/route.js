import {getAuthContext} from "@/lib/auth";
import {createAdminClient} from "@/lib/supabase/admin";
import {guardRoute} from "@/lib/monitor.mjs";

export const dynamic="force-dynamic";
export const GET=guardRoute("Staff workspace",async request=>{
  const auth=await getAuthContext(request);
  if(auth.error) return Response.json({error:auth.error},{status:auth.status});
  const admin=createAdminClient();
  let query;
  if(auth.role==="receptionist"){
    query=admin.from("batches").select("id,name,is_active")
      .eq("institute_id",auth.instituteId).eq("is_active",true).is("deleted_at",null).order("name");
  } else if(auth.role==="accountant"){
    const page=Math.max(0,Math.min(10000,parseInt(new URL(request.url).searchParams.get("page"),10)||0));
    query=admin.from("fee_invoices")
      .select("id,invoice_no,title,amount_due,amount_paid,due_date,student:students(full_name,roll_no)")
      .eq("institute_id",auth.instituteId).in("status",["unpaid","partial"])
      .order("due_date").order("id").range(page*25,page*25+24);
  } else return Response.json({error:"Staff workspace only"},{status:403});
  const {data,error}=await query;
  if(error) throw error;
  return Response.json({data},{headers:{"Cache-Control":"private, no-store"}});
});
