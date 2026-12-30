import { getAuthContext, publicInstitute } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { guardRoute } from "@/lib/monitor.mjs";

async function handleGET(request) {
  const auth = await getAuthContext(request);
  if (auth.error) {
    return Response.json({ error: auth.error }, { status: auth.status });
  }

  const institute = publicInstitute(auth.institute);
  const { id, name, logo_url, banner_color, address, contact_phone } = institute || {};
  return Response.json({
    user: {
      id: auth.user.id,
      email: auth.user.email,
    },
    profile: auth.profile,
    institute: !auth.isInstituteAdmin && !auth.isGlobalAdmin
      ? { id, name, logo_url, banner_color, address, contact_phone }
      : institute,
    role: auth.role,
  });
}

async function handlePATCH(request) {
  const auth = await getAuthContext(request);
  if (auth.error) {
    return Response.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json();
  const updates = {};
  if (body.password_changed !== undefined) updates.password_changed = Boolean(body.password_changed);
  if (body.full_name !== undefined) updates.full_name = String(body.full_name).trim();
  if (body.phone !== undefined) updates.phone = String(body.phone).trim();

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("profiles")
    .update(updates)
    .eq("id", auth.user.id)
    .select()
    .single();

  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ success: true, profile: data });
}

export const GET = guardRoute("Auth profile (GET) failed", handleGET);

export const PATCH = guardRoute("Auth profile (PATCH) failed", handlePATCH);
