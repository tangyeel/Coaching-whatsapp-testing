import { getAuthContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { guardRoute } from "@/lib/monitor.mjs";

async function handleGET(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

  const { searchParams } = new URL(request.url);
  const singleJobId = searchParams.get("job_id");
  const studentId = searchParams.get("student_id");
  const limit = Math.min(50, Math.max(1, parseInt(searchParams.get("limit") || "25", 10) || 25));

  const admin = createAdminClient();

  const academicTemplates = ["attendance_absent","attendance_present","attendance_summary","marks_update"];
  // Optional per-student delivery timeline lookup (lean capped query).
  if (studentId) {
    const studentLimit = Math.min(20, Math.max(1, parseInt(searchParams.get("limit") || "10", 10) || 10));
    const { data: student } = await admin
      .from("students")
      .select("id")
      .eq("id", studentId)
      .eq("institute_id", auth.instituteId)
      .maybeSingle();
    if (!student) return Response.json({ error: "Student not found" }, { status: 404 });

    let recQuery = admin
      .from("message_recipients")
      .select(
        "id, phone, status, provider_message_id, error_message, sent_at, job:message_jobs!inner(id, institute_id, template_key, status, created_by, created_at)"
      )
      .eq("student_id", student.id)
      .eq("job.institute_id", auth.instituteId)
      .order("sent_at", { ascending: false, nullsFirst: false })
      .order("id", { ascending: false })
      .limit(studentLimit);

    if (auth.isTeacher) {
      recQuery = recQuery.eq("job.created_by", auth.user.id);
    }

    const { data: rows, error: recErr } = await recQuery;
    if (recErr) return Response.json({ error: recErr.message }, { status: 500 });

    const timeline = (rows || [])
      .filter((r) => !auth.isTeacher || !String(r.job?.template_key || "").startsWith("fee_"))
      .map((r) => ({
        id: r.id,
        template_key: r.job?.template_key || "notification",
        phone: r.phone,
        status: r.status,
        error_message: r.error_message || null,
        provider_message_id: r.provider_message_id || null,
        sent_at: r.sent_at || r.job?.created_at || null,
      }));

    return Response.json({ data: timeline });
  }

  // Optional single-job detail lookup returns full recipients for one job.
  if (singleJobId) {
    let jobQuery = admin
      .from("message_jobs")
      .select("id, institute_id, created_by")
      .eq("id", singleJobId)
      .eq("institute_id", auth.instituteId);
    if (auth.isTeacher) jobQuery = jobQuery.eq("created_by", auth.user.id).in("template_key",academicTemplates);
    const { data: job } = await jobQuery.maybeSingle();
    if (!job) return Response.json({ error: "Job not found" }, { status: 404 });

    const { data: recipients, error: recErr } = await admin
      .from("message_recipients")
      .select("id, phone, status, provider_message_id, error_message, sent_at, student:students(full_name)")
      .eq("job_id", job.id)
      .order("id", { ascending: true })
      .limit(200);

    if (recErr) return Response.json({ error: recErr.message }, { status: 500 });
    return Response.json({ data: recipients || [] });
  }

  // Cap nested recipients per job to avoid transferring 25,000+ rows on dashboard load
  // (protects Supabase Free 5 GB/month egress).
  let jobsQuery = admin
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
    .limit(limit)
    .limit(50, { foreignTable: "message_recipients" });

  // Teachers only see their own dispatches.
  if (auth.isTeacher) {
    jobsQuery = jobsQuery.eq("created_by", auth.user.id).in("template_key",academicTemplates);
  }

  const broadcastsPromise = auth.isTeacher
    ? Promise.resolve({ data: [], error: null })
    : admin
        .from("broadcasts")
        .select("id, subject, body, sent_count, failed_count, status, created_at, creator:profiles(full_name)")
        .eq("institute_id", auth.instituteId)
        .order("created_at", { ascending: false })
        .limit(limit);

  const [{ data: jobs, error }, { data: broadcasts, error: broadcastErr }] = await Promise.all([
    jobsQuery,
    broadcastsPromise,
  ]);

  if (error) return Response.json({ error: error.message }, { status: 500 });

  const normalizedJobs = (jobs || []).map((job) => ({
    ...job,
    ...(auth.isTeacher ? {estimated_cost_paise:undefined} : {}),
    kind: "job",
    can_retry: !auth.isTeacher && job.status !== "cancelled",
    can_cancel: auth.isInstituteAdmin && ["pending","processing"].includes(job.status) && job.recipients?.some(row=>["pending","leased"].includes(row.status)),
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
    .slice(0, limit);

  return Response.json({ data: merged });
}

export const GET = guardRoute("Messages history (GET) failed", handleGET);
