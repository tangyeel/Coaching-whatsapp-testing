import { getAuthContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { guardRoute } from "@/lib/monitor.mjs";

async function handleGET(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

  const admin = createAdminClient();
  const [{ data: jobs, error }, { data: broadcasts, error: broadcastErr }] = await Promise.all([
    admin
      .from("message_jobs")
      .select(`
        *,
        creator:profiles(full_name),
        recipients:message_recipients(
          id, phone, status, provider_message_id, error_message, sent_at,
          student:students(full_name)
        )
      `)
      .eq("institute_id", auth.instituteId)
      .order("created_at", { ascending: false })
      .limit(50),
    admin
      .from("broadcasts")
      .select("id, subject, body, sent_count, failed_count, status, created_at, creator:profiles(full_name)")
      .eq("institute_id", auth.instituteId)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  if (error) return Response.json({ error: error.message }, { status: 500 });

  const normalizedJobs = (jobs || []).map((job) => ({
    ...job,
    kind: "job",
    can_retry: true,
  }));

  const normalizedBroadcasts = broadcastErr
    ? []
    : (broadcasts || []).map((b) => ({
        id: `broadcast:${b.id}`,
        kind: "broadcast",
        template_key: b.subject ? `broadcast · ${b.subject}` : "broadcast",
        body: b.body || "",
        status: b.status || "completed",
        success_count: Number(b.sent_count || 0),
        failed_count: Number(b.failed_count || 0),
        total_count: Number(b.sent_count || 0) + Number(b.failed_count || 0),
        creator: b.creator || null,
        created_at: b.created_at,
        can_retry: false,
      }));

  const merged = [...normalizedJobs, ...normalizedBroadcasts]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 60);

  return Response.json({ data: merged });
}

export const GET = guardRoute("Messages history (GET) failed", handleGET);
