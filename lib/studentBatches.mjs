/**
 * Helpers around student_batches. students.batch_id remains the primary batch
 * (welcome message, default filter, exports); this table is the real roster a
 * batch is built from, so a child in Science and Maths appears in both.
 */

const MAX_IDS_PER_QUERY = 100;

function uniqueIds(values) {
  return [...new Set((values || []).filter(Boolean).map(String))];
}

export async function liveBatchIds(admin, instituteId, batchIds) {
  const ids = uniqueIds(batchIds);
  if (ids.length === 0) return [];
  const { data, error } = await admin
    .from("batches")
    .select("id")
    .eq("institute_id", instituteId)
    .is("deleted_at", null)
    .in("id", ids);
  if (error) throw error;
  return (data || []).map((b) => b.id);
}

/** Every batch a student belongs to, oldest membership first. */
export async function studentBatchIds(admin, instituteId, studentId) {
  const { data, error } = await admin
    .from("student_batches")
    .select("batch_id")
    .eq("institute_id", instituteId)
    .eq("student_id", studentId);
  if (error) throw error;
  return (data || []).map((row) => row.batch_id);
}

/** Ids of every student on a batch roster, regardless of their primary batch. */
export async function batchStudentIds(admin, instituteId, batchId) {
  const { data, error } = await admin
    .from("student_batches")
    .select("student_id")
    .eq("institute_id", instituteId)
    .eq("batch_id", batchId);
  if (error) throw error;
  return (data || []).map((row) => row.student_id);
}

async function insertMemberships(admin, instituteId, studentId, batchIds) {
  const rows = uniqueIds(batchIds).map((batchId) => ({
    institute_id: instituteId,
    student_id: studentId,
    batch_id: batchId,
  }));
  if (rows.length === 0) return null;
  const { error } = await admin
    .from("student_batches")
    .upsert(rows, { onConflict: "student_id,batch_id", ignoreDuplicates: true });
  return error || null;
}

/**
 * Adds a student to batches. Existing memberships are left alone, so the same
 * child can be dropped into a second subject batch without losing the first.
 */
export async function addStudentToBatches(admin, { instituteId, studentId, batchIds }) {
  const valid = await liveBatchIds(admin, instituteId, batchIds);
  return insertMemberships(admin, instituteId, studentId, valid);
}

/**
 * Makes the supplied list the complete roster for this student. Used when a
 * director edits "Batches" on an existing student.
 */
export async function setStudentBatches(admin, { instituteId, studentId, batchIds }) {
  const valid = uniqueIds(await liveBatchIds(admin, instituteId, batchIds));
  const current = await studentBatchIds(admin, instituteId, studentId);
  const toAdd = valid.filter((id) => !current.includes(id));
  const toRemove = current.filter((id) => !valid.includes(id));

  if (toAdd.length > 0) {
    const error = await insertMemberships(admin, instituteId, studentId, toAdd);
    if (error) return error;
  }
  if (toRemove.length > 0) {
    const { error } = await admin
      .from("student_batches")
      .delete()
      .eq("institute_id", instituteId)
      .eq("student_id", studentId)
      .in("batch_id", toRemove);
    if (error) return error;
  }
  return null;
}

/**
 * Removes one or more batch memberships from a student without touching any
 * other batch, the student record, or their history. Used by "remove from
 * batch", which is a roster change and not a student leaving.
 */
export async function removeStudentFromBatches(admin, { instituteId, studentId, batchIds }) {
  const ids = uniqueIds(batchIds);
  if (!studentId || ids.length === 0) return null;
  const { error } = await admin
    .from("student_batches")
    .delete()
    .eq("institute_id", instituteId)
    .eq("student_id", studentId)
    .in("batch_id", ids);
  return error || null;
}

/**
 * Adds the batch arrays to a page of students with a bounded number of queries,
 * so the directory and broadcast modal can show every subject a child attends.
 * Archived batches are dropped here, so a deleted batch cannot come back as a
 * membership chip, and the lookup is scoped to the caller's institute.
 */
export async function attachBatchMemberships(admin, students, instituteId) {
  const list = students || [];
  if (list.length === 0) return list;
  const ids = list.map((s) => s.id);
  const rows = [];
  for (let i = 0; i < ids.length; i += MAX_IDS_PER_QUERY) {
    let query = admin
      .from("student_batches")
      .select("student_id, batch_id, batches(id, name, is_active, deleted_at)")
      .in("student_id", ids.slice(i, i + MAX_IDS_PER_QUERY));
    if (instituteId) query = query.eq("institute_id", instituteId);
    const { data, error } = await query;
    if (error) throw error;
    rows.push(...(data || []));
  }

  const byStudent = new Map();
  for (const row of rows) {
    const batch = Array.isArray(row.batches) ? row.batches[0] : row.batches;
    if (!batch || batch.deleted_at || batch.is_active === false) continue;
    const entry = byStudent.get(row.student_id) || [];
    entry.push({ id: row.batch_id, name: batch.name || null });
    byStudent.set(row.student_id, entry);
  }

  return list.map((student) => {
    const memberships = byStudent.get(student.id) || [];
    // A student whose membership row predates the migration still has the
    // primary batch on the row itself.
    const batchesList =
      memberships.length > 0
        ? memberships
        : student.batches
          ? [{ id: student.batches.id, name: student.batches.name }]
          : [];
    return {
      ...student,
      batch_ids: batchesList.map((b) => b.id),
      batch_names: batchesList.map((b) => b.name).filter(Boolean),
    };
  });
}
