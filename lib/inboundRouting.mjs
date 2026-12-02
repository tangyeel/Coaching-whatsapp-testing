// Inbound routing for the shared CoachingPulse number.
//
// On a custom number the phone_number_id identifies the institute directly. On
// the shared number every institute has the same phone_number_id, so the sender
// is the only thing that says which school the parent belongs to. Guessing
// wrong would send one school's fee figures to another school's parent, so an
// ambiguous match answers nothing instead of picking one.

import { last10Digits } from "./senderMode.mjs";

/**
 * Returns the institute id that owns this parent's conversation, or null when
 * the sender is unknown or matched more than one institute.
 *
 * `admin` is a Supabase service-role client, injected so this is testable.
 */
export async function findInstituteForSharedInbound(admin, senderPhone) {
  const tail = last10Digits(senderPhone);
  if (!tail) return null;

  const { data, error } = await admin
    .from("students")
    .select("institute_id, guardian_phone, student_phone")
    .or(`guardian_phone.ilike.%${tail}%,student_phone.ilike.%${tail}%`)
    .is("deleted_at", null)
    .limit(25);

  if (error || !Array.isArray(data) || data.length === 0) return null;

  // Exact last-10 matches win over a fuzzy ilike hit.
  const exact = data.filter(
    (row) =>
      last10Digits(row.guardian_phone) === tail || last10Digits(row.student_phone) === tail
  );
  const pool = exact.length > 0 ? exact : data;

  const instituteIds = [...new Set(pool.map((row) => row.institute_id).filter(Boolean))];
  return instituteIds.length === 1 ? instituteIds[0] : null;
}
