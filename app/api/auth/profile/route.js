import { getAuthContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { guardRoute } from "@/lib/monitor.mjs";

// Provider credentials live on the institute row, and getAuthContext loads that
// row with `*`. They must never leave the server: the portal only reads
// branding, plan, quota and onboarding fields.
function publicInstitute(institute) {
  if (!institute) return null;
  const {
    gupshup_api_key,
    whatsapp_token,
    phone_number_id,
    gupshup_app_id,
    gupshup_app_name,
    gupshup_source_number,
    ...safe
  } = institute;
  return safe;
}

async function handleGET(request) {
  const auth = await getAuthContext(request);
  if (auth.error) {
    return Response.json({ error: auth.error }, { status: auth.status });
  }

  return Response.json({
    user: {
      id: auth.user.id,
      email: auth.user.email,
    },
    profile: auth.profile,
    institute: publicInstitute(auth.institute),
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
