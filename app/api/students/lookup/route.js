import { getAuthContext, requireInstituteAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizePhone } from "@/lib/utils";
import { guardRoute } from "@/lib/monitor.mjs";

/**
 * Guardian lookup used by the enrollment form. Returns every live student on
 * that number so the UI can warn about siblings and an exact duplicate before
 * submitting.
 */
async function handleGET(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

  const forbidden = requireInstituteAdmin(auth, "Teachers cannot look up guardians");
  if (forbidden) return forbidden;

  const { searchParams } = new URL(request.url);
  const phone = normalizePhone(searchParams.get("phone"));
  if (!/^91[6-9]\d{9}$/.test(phone)) {
    return Response.json({ data: { students: [], siblings: 0, duplicate: null } });
  }

  const name = String(searchParams.get("name") || "").trim().toLowerCase();

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("students")
    .select("id, full_name, roll_no, batch_id, batches(name)")
    .eq("institute_id", auth.instituteId)
    .eq("guardian_phone", phone)
    .is("deleted_at", null)
    .order("full_name", { ascending: true });

  if (error) return Response.json({ error: error.message }, { status: 500 });

  const students = (data || []).map((s) => ({
    id: s.id,
    full_name: s.full_name,
    roll_no: s.roll_no,
    batch_name: s.batches?.name || null,
  }));

  const duplicate = name
    ? students.find((s) => s.full_name.trim().toLowerCase() === name) || null
    : null;
  // A namesake already on this number is the duplicate, not a sibling.
  const siblings = students.filter((s) => s.id !== duplicate?.id);

  return Response.json({
    data: {
      students: siblings,
      siblings: siblings.length,
      duplicate,
    },
  });
}

export const GET = guardRoute("Students lookup (GET) failed", handleGET);
