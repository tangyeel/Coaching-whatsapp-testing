export function workspaceError(profile) {
  if (!profile?.is_active) return "Account deactivated";
  if (profile.role === "global_admin") return null;
  if (!profile.institute_id || !profile.institutes?.is_active ||
      profile.institutes.id !== profile.institute_id) return "Institute unavailable or suspended";
  return null;
}

// Bound the URL size for PostgREST. Validate the entire submission before any write.
export async function assertRoster(admin, instituteId, batchId, ids) {
  if (!batchId || !instituteId || ids.some(id => typeof id !== "string" || !id.trim()) ||
      new Set(ids).size !== ids.length) {
    return { status: 400, error: "Invalid or duplicate student identifiers" };
  }
  for (let start = 0; start < ids.length; start += 100) {
    const chunk = ids.slice(start, start + 100);
    const { data, error } = await admin.from("student_batches")
      .select("student_id, students!inner(id)")
      .eq("institute_id", instituteId).eq("batch_id", batchId)
      .eq("students.institute_id", instituteId).eq("students.is_active", true)
      .is("students.deleted_at", null).in("student_id", chunk);
    if (error) return { status: 503, error: "Could not verify batch membership" };
    const members = new Set(data?.map(row => row.student_id));
    if (chunk.some(id => !members.has(id))) {
      return { status: 403, error: "Only active students in this batch can be included" };
    }
  }
  return { ok: true };
}
