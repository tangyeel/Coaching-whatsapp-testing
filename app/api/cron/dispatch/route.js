import { isCronAuthorized } from "@/lib/cronJobs.mjs";
import { markCronRun } from "@/lib/cronHeartbeat.mjs";
import { createAdminClient } from "@/lib/supabase/admin";
import { runDispatch } from "@/lib/dispatchWorker";
import { guardRoute } from "@/lib/monitor.mjs";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const GET = guardRoute("Dispatch worker failed",async request => {
  if (!isCronAuthorized(request)) return Response.json({error:"Unauthorized"},{status:401});
  const admin = createAdminClient();
  const processed = await runDispatch(admin);
  await markCronRun(admin,"dispatch");
  return Response.json({processed});
});
