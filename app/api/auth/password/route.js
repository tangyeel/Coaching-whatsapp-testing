import { getAuthContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAudit } from "@/lib/audit";
import { checkRateLimit, tooManyRequests } from "@/lib/rateLimit.mjs";
import { guardRoute } from "@/lib/monitor.mjs";

export const dynamic = "force-dynamic";

// Change the signed-in user's own password. The current password is verified by
// asking Supabase Auth for a fresh token, so a borrowed session cannot be used
// to lock the real owner out.
async function handlePOST(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

  const limit = checkRateLimit(`auth:password:${auth.user.id}`, 5, 15 * 60 * 1000);
  if (!limit.allowed) {
    return tooManyRequests(limit.resetInMs, "Too many password attempts. Try again in a few minutes.");
  }

  const body = await request.json().catch(() => ({}));
  const currentPassword = String(body.current_password || "");
  const newPassword = String(body.new_password || "");

  if (!currentPassword || !newPassword) {
    return Response.json({ error: "Current and new password are required" }, { status: 400 });
  }
  if (newPassword.length < 8) {
    return Response.json({ error: "New password must be at least 8 characters" }, { status: 400 });
  }
  if (newPassword === currentPassword) {
    return Response.json({ error: "New password must be different from the current one" }, { status: 400 });
  }
  if (!auth.user.email) {
    return Response.json({ error: "This account has no email address on file" }, { status: 400 });
  }

  const verifyRes = await fetch(
    `${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/token?grant_type=password`,
    {
      method: "POST",
      headers: {
        apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email: auth.user.email, password: currentPassword }),
    }
  );

  if (!verifyRes.ok) {
    return Response.json({ error: "Current password is incorrect" }, { status: 403 });
  }

  const admin = createAdminClient();
  const { error: updateErr } = await admin.auth.admin.updateUserById(auth.user.id, {
    password: newPassword,
  });

  if (updateErr) return Response.json({ error: updateErr.message }, { status: 500 });

  await admin.from("profiles").update({ password_changed: true }).eq("id", auth.user.id);

  await logAudit({
    institute_id: auth.instituteId,
    actor_id: auth.user.id,
    actor_email: auth.user.email,
    action: "auth.password_changed",
    entity_type: "profile",
    entity_id: auth.user.id,
    entity_name: auth.profile?.full_name || auth.user.email,
  });

  return Response.json({ success: true, message: "Password updated" });
}

export const POST = guardRoute("Password change failed", handlePOST);
