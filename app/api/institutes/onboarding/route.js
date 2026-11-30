import { getAuthContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { guardRoute } from "@/lib/monitor.mjs";

/**
 * Institute-wide onboarding state. Storing the dismissal on the institute
 * (instead of localStorage) means every admin of the workspace sees the same
 * checklist state on every device.
 */
async function handlePATCH(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

  if (!auth.isInstituteAdmin && !auth.isGlobalAdmin) {
    return Response.json({ error: "Admin access required" }, { status: 403 });
  }

  const body = await request.json().catch(() => ({}));
  const updates = {};

  if (body.dismissed === true) updates.onboarding_dismissed_at = new Date().toISOString();
  if (body.dismissed === false) updates.onboarding_dismissed_at = null;
  // Changing the WhatsApp app invalidates the old delivery proof.
  if (body.reverify_whatsapp === true) updates.whatsapp_verified_at = null;

  if (Object.keys(updates).length === 0) {
    return Response.json({ error: "Nothing to update" }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("institutes")
    .update(updates)
    .eq("id", auth.instituteId)
    .select("whatsapp_verified_at, onboarding_dismissed_at")
    .single();

  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ success: true, data });
}

export const PATCH = guardRoute("Institutes onboarding (PATCH) failed", handlePATCH);
