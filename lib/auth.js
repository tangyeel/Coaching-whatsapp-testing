import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { computeQuotaSnapshot } from "@/lib/quota.mjs";

export async function getAuthContext(request) {
  let user = null;
  const authHeader = request?.headers?.get("Authorization");

  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.replace("Bearer ", "").trim();
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/user`, {
        headers: {
          apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
          Authorization: `Bearer ${token}`,
        },
      });
      if (res.ok) {
        user = await res.json();
      }
    } catch (err) {
      console.error("[Auth] Token verification failed:", err);
    }
  }

  // Fallback to cookie-based session
  if (!user) {
    try {
      const supabase = createServerSupabase();
      const { data: { user: cookieUser } } = await supabase.auth.getUser();
      user = cookieUser;
    } catch (err) {
      console.error("[Auth] Cookie session lookup failed:", err);
    }
  }

  if (!user) {
    return { user: null, profile: null, error: "Unauthorized", status: 401 };
  }

  // Fetch user profile + institute + plan_defaults so quota calculations stay live
  const admin = createAdminClient();
  const { data: profile, error: profileErr } = await admin
    .from("profiles")
    .select("*, institutes(*, plan_defaults(*))")
    .eq("id", user.id)
    .single();

  if (profileErr || !profile) {
    if (profileErr) {
      console.error("[Auth] Profile lookup failed:", profileErr.code, profileErr.message);
    }
    return { user, profile: null, error: "Profile not found", status: 404 };
  }

  if (!profile.is_active) {
    return { user, profile, error: "Account deactivated", status: 403 };
  }

  const { institutes: rawInstitute, ...safeProfile } = profile;

  let enrichedInstitute = rawInstitute || null;
  if (enrichedInstitute) {
    const snapshot = computeQuotaSnapshot(enrichedInstitute);
    enrichedInstitute = {
      ...enrichedInstitute,
      effectiveLimit: snapshot.limit,
      effectiveUsed: snapshot.used,
      quotaRemaining: snapshot.remaining,
      usagePct: snapshot.usagePct,
    };
  }

  return {
    user,
    profile: safeProfile,
    role: safeProfile.role,
    instituteId: safeProfile.institute_id,
    institute: enrichedInstitute,
    isGlobalAdmin: safeProfile.role === "global_admin",
    isInstituteAdmin: safeProfile.role === "institute_admin",
    isTeacher: safeProfile.role === "teacher",
  };
}

/**
 * Strip provider credentials and operator-only notes before sending an institute
 * row to a browser client.
 */
export function publicInstitute(institute) {
  if (!institute) return null;
  const {
    gupshup_api_key,
    whatsapp_token,
    phone_number_id,
    gupshup_app_id,
    gupshup_app_name,
    gupshup_source_number,
    operator_notes,
    ...safe
  } = institute;
  return safe;
}

export function isAdminRole(authContext) {
  return Boolean(authContext?.isGlobalAdmin || authContext?.isInstituteAdmin);
}

export function requireInstituteAdmin(authContext, message = "Forbidden: Admin access required") {
  if (!isAdminRole(authContext)) {
    return Response.json({ error: message }, { status: 403 });
  }
  return null;
}

export function requireGlobalAdmin(authContext, message = "Forbidden: Global Admin access required") {
  if (!authContext?.isGlobalAdmin) {
    return Response.json({ error: message }, { status: 403 });
  }
  return null;
}

export function checkInstituteAccess(authContext, targetInstituteId) {
  if (authContext.isGlobalAdmin) return true;
  return authContext.instituteId === targetInstituteId;
}

/**
 * Verify a batch belongs to the caller's institute (unless global_admin) and,
 * if the caller is a teacher, that they are assigned to that batch.
 */
export async function assertBatchAccess(admin, authContext, batchId) {
  if (!batchId) return { error: "batch_id is required", status: 400 };

  let query = admin
    .from("batches")
    .select("id, institute_id, name, deleted_at")
    .eq("id", batchId);

  if (!authContext.isGlobalAdmin) {
    query = query.eq("institute_id", authContext.instituteId);
  }

  const { data: batch, error } = await query.maybeSingle();
  if (error || !batch) {
    return { error: "Batch not found in your institute", status: 404 };
  }

  if (authContext.isTeacher) {
    const { data: assignment } = await admin
      .from("teacher_batch_assignments")
      .select("id")
      .eq("teacher_id", authContext.user.id)
      .eq("batch_id", batchId)
      .eq("institute_id", authContext.instituteId)
      .maybeSingle();

    if (!assignment) {
      return { error: "Access denied to this batch", status: 403 };
    }
  } else if (!isAdminRole(authContext)) {
    return { error: "Forbidden", status: 403 };
  }

  return { ok: true, batch };
}

/**
 * Verify every supplied student ID belongs to the target institute.
 */
export async function assertStudentsInInstitute(admin, instituteId, studentIds) {
  const uniqueIds = [...new Set((studentIds || []).filter(Boolean).map(String))];
  if (uniqueIds.length === 0) return { ok: true, validIds: [] };

  const { data, error } = await admin
    .from("students")
    .select("id")
    .eq("institute_id", instituteId)
    .in("id", uniqueIds);

  if (error) return { error: error.message, status: 500 };

  const validSet = new Set((data || []).map((row) => String(row.id)));
  const missing = uniqueIds.filter((id) => !validSet.has(id));
  if (missing.length > 0) {
    return { error: "One or more students do not belong to your institute", status: 403 };
  }

  return { ok: true, validIds: uniqueIds };
}
