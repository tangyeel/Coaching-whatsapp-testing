import { createServerSupabase } from "@/lib/supabase/server";
import { getAuthContext, requireInstituteAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAudit } from "@/lib/audit";
import { dispatchFeeNotice } from "@/lib/whatsappSend";
import { trialWriteBlock, trialBlockResponse as trialResponse } from "@/lib/trial.mjs";
import { guardRoute } from "@/lib/monitor.mjs";
import {
  computeInvoiceTotals,
  gstDetailsFor,
  splitTotalWithGst,
} from "@/lib/feePackages.mjs";
import { nextDocumentNumbers } from "@/lib/documentNumbers.mjs";

const ID_CHUNK = 100;

async function fetchStudentsByIds(admin, instituteId, ids) {
  const rows = [];
  for (let i = 0; i < ids.length; i += ID_CHUNK) {
    const { data, error } = await admin
      .from("students")
      .select("id, full_name, roll_no, monthly_fee_paise, fee_package_id")
      .eq("institute_id", instituteId)
      .in("id", ids.slice(i, i + ID_CHUNK))
      .is("deleted_at", null)
      .eq("is_active", true);
    if (error) throw error;
    rows.push(...(data || []));
  }
  return rows;
}

async function fetchPackageMap(admin, instituteId) {
  const { data, error } = await admin
    .from("fee_packages")
    .select("id, name, amount_paise, period, is_active")
    .eq("institute_id", instituteId);
  if (error) throw error;
  return new Map((data || []).map((pkg) => [pkg.id, pkg]));
}

/**
 * A student pays from the package the director picked for this invoice, else
 * their own saved package, else the one-off amount typed in, else their saved
 * monthly fee. Nothing is invented: a student with no fee is reported instead.
 */
function resolveBasePaise(student, { packageId, packageMap, amountPaise }) {
  if (packageId) {
    const chosen = packageMap.get(packageId);
    if (!chosen) return null;
    return { paise: Number(chosen.amount_paise), packageId: chosen.id, packageName: chosen.name };
  }
  if (amountPaise) return { paise: amountPaise, packageId: null, packageName: null };
  const own = student.fee_package_id ? packageMap.get(student.fee_package_id) : null;
  if (own && own.is_active !== false) {
    return { paise: Number(own.amount_paise), packageId: own.id, packageName: own.name };
  }
  if (Number(student.monthly_fee_paise) > 0) {
    return { paise: Number(student.monthly_fee_paise), packageId: null, packageName: null };
  }
  return null;
}

async function instituteGstConfig(admin, instituteId) {
  const { data } = await admin
    .from("institutes")
    .select("gstin, gst_rate_percent")
    .eq("id", instituteId)
    .single();
  return gstDetailsFor(data);
}

async function handleGET(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });
  const forbidden = requireInstituteAdmin(auth, "Teachers cannot access fee records");
  if (forbidden) return forbidden;

  const { searchParams } = new URL(request.url);
  const studentId = searchParams.get("student_id");
  const status = searchParams.get("status");
  // Paging is opt-in. Without a page the ledger still loads in one response,
  // which the Overview tab needs for its due and overdue totals.
  const page = Math.max(0, parseInt(searchParams.get("page") || "0", 10) || 0);
  const pageSize = Math.min(100, Math.max(1, parseInt(searchParams.get("page_size") || "25", 10) || 25));

  const admin = createServerSupabase(request);
  let query = admin
    .from("fee_invoices")
    .select(
      `
      *,
      student:students(id, full_name, roll_no, guardian_name, guardian_phone, batches(name)),
      payments:fee_payments(id, receipt_no, amount, payment_mode, payment_date, reference_no)
    `,
      page > 0 ? { count: "exact" } : undefined
    )
    .eq("institute_id", auth.instituteId)
    .order("created_at", { ascending: false });

  if (studentId) query = query.eq("student_id", studentId);
  if (status) query = query.eq("status", status);
  if (page > 0) query = query.range((page - 1) * pageSize, page * pageSize - 1);

  const { data, error, count } = await query;
  if (error) return Response.json({ error: error.message }, { status: 500 });

  if (page > 0) {
    return Response.json({ data: data || [], total: count || 0, page, page_size: pageSize });
  }
  return Response.json({ data });
}

// Cancel an invoice that was raised by mistake. Invoices that already carry a
// payment cannot be cancelled: reverse the receipts first so the ledger stays
// arithmetically true.
async function handleCancelInvoice(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });
  const forbidden = requireInstituteAdmin(auth, "Only institute admins can cancel invoices");
  if (forbidden) return forbidden;

  const { searchParams } = new URL(request.url);
  let invoiceId = searchParams.get("id");
  if (!invoiceId) {
    const body = await request.json().catch(() => ({}));
    invoiceId = body.id;
  }
  if (!invoiceId) return Response.json({ error: "Invoice id is required" }, { status: 400 });

  const admin = createAdminClient();
  const { data: invoice, error: fetchErr } = await admin
    .from("fee_invoices")
    .select("id, invoice_no, title, status, amount_due, amount_paid, student_id")
    .eq("id", invoiceId)
    .eq("institute_id", auth.instituteId)
    .single();

  if (fetchErr || !invoice) return Response.json({ error: "Invoice not found in your institute" }, { status: 404 });
  if (invoice.status === "cancelled") return Response.json({ error: "Invoice is already cancelled" }, { status: 400 });

  const { count: paymentCount } = await admin
    .from("fee_payments")
    .select("id", { count: "exact", head: true })
    .eq("invoice_id", invoice.id);

  if ((paymentCount || 0) > 0 || Number(invoice.amount_paid) > 0) {
    return Response.json(
      { error: "Reverse the recorded payments on this invoice before cancelling it." },
      { status: 409 }
    );
  }

  const { data, error } = await admin
    .from("fee_invoices")
    .update({ status: "cancelled" })
    .eq("amount_paid", 0)
    .neq("status", "cancelled")
    .eq("id", invoice.id)
    .eq("institute_id", auth.instituteId)
    .select()
    .single();

  if (error?.code==="PGRST116") return Response.json({error:"Invoice changed. Refresh before retrying."},{status:409});
  if (error) return Response.json({ error: error.message }, { status: 500 });

  await logAudit({
    institute_id: auth.instituteId,
    actor_id: auth.user.id,
    actor_email: auth.user.email,
    action: "invoice.cancelled",
    entity_type: "invoice",
    entity_id: invoice.id,
    entity_name: invoice.invoice_no,
    metadata: { amount_due: invoice.amount_due, student_id: invoice.student_id, title: invoice.title },
  });

  return Response.json({ success: true, data, message: `Invoice ${invoice.invoice_no} cancelled` });
}

async function handleCreateInvoice(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });
  const forbidden = requireInstituteAdmin(auth, "Only institute admins can create invoices");
  if (forbidden) return forbidden;

  if (!auth.isGlobalAdmin) {
    const block = trialWriteBlock(auth.institute);
    if (block) return trialResponse(block);
  }

  const body = await request.json();
  const {
    student_id,
    bulk_batch_id,
    bulk_all_batches,
    preview = false,
    title,
    amount_due,
    due_date,
    package_id,
  } = body;

  if (!title?.trim() || !due_date) {
    return Response.json({ error: "Title and due_date are required" }, { status: 400 });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(due_date))) {
    return Response.json({ error: "Due date must be YYYY-MM-DD" }, { status: 400 });
  }

  const typedPaise = amount_due === "" || amount_due === null || amount_due === undefined
    ? 0
    : Math.round(Number(amount_due) * 100);
  if (typedPaise < 0 || Number.isNaN(typedPaise)) {
    return Response.json({ error: "Invalid amount" }, { status: 400 });
  }

  const admin = createAdminClient();
  const gst = await instituteGstConfig(admin, auth.instituteId);
  const prefix = auth.institute?.invoice_prefix || "INV";
  const year = new Date().getFullYear();
  const cleanTitle = title.trim();

  // --- BRANCH 1: BULK INVOICE FOR A BATCH OR ENTIRE INSTITUTE ---
  if (bulk_batch_id || bulk_all_batches) {
    let rosterIds = [];
    if (bulk_all_batches) {
      const { data: allActive, error: allErr } = await admin
        .from("students")
        .select("id")
        .eq("institute_id", auth.instituteId)
        .is("deleted_at", null)
        .eq("is_active", true);
      if (allErr) return Response.json({ error: allErr.message }, { status: 500 });
      rosterIds = (allActive || []).map((row) => row.id);
      if (rosterIds.length === 0) {
        return Response.json({ error: "No active students found in this institute" }, { status: 400 });
      }
    } else {
      const { data: memberships, error: memberErr } = await admin
        .from("student_batches")
        .select("student_id")
        .eq("institute_id", auth.instituteId)
        .eq("batch_id", bulk_batch_id);
      if (memberErr) return Response.json({ error: memberErr.message }, { status: 500 });

      rosterIds = (memberships || []).map((row) => row.student_id);
      if (rosterIds.length === 0) {
        // Batches created before memberships existed still bill their primary roster.
        const { data: primaryRows } = await admin
          .from("students")
          .select("id")
          .eq("institute_id", auth.instituteId)
          .eq("batch_id", bulk_batch_id)
          .is("deleted_at", null)
          .eq("is_active", true);
        rosterIds = (primaryRows || []).map((row) => row.id);
      }

      if (rosterIds.length === 0) {
        return Response.json({ error: "No active students found in the selected batch" }, { status: 400 });
      }
    }

    const batchStudents = await fetchStudentsByIds(admin, auth.instituteId, rosterIds);
    if (batchStudents.length === 0) {
      return Response.json(
        { error: bulk_all_batches ? "No active students found in this institute" : "No active students found in the selected batch" },
        { status: 400 }
      );
    }

    const packageMap = await fetchPackageMap(admin, auth.instituteId);
    if (package_id && !packageMap.has(package_id)) {
      return Response.json({ error: "That fee package no longer exists" }, { status: 400 });
    }

    // Duplicate-invoice guard: skip students who already have a non-cancelled
    // invoice with the same title and due date.
    const studentIds = batchStudents.map((s) => s.id);
    const existingDupIds = new Set();
    const { data: existingInvs, error: dupErr } = await admin
      .from("fee_invoices")
      .select("student_id, title")
      .eq("institute_id", auth.instituteId)
      .eq("due_date", due_date)
      .neq("status", "cancelled")
      .in("student_id", studentIds);
    if (dupErr) return Response.json({ error: dupErr.message }, { status: 500 });
    const normalizedTitle = cleanTitle.toLowerCase();
    for (const inv of existingInvs || []) {
      if (String(inv.title || "").trim().toLowerCase() === normalizedTitle) {
        existingDupIds.add(inv.student_id);
      }
    }

    const rows = [];
    const missing = [];
    const skippedDuplicates = [];
    batchStudents.forEach((student) => {
      if (existingDupIds.has(student.id)) {
        skippedDuplicates.push(student.full_name);
        return;
      }
      const base = resolveBasePaise(student, {
        packageId: package_id || null,
        packageMap,
        amountPaise: typedPaise || 0,
      });
      if (!base) {
        missing.push(student.full_name);
        return;
      }
      const totals = computeInvoiceTotals(base.paise, { gstin: gst.gstin, gst_rate_percent: gst.rate });
      rows.push({
        institute_id: auth.instituteId,
        student_id: student.id,
        invoice_no: "",
        title: cleanTitle,
        amount_due: totals.total,
        amount_paid: 0,
        due_date,
        status: "unpaid",
        created_by: auth.user.id,
        fee_package_id: base.packageId,
        subtotal_paise: totals.subtotal,
        gst_rate_percent: totals.rate || null,
        gst_paise: totals.gst,
        gstin: totals.gstin,
      });
    });

    if (preview === true) {
      return Response.json({
        success: true,
        preview: true,
        totalStudents: batchStudents.length,
        eligibleCount: rows.length,
        skippedDuplicateCount: skippedDuplicates.length,
        skippedDuplicateNames: skippedDuplicates.slice(0, 10),
        missingCount: missing.length,
        missingNames: missing.slice(0, 10),
        totalAmountPaise: rows.reduce((sum, r) => sum + (Number(r.amount_due) || 0), 0),
      });
    }

    if (missing.length > 0) {
      return Response.json(
        {
          error: `Set a fee package, a saved monthly fee, or an amount for: ${missing
            .slice(0, 5)
            .join(", ")}${missing.length > 5 ? ` and ${missing.length - 5} more` : ""}.`,
        },
        { status: 400 }
      );
    }

    if (rows.length === 0) {
      return Response.json({
        success: true,
        bulk: true,
        createdCount: 0,
        skippedDuplicateCount: skippedDuplicates.length,
        data: [],
        alerts: { queued: 0 },
      });
    }

    // Reserve counter numbers only AFTER all students are validated so errors
    // never burn invoice numbers.
    const invoiceNumbers = await nextDocumentNumbers(admin, {
      instituteId: auth.instituteId,
      kind: "invoice",
      prefix,
      year,
      count: rows.length,
    });
    rows.forEach((row, i) => {
      row.invoice_no = invoiceNumbers[i];
    });

    const { data: createdInvoices, error: insertErr } = await admin
      .from("fee_invoices")
      .insert(rows)
      .select(`
        *,
        student:students(full_name, roll_no, guardian_name, guardian_phone, batches(name))
      `);

    if (insertErr) return Response.json({ error: insertErr.message }, { status: 500 });

    await logAudit({
      institute_id: auth.instituteId,
      actor_id: auth.user.id,
      actor_email: auth.user.email,
      action: "invoice.bulk_created",
      entity_type: bulk_all_batches ? "institute" : "batch",
      entity_id: bulk_all_batches ? auth.instituteId : bulk_batch_id,
      entity_name: cleanTitle,
      metadata: {
        count: createdInvoices.length,
        skipped_duplicates: skippedDuplicates.length,
        all_batches: Boolean(bulk_all_batches),
        package_id: package_id || null,
        gst_applied: gst.rate > 0,
      },
    });

    // The daily cron sends the single due notice for each of these. Sending
    // hundreds inside this request would outlive the function.
    return Response.json({
      success: true,
      bulk: true,
      createdCount: createdInvoices.length,
      skippedDuplicateCount: skippedDuplicates.length,
      data: createdInvoices,
      alerts: { queued: createdInvoices.length },
    });
  }

  // --- BRANCH 2: INDIVIDUAL STUDENT INVOICE ---
  if (!student_id) {
    return Response.json({ error: "Student ID or Batch ID is required" }, { status: 400 });
  }

  const { data: student, error: studentErr } = await admin
    .from("students")
    .select("id, full_name, monthly_fee_paise, fee_package_id")
    .eq("id", student_id)
    .eq("institute_id", auth.instituteId)
    .maybeSingle();
  if (studentErr) return Response.json({ error: studentErr.message }, { status: 500 });
  if (!student) return Response.json({ error: "Student not found in your institute" }, { status: 404 });

  const packageMap = await fetchPackageMap(admin, auth.instituteId);
  const base = resolveBasePaise(student, {
    packageId: package_id || null,
    packageMap,
    amountPaise: typedPaise || 0,
  });
  if (!base) {
    return Response.json(
      { error: "Choose a fee package or enter an amount for this student." },
      { status: 400 }
    );
  }

  const totals = computeInvoiceTotals(base.paise, { gstin: gst.gstin, gst_rate_percent: gst.rate });
  const [invoiceNo] = await nextDocumentNumbers(admin, {
    instituteId: auth.instituteId,
    kind: "invoice",
    prefix,
    year,
    count: 1,
  });

  const { data, error } = await admin
    .from("fee_invoices")
    .insert([
      {
        institute_id: auth.instituteId,
        student_id,
        invoice_no: invoiceNo,
        title: cleanTitle,
        amount_due: totals.total,
        amount_paid: 0,
        due_date,
        status: "unpaid",
        created_by: auth.user.id,
        fee_package_id: base.packageId,
        subtotal_paise: totals.subtotal,
        gst_rate_percent: totals.rate || null,
        gst_paise: totals.gst,
        gstin: totals.gstin,
      },
    ])
    .select(`
      *,
      student:students(full_name, roll_no, guardian_name, guardian_phone, batches(name))
    `)
    .single();

  if (error) return Response.json({ error: error.message }, { status: 500 });

  await logAudit({
    institute_id: auth.instituteId,
    actor_id: auth.user.id,
    actor_email: auth.user.email,
    action: "invoice.created",
    entity_type: "invoice",
    entity_id: data.id,
    entity_name: data.invoice_no,
    metadata: {
      student_id,
      subtotal_paise: totals.subtotal,
      gst_paise: totals.gst,
      amount_due: totals.total,
      package_id: base.packageId,
      title: cleanTitle,
    },
  });

  // One due notice, sent now when the institute runs the fee autopilot.
  let alerts = null;
  if (auth.institute?.fee_reminder_autopilot) {
    const institute =
      auth.institute ||
      (await admin.from("institutes").select("*").eq("id", auth.instituteId).single()).data;

    if (institute) {
      alerts = await dispatchFeeNotice({ admin, institute, invoice: data, createdBy: auth.user.id });
    }
  }

  return Response.json({ success: true, data, alerts });
}

export const POST = guardRoute("Invoice creation failed", handleCreateInvoice);

// Correct a wrongly raised invoice while no money has been collected against
// it. Once a receipt exists, the ledger must be corrected by reversing the
// receipt instead of rewriting history.
async function handleUpdateInvoice(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });
  const forbidden = requireInstituteAdmin(auth, "Only institute admins can edit invoices");
  if (forbidden) return forbidden;

  const body = await request.json().catch(() => ({}));
  const { id, title, amount_due, due_date } = body;
  if (!id) return Response.json({ error: "Invoice id is required" }, { status: 400 });

  const admin = createAdminClient();
  const { data: invoice, error: fetchErr } = await admin
    .from("fee_invoices")
    .select(
      "id, invoice_no, title, amount_due, amount_paid, due_date, status, subtotal_paise, gst_rate_percent, gst_paise, gstin"
    )
    .eq("id", id)
    .eq("institute_id", auth.instituteId)
    .single();

  if (fetchErr || !invoice) return Response.json({ error: "Invoice not found in your institute" }, { status: 404 });
  if (invoice.status === "cancelled") return Response.json({ error: "A cancelled invoice cannot be edited" }, { status: 400 });
  if (invoice.status === "paid" || Number(invoice.amount_paid) > 0) {
    return Response.json(
      { error: "Reverse the recorded payments before editing this invoice." },
      { status: 409 }
    );
  }

  const updates = {};
  if (title !== undefined) {
    if (!String(title).trim()) return Response.json({ error: "Title cannot be empty" }, { status: 400 });
    updates.title = String(title).trim();
  }
  if (due_date !== undefined) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(due_date))) {
      return Response.json({ error: "Due date must be YYYY-MM-DD" }, { status: 400 });
    }
    updates.due_date = String(due_date);
  }
  if (amount_due !== undefined) {
    const paise = Math.round(Number(amount_due) * 100);
    if (!Number.isFinite(paise) || paise <= 0) {
      return Response.json({ error: "Amount must be a positive number" }, { status: 400 });
    }
    updates.amount_due = paise;
    // The typed figure is the invoice total. On a GST invoice the tax is split
    // back out so the printed lines still add up exactly.
    if (Number(invoice.gst_paise) > 0 && Number(invoice.gst_rate_percent) > 0) {
      const split = splitTotalWithGst(paise, Number(invoice.gst_rate_percent));
      updates.subtotal_paise = split.subtotal;
      updates.gst_paise = split.gst;
    } else {
      updates.subtotal_paise = paise;
      updates.gst_paise = 0;
    }
  }

  if (Object.keys(updates).length === 0) {
    return Response.json({ error: "Nothing to update" }, { status: 400 });
  }

  const { data, error } = await admin
    .from("fee_invoices")
    .update(updates)
    .eq("amount_paid", invoice.amount_paid)
    .eq("status",invoice.status)
    .eq("amount_due",invoice.amount_due)
    .eq("id", invoice.id)
    .eq("institute_id", auth.instituteId)
    .select(`
      *,
      student:students(full_name, roll_no, guardian_name, guardian_phone, batches(name))
    `)
    .single();

  if (error?.code==="PGRST116") return Response.json({error:"Invoice changed. Refresh before retrying."},{status:409});
  if (error) return Response.json({ error: error.message }, { status: 500 });

  await logAudit({
    institute_id: auth.instituteId,
    actor_id: auth.user.id,
    actor_email: auth.user.email,
    action: "invoice.updated",
    entity_type: "invoice",
    entity_id: invoice.id,
    entity_name: invoice.invoice_no,
    metadata: {
      before: {
        title: invoice.title,
        amount_due: invoice.amount_due,
        due_date: invoice.due_date,
        gst_paise: invoice.gst_paise,
      },
      after: updates,
    },
  });

  return Response.json({ success: true, data, message: `Invoice ${invoice.invoice_no} updated` });
}

export const GET = guardRoute("Fees invoices (GET) failed", handleGET);

export const PATCH = guardRoute("Invoice update failed", handleUpdateInvoice);

export const DELETE = guardRoute("Invoice cancellation failed", handleCancelInvoice);
