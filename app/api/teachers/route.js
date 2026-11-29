import { getAuthContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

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
  return Response.json({ data: data || [] });
}

export async function POST(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });
  if (auth.isTeacher) return Response.json({ error: "Only institute admins can create teacher accounts" }, { status: 403 });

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
    const assignments = batch_ids.map((bId) => ({
      institute_id: auth.instituteId,
      teacher_id: authUser.user.id,
      batch_id: bId,
    }));
    await admin.from("teacher_batch_assignments").upsert(assignments, { onConflict: "teacher_id,batch_id" });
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
