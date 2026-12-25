import { getAuthContext, requireInstituteAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizePhone } from "@/lib/utils";
import { logAudit } from "@/lib/audit";
import { checkStudentCapacity, checkBatchCapacity } from "@/lib/planLimits.mjs";
import { trialWriteBlock, trialBlockResponse as trialResponse } from "@/lib/trial.mjs";
import { guardRoute } from "@/lib/monitor.mjs";
import { currentAcademicYear } from "@/lib/academicYear.mjs";
import { liveBatchIds, addStudentToBatches, setStudentBatches, attachBatchMemberships } from "@/lib/studentBatches.mjs";
import {
  mapRosterRow,
  markRosterDuplicates,
  parseRupeeAmount,
  rosterRowKey,
} from "@/lib/studentRoster.mjs";

const MAX_IMPORT_ROWS = 500;
const INSERT_CHUNK = 200;
const UPDATE_CONCURRENCY = 8;

function isIndianMobile(phone) {
  return /^91[6-9]\d{9}$/.test(phone || "");
}

function feePaiseFromBody(body) {
  if (Number.isInteger(body.monthly_fee_paise) && body.monthly_fee_paise >= 0) {
    return body.monthly_fee_paise;
  }
  return parseRupeeAmount(body.monthly_fee);
}

async function countActiveStudents(admin, instituteId) {
  const { count } = await admin
    .from("students")
    .select("id", { count: "exact", head: true })
    .eq("institute_id", instituteId)
    .is("deleted_at", null);
  return count || 0;
}

async function countActiveBatches(admin, instituteId) {
  const { count } = await admin
    .from("batches")
    .select("id", { count: "exact", head: true })
    .eq("institute_id", instituteId)
    .is("deleted_at", null);
  return count || 0;
}

/** Loads every live student of the institute so imports can match by name + phone. */
async function listExistingStudents(admin, instituteId) {
  const pageSize = 1000;
  const all = [];
  for (let from = 0; from < 10000; from += pageSize) {
    const { data, error } = await admin
      .from("students")
      .select("id, full_name, guardian_phone, batch_id, roll_no")
      .eq("institute_id", instituteId)
      .is("deleted_at", null)
      .order("id", { ascending: true })
      .range(from, from + pageSize - 1);
    // An empty page ends the walk; an error must abort the import, otherwise
    // every row would look new and the roster would gain duplicates.
    if (error) return { students: [], error };
    if (!data?.length) break;
    all.push(...data);
    if (data.length < pageSize) break;
  }
  return { students: all, error: null };
}

async function runInChunks(items, size, worker) {
  for (let i = 0; i < items.length; i += size) {
    await Promise.all(items.slice(i, i + size).map(worker));
  }
}

function membershipBatchIds(body) {
  const list = Array.isArray(body.batch_ids) ? body.batch_ids : [];
  return [...new Set([...list, body.batch_id].filter(Boolean))];
}

async function handleListStudents(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

  const { searchParams } = new URL(request.url);
  const batchId = searchParams.get("batch_id");
  const includeArchived = searchParams.get("include_archived") === "true";
  const countOnly = searchParams.get("count_only") === "1";
  const unassignedOnly = searchParams.get("unassigned") === "1";
  // Commas and percent signs are PostgREST filter syntax; keep them out of the term.
  const q = (searchParams.get("q") || "").trim().replace(/[%,()]/g, " ").trim();
  const page = Math.max(0, parseInt(searchParams.get("page") || "0", 10) || 0);
  const pageSize = Math.min(100, Math.max(1, parseInt(searchParams.get("page_size") || "25", 10) || 25));
  const sortField = ["full_name", "roll_no", "batch"].includes(searchParams.get("sort"))
    ? searchParams.get("sort")
    : "full_name";
  const ascending = searchParams.get("dir") !== "desc";
  const admin = createAdminClient();

  // A batch roster is every child on that batch, even when Science and Maths
  // share students. The membership embed filters and counts server side, so
  // paging stays correct without shipping id lists.
  const membershipSelect = batchId
    ? "student_batches!inner(batch_id)"
    : "student_batches(batch_id)";

  let assignedIds = null;
  if (auth.isTeacher) {
    const { data: assignments } = await admin
      .from("teacher_batch_assignments")
      .select("batch_id")
      .eq("teacher_id", auth.user.id);
    assignedIds = (assignments || []).map((a) => a.batch_id);

    if (batchId && !assignedIds.includes(batchId)) {
      return Response.json({ error: "Access denied to this batch" }, { status: 403 });
    }
  }

  // count_only must still carry the embed when a batch filter is applied, so
  // the count reflects membership rather than the primary batch pointer.
  const teacherMembershipEmbed =
    auth.isTeacher && !batchId ? "student_batches!inner(batch_id)" : membershipSelect;
  const select = countOnly
    ? batchId || auth.isTeacher
      ? `id, ${teacherMembershipEmbed}`
      : "id"
    : `*, batches(id, name), ${teacherMembershipEmbed}`;

  let query = admin
    .from("students")
    .select(select, { count: "exact", head: countOnly })
    .eq("institute_id", auth.instituteId);

  if (!includeArchived) query = query.is("deleted_at", null).eq("is_active", true);
  if (batchId) query = query.eq("student_batches.batch_id", batchId);
  if (unassignedOnly) query = query.is("batch_id", null);
  if (q) query = query.or(`full_name.ilike.%${q}%,guardian_phone.ilike.%${q}%,roll_no.ilike.%${q}%`);

  if (auth.isTeacher && !batchId) {
    query = query.in(
      "student_batches.batch_id",
      assignedIds.length > 0 ? assignedIds : ["00000000-0000-0000-0000-000000000000"]
    );
  }

  if (!countOnly) {
    if (sortField === "batch") query = query.order("name", { foreignTable: "batches", ascending });
    else query = query.order(sortField, { ascending, nullsFirst: false });
    if (page > 0) query = query.range((page - 1) * pageSize, page * pageSize - 1);
  }

  const { data, error, count } = await query;
  if (error) return Response.json({ error: error.message }, { status: 500 });
  if (countOnly) return Response.json({ count: count || 0 });

  let rows = data || [];
  try {
    rows = await attachBatchMemberships(admin, rows, auth.instituteId);
  } catch (membershipErr) {
    return Response.json({ error: membershipErr.message }, { status: 500 });
  }

  // Teachers never see fee data.
  if (auth.isTeacher) {
    rows = rows.map(({ monthly_fee_paise, fee_package_id, ...safeStudent }) => safeStudent);
  }

  // Flag students whose guardian phone replied STOP on WhatsApp (fail-open).
  if (rows.length > 0) {
    try {
      const { data: optOuts } = await admin
        .from("whatsapp_opt_outs")
        .select("phone_tail")
        .in("scope_key", ["shared", auth.instituteId]);
      const optOutTails = new Set((optOuts || []).map((o) => String(o.phone_tail || "").trim()).filter(Boolean));
      rows = rows.map((row) => {
        const tail = String(row.guardian_phone || "").replace(/\D/g, "").slice(-10);
        return {
          ...row,
          whatsapp_opted_out: Boolean(tail.length >= 7 && optOutTails.has(tail)),
        };
      });
    } catch {
      // Fail open so student list stays available even if opt-out lookup errors.
      rows = rows.map((row) => ({ ...row, whatsapp_opted_out: false }));
    }
  }

  return Response.json({ data: rows, total: count || 0, page: page || 1, page_size: pageSize });
}

async function handleCreateStudents(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

  const forbidden = requireInstituteAdmin(auth, "Teachers cannot enroll students");
  if (forbidden) return forbidden;

  if (!auth.isGlobalAdmin) {
    const block = trialWriteBlock(auth.institute);
    if (block) return trialResponse(block);
  }

  const body = await request.json();
  const admin = createAdminClient();

  // ---------------- Single enrollment ----------------
  if (body.full_name) {
    const phone = normalizePhone(body.guardian_phone || body.phone);
    if (!isIndianMobile(phone)) {
      return Response.json({ error: "Valid 10-digit guardian phone required" }, { status: 400 });
    }

    const requestedBatchIds = membershipBatchIds(body);
    if (requestedBatchIds.length === 0) {
      return Response.json({ error: "Choose at least one batch" }, { status: 400 });
    }
    const validBatchIds = await liveBatchIds(admin, auth.instituteId, requestedBatchIds);
    if (validBatchIds.length !== requestedBatchIds.length) {
      return Response.json({ error: "One of those batches is not available in your institute" }, { status: 400 });
    }
    const primaryBatchId = validBatchIds.includes(body.batch_id) ? body.batch_id : validBatchIds[0];

    const fullName = String(body.full_name).trim();
    const { data: sameGuardian, error: siblingErr } = await admin
      .from("students")
      .select("id, full_name, batch_id, batches(name)")
      .eq("institute_id", auth.instituteId)
      .eq("guardian_phone", phone)
      .is("deleted_at", null);
    if (siblingErr) return Response.json({ error: siblingErr.message }, { status: 500 });

    const duplicate = (sameGuardian || []).find(
      (s) => s.full_name.trim().toLowerCase() === fullName.toLowerCase()
    );
    const siblings = (sameGuardian || [])
      .filter((s) => s.id !== duplicate?.id)
      .map((s) => ({
        id: s.id,
        full_name: s.full_name,
        batch_name: s.batches?.name || null,
      }));

    if (duplicate && body.allow_duplicate !== true) {
      return Response.json(
        {
          success: false,
          code: "DUPLICATE_STUDENT",
          error: `${fullName} is already enrolled with this guardian number in ${
            duplicate.batches?.name || "another batch"
          }. Use "Enroll anyway" if this is a different child (a namesake).`,
          duplicate: {
            id: duplicate.id,
            full_name: duplicate.full_name,
            batch_name: duplicate.batches?.name || null,
          },
          siblings,
        },
        { status: 409 }
      );
    }

    const currentCount = await countActiveStudents(admin, auth.instituteId);
    const capacity = checkStudentCapacity({
      planTier: auth.institute?.plan_tier,
      currentCount,
      adding: 1,
    });
    if (!capacity.allowed) {
      return Response.json(
        { success: false, code: capacity.code, error: capacity.error, plan: capacity },
        { status: 403 }
      );
    }

    const record = {
      institute_id: auth.instituteId,
      batch_id: primaryBatchId,
      full_name: fullName,
      roll_no: body.roll_no?.trim() || null,
      guardian_name: body.guardian_name?.trim() || null,
      guardian_phone: phone,
      student_phone: normalizePhone(body.student_phone) || null,
      enrollment_date: body.enrollment_date || new Date().toISOString().split("T")[0],
      is_active: true,
      deleted_at: null,
    };
    if (body.fee_package_id) record.fee_package_id = body.fee_package_id;
    const feePaise = feePaiseFromBody(body);
    if (feePaise !== null) record.monthly_fee_paise = feePaise;

    const { data, error } = await admin
      .from("students")
      .insert([record])
      .select()
      .single();

    if (error) return Response.json({ error: error.message }, { status: 500 });

    const membershipError = await addStudentToBatches(admin, {
      instituteId: auth.instituteId,
      studentId: data.id,
      batchIds: validBatchIds,
    });
    if (membershipError) {
      await admin.from("students").delete().eq("id", data.id).eq("institute_id", auth.instituteId);
      return Response.json({ error: membershipError.message }, { status: 500 });
    }

    await logAudit({
      institute_id: auth.instituteId,
      actor_id: auth.user.id,
      actor_email: auth.user.email,
      action: "student.created",
      entity_type: "student",
      entity_id: data.id,
      entity_name: data.full_name,
      metadata: {
        roll_no: data.roll_no,
        batch_id: data.batch_id,
        batch_ids: validBatchIds,
        sibling_count: siblings.length,
      },
    });

    return Response.json({ success: true, data, siblings });
  }

  // ---------------- Bulk import / roster save ----------------
  if (Array.isArray(body.students)) {
    if (body.students.length === 0) {
      return Response.json({ error: "No rows to import" }, { status: 400 });
    }
    if (body.students.length > MAX_IMPORT_ROWS) {
      return Response.json(
        { error: `Import up to ${MAX_IMPORT_ROWS} rows per file. Split this roster and try again.` },
        { status: 400 }
      );
    }

    const dryRun = body.dry_run === true;
    const createMissingBatches = body.create_missing_batches !== false;
    const defaultBatchId = body.batch_id || null;

    // Normalise every row again server-side; never trust the browser preview.
    const mapped = body.students.map((row) => {
      const base = mapRosterRow(row, row.rowNum ?? null);
      return {
        ...base,
        batch_name: String(row.batch_name || base.batch_name || "").trim() || null,
        monthly_fee_paise: Number.isInteger(row.monthly_fee_paise)
          ? row.monthly_fee_paise
          : base.monthly_fee_paise,
      };
    });
    const rows = markRosterDuplicates(mapped);

    const { data: batchRows, error: batchErr } = await admin
      .from("batches")
      .select("id, name")
      .eq("institute_id", auth.instituteId)
      .is("deleted_at", null);
    if (batchErr) return Response.json({ error: batchErr.message }, { status: 500 });

    const batchByName = new Map(
      (batchRows || []).map((b) => [b.name.trim().toLowerCase(), b.id])
    );
    const batchIds = new Set((batchRows || []).map((b) => b.id));

    const unknownBatchNames = [];
    for (const row of rows) {
      if (row.is_valid && row.batch_name) {
        const key = row.batch_name.toLowerCase();
        if (!batchByName.has(key) && !unknownBatchNames.some((n) => n.toLowerCase() === key)) {
          unknownBatchNames.push(row.batch_name);
        }
      }
    }

    const batchesToCreate = createMissingBatches ? unknownBatchNames : [];

    // Plan checks: batch seats first, then student seats.
    const currentBatches = await countActiveBatches(admin, auth.instituteId);
    const batchCapacity = checkBatchCapacity({
      planTier: auth.institute?.plan_tier,
      currentCount: currentBatches,
      adding: batchesToCreate.length,
    });

    let resolvedBatchIds = new Map();
    if (!dryRun && batchesToCreate.length > 0) {
      if (!batchCapacity.allowed) {
        return Response.json(
          { success: false, code: batchCapacity.code, error: batchCapacity.error, plan: batchCapacity },
          { status: 403 }
        );
      }
      const year = currentAcademicYear();
      const { data: createdBatches, error: createErr } = await admin
        .from("batches")
        .insert(
          batchesToCreate.map((name) => ({
            institute_id: auth.instituteId,
            name,
            academic_year: year,
            subject_tags: [],
            is_active: true,
            deleted_at: null,
          }))
        )
        .select("id, name");
      if (createErr) return Response.json({ error: createErr.message }, { status: 500 });
      resolvedBatchIds = new Map(
        (createdBatches || []).map((b) => [b.name.trim().toLowerCase(), b.id])
      );
    }

    function resolveBatchId(row) {
      if (row.batch_name) {
        const key = row.batch_name.trim().toLowerCase();
        const known = batchByName.get(key) || resolvedBatchIds.get(key);
        if (known) return known;
        // Preview only: the batch is created on the real run before rows resolve.
        return dryRun && createMissingBatches ? "__pending_batch__" : null;
      }
      return defaultBatchId && batchIds.has(defaultBatchId) ? defaultBatchId : null;
    }

    const existingResult = await listExistingStudents(admin, auth.instituteId);
    if (existingResult.error) {
      return Response.json(
        {
          error: `Could not read the current roster, so nothing was imported: ${existingResult.error.message}`,
        },
        { status: 500 }
      );
    }
    const existingByKey = new Map(
      existingResult.students.map((s) => [rosterRowKey(s), s])
    );

    const actions = rows.map((row) => {
      if (!row.is_valid) {
        return {
          rowNum: row.rowNum,
          action: "invalid",
          reason: row.issues.join("; "),
          full_name: row.full_name,
          guardian_phone: row.guardian_phone,
          batch_name: row.batch_name,
        };
      }
      const batchId = resolveBatchId(row);
      if (!batchId) {
        return {
          rowNum: row.rowNum,
          action: "invalid",
          reason: "Batch not found. Add it in the Batches tab or tick 'Create missing batches'.",
          full_name: row.full_name,
          guardian_phone: row.guardian_phone,
          batch_name: row.batch_name,
        };
      }
      if (row.duplicate_in_file) {
        return {
          rowNum: row.rowNum,
          action: "skip",
          reason: `Repeated row (same name and phone as row ${row.duplicate_of_row})`,
          full_name: row.full_name,
          guardian_phone: row.guardian_phone,
          batch_name: row.batch_name,
        };
      }
      const match = existingByKey.get(rosterRowKey(row));
      return {
        rowNum: row.rowNum,
        action: match ? "update" : "insert",
        reason: match ? "Already enrolled, details will be refreshed" : "",
        full_name: row.full_name,
        guardian_phone: row.guardian_phone,
        batch_name: row.batch_name,
        batch_id: batchId,
        // Only move an existing student when the sheet named a batch.
        move_batch: Boolean(row.batch_name),
        student_id: match?.id || null,
        monthly_fee_paise: row.monthly_fee_paise,
        roll_no: row.roll_no,
        guardian_name: row.guardian_name,
        student_phone: row.student_phone,
        email: row.email,
        enrollment_date: row.enrollment_date,
      };
    });

    const insertRows = actions.filter((a) => a.action === "insert");
    const updateRows = actions.filter((a) => a.action === "update");
    const skipped = actions.filter((a) => a.action === "skip" || a.action === "invalid");

    const currentStudents = await countActiveStudents(admin, auth.instituteId);
    const studentCapacity = checkStudentCapacity({
      planTier: auth.institute?.plan_tier,
      currentCount: currentStudents,
      adding: insertRows.length,
    });

    const summary = {
      insert: insertRows.length,
      update: updateRows.length,
      skip: skipped.length,
      batches_to_create: batchesToCreate.length,
    };

    if (dryRun) {
      return Response.json({
        success: true,
        dry_run: true,
        summary,
        rows: actions,
        plan: {
          students: studentCapacity,
          batches: batchCapacity,
        },
        can_import: studentCapacity.allowed && batchCapacity.allowed,
      });
    }

    if (!studentCapacity.allowed) {
      return Response.json(
        {
          success: false,
          code: studentCapacity.code,
          error: studentCapacity.error,
          plan: studentCapacity,
          summary,
        },
        { status: 403 }
      );
    }

    let failedUpdates = 0;
    await runInChunks(updateRows, UPDATE_CONCURRENCY, async (row) => {
      const updates = { is_active: true, deleted_at: null };
      if (row.move_batch) updates.batch_id = row.batch_id;
      if (row.roll_no) updates.roll_no = row.roll_no;
      if (row.guardian_name) updates.guardian_name = row.guardian_name;
      if (row.student_phone) updates.student_phone = row.student_phone;
      if (row.email) updates.email = row.email;
      if (row.enrollment_date) updates.enrollment_date = row.enrollment_date;
      if (row.monthly_fee_paise !== null && row.monthly_fee_paise !== undefined) {
        updates.monthly_fee_paise = row.monthly_fee_paise;
      }
      const { error } = await admin
        .from("students")
        .update(updates)
        .eq("id", row.student_id)
        .eq("institute_id", auth.instituteId);
      if (error) failedUpdates += 1;
      else if (row.move_batch && row.batch_id) {
        await addStudentToBatches(admin, {
          instituteId: auth.instituteId,
          studentId: row.student_id,
          batchIds: [row.batch_id],
        });
      }
    });

    const insertedIds = [];
    for (let i = 0; i < insertRows.length; i += INSERT_CHUNK) {
      const chunk = insertRows.slice(i, i + INSERT_CHUNK).map((row) => {
        const record = {
          institute_id: auth.instituteId,
          batch_id: row.batch_id,
          full_name: row.full_name,
          guardian_phone: row.guardian_phone,
          student_phone: row.student_phone || null,
          roll_no: row.roll_no || null,
          guardian_name: row.guardian_name || null,
          email: row.email || null,
          enrollment_date:
            row.enrollment_date || new Date().toISOString().split("T")[0],
          is_active: true,
          deleted_at: null,
        };
        if (row.monthly_fee_paise !== null && row.monthly_fee_paise !== undefined) {
          record.monthly_fee_paise = row.monthly_fee_paise;
        }
        return record;
      });
      const { data: insertedRows, error } = await admin
        .from("students")
        .insert(chunk)
        .select("id, batch_id");
      if (error) return Response.json({ error: error.message, summary }, { status: 500 });
      insertedIds.push(...(insertedRows || []).map((row) => row.id));
      const memberships = (insertedRows || []).map((row) => ({
        institute_id: auth.instituteId,
        student_id: row.id,
        batch_id: row.batch_id,
      }));
      if (memberships.length > 0) {
        await admin
          .from("student_batches")
          .upsert(memberships, { onConflict: "student_id,batch_id", ignoreDuplicates: true });
      }
    }

    await logAudit({
      institute_id: auth.instituteId,
      actor_id: auth.user.id,
      actor_email: auth.user.email,
      action: "student.bulk_imported",
      entity_type: "student_bulk",
      entity_id: null,
      entity_name: `${summary.insert} new, ${summary.update} updated`,
      metadata: {
        ...summary,
        // Kept so a mistaken import can be reverted for the rows it inserted.
        inserted_ids: insertedIds,
        created_batches: batchesToCreate,
        skipped: skipped.map((s) => ({ row: s.rowNum, reason: s.reason })),
      },
    });

    return Response.json({
      success: true,
      summary,
      update_failed: failedUpdates,
      created_batches: batchesToCreate,
      skipped: skipped.map((s) => ({ rowNum: s.rowNum, reason: s.reason })),
    });
  }

  return Response.json({ error: "Invalid payload" }, { status: 400 });
}

async function handleUpdateStudent(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });
  const forbidden = requireInstituteAdmin(auth, "Only institute admins can update student records");
  if (forbidden) return forbidden;

  if (!auth.isGlobalAdmin) {
    const block = trialWriteBlock(auth.institute);
    if (block) return trialResponse(block);
  }

  const body = await request.json();
  const { id, full_name, roll_no, guardian_name, guardian_phone, student_phone, is_active, restore } = body;
  if (!id) return Response.json({ error: "Student ID required" }, { status: 400 });

  const admin = createAdminClient();
  const updates = {};
  if (full_name !== undefined) updates.full_name = full_name.trim();
  if (roll_no !== undefined) updates.roll_no = roll_no?.trim() || null;
  if (guardian_name !== undefined) updates.guardian_name = guardian_name?.trim() || null;
  if (guardian_phone !== undefined) updates.guardian_phone = normalizePhone(guardian_phone);
  if (student_phone !== undefined) updates.student_phone = normalizePhone(student_phone);
  if (body.monthly_fee_paise !== undefined) {
    updates.monthly_fee_paise = Number.isInteger(body.monthly_fee_paise)
      ? body.monthly_fee_paise
      : null;
  }
  if (body.fee_package_id !== undefined) {
    updates.fee_package_id = body.fee_package_id || null;
  }
  if (is_active !== undefined) updates.is_active = is_active;
  if (restore === true) {
    updates.deleted_at = null;
    updates.is_active = true;
  }

  // An explicit batch_ids array replaces the roster, so an empty array means
  // "no batches right now" rather than "leave the roster alone". That is what
  // the student batch editor sends when every box is unticked.
  const wantsBatches = Array.isArray(body.batch_ids);
  if (wantsBatches) {
    const validBatchIds = await liveBatchIds(admin, auth.instituteId, body.batch_ids);
    const requested = [...new Set(body.batch_ids.filter(Boolean).map(String))];
    if (validBatchIds.length !== requested.length) {
      return Response.json(
        { error: "One of those batches is not available in your institute" },
        { status: 400 }
      );
    }
    updates.batch_id =
      body.batch_id && validBatchIds.includes(body.batch_id)
        ? body.batch_id
        : validBatchIds[0] || null;
  }

  const { data, error } = await admin
    .from("students")
    .update(updates)
    .eq("id", id)
    .eq("institute_id", auth.instituteId)
    .select()
    .single();

  if (error) return Response.json({ error: error.message }, { status: 500 });

  if (wantsBatches) {
    const membershipError = await setStudentBatches(admin, {
      instituteId: auth.instituteId,
      studentId: data.id,
      batchIds: body.batch_ids,
    });
    if (membershipError) {
      return Response.json({ error: membershipError.message }, { status: 500 });
    }
  }

  await logAudit({
    institute_id: auth.instituteId,
    actor_id: auth.user.id,
    actor_email: auth.user.email,
    action: restore ? "student.restored" : "student.updated",
    entity_type: "student",
    entity_id: data.id,
    entity_name: data.full_name,
    metadata: updates,
  });

  return Response.json({ success: true, data });
}

async function handleDeleteStudent(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

  const forbidden = requireInstituteAdmin(auth, "Teachers cannot delete or archive students");
  if (forbidden) return forbidden;

  if (!auth.isGlobalAdmin) {
    const block = trialWriteBlock(auth.institute);
    if (block) return trialResponse(block);
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return Response.json({ error: "Student ID is required" }, { status: 400 });

  const admin = createAdminClient();

  // Perform soft delete: preserve all past attendance, marks, and fee payment audits
  const { data, error } = await admin
    .from("students")
    .update({
      deleted_at: new Date().toISOString(),
      is_active: false,
    })
    .eq("id", id)
    .eq("institute_id", auth.instituteId)
    .select()
    .single();

  if (error) return Response.json({ error: error.message }, { status: 500 });

  // A roster entry is a membership, not history. An archived student must not
  // keep a seat in a batch count. Attendance, marks and invoices keep their
  // batch ids, so nothing is lost from the record.
  await admin
    .from("student_batches")
    .delete()
    .eq("institute_id", auth.instituteId)
    .eq("student_id", data.id);

  await logAudit({
    institute_id: auth.instituteId,
    actor_id: auth.user.id,
    actor_email: auth.user.email,
    action: "student.archived",
    entity_type: "student",
    entity_id: data.id,
    entity_name: data.full_name,
    metadata: { reason: "admin soft-delete" },
  });

  return Response.json({
    success: true,
    data,
    message: `${data.full_name} has been archived. All academic and fee records are preserved.`,
  });
}

export const GET = guardRoute("Student list failed", handleListStudents);
export const POST = guardRoute("Student save failed", handleCreateStudents);
export const PATCH = guardRoute("Student update failed", handleUpdateStudent);
export const DELETE = guardRoute("Student archive failed", handleDeleteStudent);
