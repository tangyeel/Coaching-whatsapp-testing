import { getAuthContext, requireInstituteAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAudit } from "@/lib/audit";
import { guardRoute } from "@/lib/monitor.mjs";

async function handleGET(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });
  const forbidden = requireInstituteAdmin(auth);
  if (forbidden) return forbidden;

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("profiles")
    .select(`
      id, full_name, email, phone, is_active, created_at,
      teacher_batch_assignments(batch_id, batches(id, name))
    `)
    .eq("institute_id", auth.instituteId)
    .eq("role", "teacher")
    .order("full_name", { ascending: true });

  if (error) return Response.json({ error: error.message }, { status: 500 });
  const mapped = (data || []).map((teacher) => ({
    ...teacher,
    assigned_batches: (teacher.teacher_batch_assignments || [])
      .map((a) => a.batches)
      .filter(Boolean),
  }));
  return Response.json({ data: mapped });
}

async function handlePOST(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });
  const forbidden = requireInstituteAdmin(auth, "Only institute admins can create teacher accounts");
  if (forbidden) return forbidden;

  const body = await request.json();
  const { full_name, email, password, phone, batch_ids } = body;

  if (!full_name?.trim() || !email?.trim() || !password) {
    return Response.json({ error: "Full name, email, and password are required" }, { status: 400 });
  }

  const admin = createAdminClient();

  const { data: authUser, error: authErr } = await admin.auth.admin.createUser({
    email: email.trim(),
    password: password,
    email_confirm: true,
  });

  if (authErr) {
    return Response.json({ error: authErr.message }, { status: 400 });
  }

  const { data: profile, error: profErr } = await admin
    .from("profiles")
    .upsert({
      id: authUser.user.id,
      institute_id: auth.instituteId,
      role: "teacher",
      full_name: full_name.trim(),
      email: email.trim(),
      phone: phone?.trim() || null,
      is_active: true,
      password_changed: false,
    })
    .select()
    .single();

  if (profErr) {
    return Response.json({ error: profErr.message }, { status: 500 });
  }

  if (Array.isArray(batch_ids) && batch_ids.length > 0) {
    const requestedIds = [...new Set(batch_ids.filter(Boolean).map(String))];
    const { data: ownedBatches } = await admin
      .from("batches")
      .select("id")
      .eq("institute_id", auth.instituteId)
      .is("deleted_at", null)
      .in("id", requestedIds);

    const validIds = (ownedBatches || []).map((b) => b.id);
    if (validIds.length > 0) {
      const assignments = validIds.map((bId) => ({
        institute_id: auth.instituteId,
        teacher_id: authUser.user.id,
        batch_id: bId,
      }));
      await admin.from("teacher_batch_assignments").upsert(assignments, { onConflict: "teacher_id,batch_id" });
    }
  }

  // Generate instant 1-click setup link so admin can share via WhatsApp/Copy immediately
  let inviteLink = null;
  try {
    const siteUrl =
      process.env.NEXT_PUBLIC_APP_URL ||
      process.env.NEXT_PUBLIC_SITE_URL ||
      new URL(request.url).origin;
    const { data: linkData } = await admin.auth.admin.generateLink({
      type: "recovery",
      email: email.trim(),
      options: { redirectTo: `${siteUrl}/setup-password` },
    });
    inviteLink = linkData?.properties?.action_link || null;
  } catch {
    // Non-blocking
  }

  return Response.json({
    success: true,
    data: profile,
    inviteLink,
    message: `Teacher account created for ${full_name}`,
  });
}

export const GET = guardRoute("Teachers (GET) failed", handleGET);

// Deactivate or restore a faculty account. A deactivated profile is rejected by
// getAuthContext, so the login stops working immediately while the batch
// assignments stay intact for a later reactivation.
async function handlePATCH(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });
  const forbidden = requireInstituteAdmin(auth, "Only institute admins can manage staff access");
  if (forbidden) return forbidden;

  const body = await request.json().catch(() => ({}));
  const { teacher_id, is_active } = body;

  if (!teacher_id || typeof is_active !== "boolean") {
    return Response.json({ error: "teacher_id and is_active are required" }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: teacher, error: fetchErr } = await admin
    .from("profiles")
    .select("id, full_name, email, role, is_active")
    .eq("id", teacher_id)
    .eq("institute_id", auth.instituteId)
    .eq("role", "teacher")
    .single();

  if (fetchErr || !teacher) return Response.json({ error: "Teacher not found in your institute" }, { status: 404 });

  const { data, error } = await admin
    .from("profiles")
    .update({ is_active })
    .eq("id", teacher.id)
    .eq("institute_id", auth.instituteId)
    .select("id, full_name, email, is_active")
    .single();

  if (error) return Response.json({ error: error.message }, { status: 500 });

  await logAudit({
    institute_id: auth.instituteId,
    actor_id: auth.user.id,
    actor_email: auth.user.email,
    action: is_active ? "teacher.reactivated" : "teacher.deactivated",
    entity_type: "teacher",
    entity_id: teacher.id,
    entity_name: teacher.full_name,
    metadata: { email: teacher.email },
  });

  return Response.json({
    success: true,
    data,
    message: is_active
      ? `${teacher.full_name} can sign in again`
      : `${teacher.full_name} has been deactivated`,
  });
}

export const PATCH = guardRoute("Teachers (PATCH) failed", handlePATCH);

export const POST = guardRoute("Teachers (POST) failed", handlePOST);
