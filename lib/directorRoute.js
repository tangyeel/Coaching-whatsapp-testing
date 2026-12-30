import { getAuthContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { guardRoute } from "@/lib/monitor.mjs";

function director(label,handler,delegatedRole=null) {
  return guardRoute(label,async (request,context) => {
    const auth = await getAuthContext(request);
    if (auth.error || (!auth.isInstituteAdmin && (!delegatedRole || auth.role!==delegatedRole))) return Response.json({error:auth.error || "Director required"},{status:auth.status || 403});
    return handler(request,auth,createAdminClient(),context);
  });
}
export default director;
