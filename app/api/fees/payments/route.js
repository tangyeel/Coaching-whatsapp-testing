import { getAuthContext, requireInstituteAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAudit } from "@/lib/audit";
import { trialWriteBlock, trialBlockResponse } from "@/lib/trial.mjs";
import { guardRoute } from "@/lib/monitor.mjs";
import { nextDocumentNumbers } from "@/lib/documentNumbers.mjs";
import { dispatchTemplateBatch } from "@/lib/whatsappDispatch";
import { formatPaymentModeLabel } from "@/lib/feeReceipt.mjs";
import { formatCurrency, formatDate } from "@/lib/utils";

async function handleGET(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });
  const forbidden = requireInstituteAdmin(auth, "Teachers cannot access fee payments");
  if (forbidden) return forbidden;

  const { searchParams } = new URL(request.url);
  const receiptNo = searchParams.get("receipt_no");
  const invoiceId = searchParams.get("invoice_id");
  const page = Math.max(0, parseInt(searchParams.get("page") || "0", 10) || 0);
  const pageSize = Math.min(100, Math.max(1, parseInt(searchParams.get("page_size") || "25", 10) || 25));

  const admin = createAdminClient();
  let query = admin
    .from("fee_payments")
    .select(
      `
      *,
      student:students(full_name, roll_no, guardian_name, guardian_phone, batches(name)),
      invoice:fee_invoices(invoice_no, title, amount_due, amount_paid, status, subtotal_paise, gst_rate_percent, gst_paise, gstin),
      collector:profiles(full_name)
    `,
      page > 0 && !receiptNo ? { count: "exact" } : undefined
    )
    .eq("institute_id", auth.instituteId)
    .order("created_at", { ascending: false });

  if (receiptNo) query = query.eq("receipt_no", receiptNo);
  if (invoiceId) query = query.eq("invoice_id", invoiceId);
  if (page > 0 && !receiptNo) query = query.range((page - 1) * pageSize, page * pageSize - 1);

  const { data, error, count } = await query;
  if (error) return Response.json({ error: error.message }, { status: 500 });
  if (receiptNo) return Response.json({ data: data?.[0] || null });
  if (page > 0) {
    return Response.json({ data: data || [], total: count || 0, page, page_size: pageSize });
  }
  return Response.json({ data });
}

// Reverse a receipt recorded against the wrong amount or the wrong student.
// The database trigger recomputes the invoice balance, so the ledger corrects
// itself as soon as the row is gone.
async function handleReversePayment(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });
  const forbidden = requireInstituteAdmin(auth, "Only institute admins can reverse payments");
  if (forbidden) return forbidden;
  if (!auth.isGlobalAdmin) {
    const block = trialWriteBlock(auth.institute);
    if (block) return trialBlockResponse(block);
  }

  const { searchParams } = new URL(request.url);
  let paymentId = searchParams.get("id");
  let reason = searchParams.get("reason") || "";
  if (!paymentId) {
    const body = await request.json().catch(() => ({}));
    paymentId = body.id;
    reason = body.reason || reason;
  }
  if (!paymentId) return Response.json({ error: "Payment id is required" }, { status: 400 });

  const admin = createAdminClient();
  const { data: payment, error: fetchErr } = await admin
    .from("fee_payments")
    .select("id, receipt_no, invoice_id, student_id, amount, payment_mode")
    .eq("id", paymentId)
    .eq("institute_id", auth.instituteId)
    .single();

  if (fetchErr || !payment) return Response.json({ error: "Payment not found in your institute" }, { status: 404 });

  const { error } = await admin
    .from("fee_payments")
    .delete()
    .eq("id", payment.id)
    .eq("institute_id", auth.instituteId);

  if (error) return Response.json({ error: error.message }, { status: 500 });

  const { data: invoice } = await admin
    .from("fee_invoices")
    .select("id, invoice_no, amount_due, amount_paid, status, subtotal_paise, gst_rate_percent, gst_paise, gstin")
    .eq("id", payment.invoice_id)
    .single();

  await logAudit({
    institute_id: auth.instituteId,
    actor_id: auth.user.id,
    actor_email: auth.user.email,
    action: "payment.reversed",
    entity_type: "payment",
    entity_id: payment.id,
    entity_name: payment.receipt_no,
    metadata: {
      amount: payment.amount,
      payment_mode: payment.payment_mode,
      invoice_id: payment.invoice_id,
      student_id: payment.student_id,
      reason: reason?.trim() || null,
    },
  });

  return Response.json({
    success: true,
    invoice,
    message: `Receipt ${payment.receipt_no} reversed`,
  });
}

async function handlePOST(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });
  const forbidden = requireInstituteAdmin(auth, "Only institute admins can record payments");
  if (forbidden) return forbidden;
  if (!auth.isGlobalAdmin) {
    const block = trialWriteBlock(auth.institute);
    if (block) return trialBlockResponse(block);
  }

  const body = await request.json();
  const {
    invoice_id,
    amount,
    payment_mode,
    reference_no,
    payment_date,
    notes,
    send_whatsapp = false,
    idempotency_key,
  } = body;

  if (!invoice_id || !amount || !payment_mode) {
    return Response.json({ error: "Invoice ID, amount, and payment mode are required" }, { status: 400 });
  }

  const validModes = ["cash", "upi", "bank_transfer", "cheque", "online"];
  if (!validModes.includes(payment_mode.toLowerCase())) {
    return Response.json({ error: `Invalid payment mode. Must be one of: ${validModes.join(", ")}` }, { status: 400 });
  }

  const amountInPaise = Math.round(Number(amount) * 100);
  if (isNaN(amountInPaise) || amountInPaise <= 0) {
    return Response.json({ error: "Amount must be a positive number" }, { status: 400 });
  }

  const admin = createAdminClient();
  const prefix = auth.institute?.receipt_prefix || "REC";
  const paymentDateVal = payment_date || new Date().toISOString().split("T")[0];
  let paymentId = null;
  let receiptNo = null;
  let isDuplicate = false;

  // Atomic RPC locks the invoice FOR UPDATE, blocks overpayment/cancelled invoices,
  // enforces idempotency_key, allocates the receipt number, and inserts the row.
  const { data: rpcRows, error: rpcErr } = await admin.rpc("record_fee_payment", {
    p_institute_id: auth.instituteId,
    p_invoice_id: invoice_id,
    p_amount: amountInPaise,
    p_payment_mode: payment_mode.toLowerCase(),
    p_reference_no: reference_no?.trim() || null,
    p_payment_date: paymentDateVal,
    p_collected_by: auth.user.id,
    p_notes: notes?.trim() || null,
    p_receipt_prefix: prefix,
    p_idempotency_key: idempotency_key ? String(idempotency_key).trim().slice(0, 120) : null,
  });

  if (!rpcErr && Array.isArray(rpcRows) && rpcRows[0]) {
    const res = rpcRows[0];
    if (!res.ok) {
      const status = res.code === "NOT_FOUND" ? 404 : 400;
      return Response.json({ error: res.error || "Could not record payment", code: res.code }, { status });
    }
    paymentId = res.payment_id;
    receiptNo = res.receipt_no;
    isDuplicate = Boolean(res.duplicate);
  } else {
    // Fallback if record_fee_payment migration has not yet been applied
    const { data: invoice, error: invErr } = await admin
      .from("fee_invoices")
      .select("id, student_id, amount_due, amount_paid, status")
      .eq("id", invoice_id)
      .eq("institute_id", auth.instituteId)
      .single();

    if (invErr || !invoice) {
      return Response.json({ error: "Invoice not found in your institute" }, { status: 404 });
    }
    if (invoice.status === "cancelled") {
      return Response.json({ error: "Cannot record a payment against a cancelled invoice." }, { status: 400 });
    }
    const remaining = Math.max(0, Number(invoice.amount_due || 0) - Number(invoice.amount_paid || 0));
    if (remaining <= 0 || invoice.status === "paid") {
      return Response.json({ error: "This invoice is already fully paid." }, { status: 400 });
    }
    if (amountInPaise > remaining) {
      return Response.json(
        { error: `Payment exceeds remaining balance of ${formatCurrency(remaining)}.` },
        { status: 400 }
      );
    }

    const year = new Date().getFullYear();
    const [nextNo] = await nextDocumentNumbers(admin, {
      instituteId: auth.instituteId,
      kind: "receipt",
      prefix,
      year,
      count: 1,
    });
    receiptNo = nextNo;

    const { data: inserted, error: payErr } = await admin
      .from("fee_payments")
      .insert([
        {
          institute_id: auth.instituteId,
          invoice_id,
          student_id: invoice.student_id,
          receipt_no: receiptNo,
          amount: amountInPaise,
          payment_mode: payment_mode.toLowerCase(),
          reference_no: reference_no?.trim() || null,
          payment_date: paymentDateVal,
          collected_by: auth.user.id,
          notes: notes?.trim() || null,
        },
      ])
      .select("id")
      .single();

    if (payErr) return Response.json({ error: payErr.message }, { status: 500 });
    paymentId = inserted.id;
  }

  const { data: payment, error: loadErr } = await admin
    .from("fee_payments")
    .select(`
      *,
      student:students(full_name, roll_no, guardian_name, guardian_phone, batches(name)),
      invoice:fee_invoices(invoice_no, title, amount_due, amount_paid, status, subtotal_paise, gst_rate_percent, gst_paise, gstin)
    `)
    .eq("id", paymentId)
    .single();

  if (loadErr || !payment) {
    return Response.json({ error: loadErr?.message || "Payment recorded but failed to load" }, { status: 500 });
  }

  if (!isDuplicate) {
    await logAudit({
      institute_id: auth.instituteId,
      actor_id: auth.user.id,
      actor_email: auth.user.email,
      action: "payment.recorded",
      entity_type: "payment",
      entity_id: payment.id,
      entity_name: receiptNo,
      metadata: {
        amount: payment.amount,
        payment_mode: payment.payment_mode,
        invoice_id: payment.invoice_id,
        student_id: payment.student_id,
      },
    });
  }

  let whatsapp = null;
  if (Boolean(send_whatsapp) && !isDuplicate) {
    const guardianPhone = payment.student?.guardian_phone;
    if (!guardianPhone) {
      whatsapp = {
        attempted: false,
        ok: false,
        error: "Student has no guardian WhatsApp phone on file.",
      };
    } else {
      try {
        const { data: fullInstitute } = await admin
          .from("institutes")
          .select("*")
          .eq("id", auth.instituteId)
          .single();

        if (!fullInstitute) {
          whatsapp = { attempted: false, ok: false, error: "Institute record not found." };
        } else {
          const dispatch = await dispatchTemplateBatch({
            admin,
            institute: fullInstitute,
            templateKey: "fee_paid",
            templateName: "fee_paid",
            recipients: [
              {
                student_id: payment.student_id,
                student_name: payment.student?.full_name || "Student",
                guardian_name: payment.student?.guardian_name || "Parent",
                guardian_phone: guardianPhone,
                amount: formatCurrency(payment.amount),
                payment_mode: formatPaymentModeLabel(payment.payment_mode),
                payment_date: formatDate(payment.payment_date),
                receipt_no: receiptNo,
              },
            ],
            createdBy: auth.user.id,
          });
          whatsapp = {
            attempted: true,
            ok: Boolean(dispatch.ok && dispatch.successCount > 0),
            successCount: dispatch.successCount || 0,
            failedCount: dispatch.failedCount || 0,
            error: dispatch.ok ? null : dispatch.error || "WhatsApp receipt dispatch failed",
            usedThisMonth: dispatch.usedThisMonth,
            remaining: dispatch.quotaRemaining ?? dispatch.remaining,
          };
        }
      } catch (waErr) {
        whatsapp = {
          attempted: true,
          ok: false,
          error: waErr.message || "WhatsApp receipt dispatch failed",
        };
      }
    }
  }

  return Response.json({
    success: true,
    data: payment,
    receipt_no: receiptNo,
    whatsapp,
    message: "Payment recorded successfully",
  });
}

export const GET = guardRoute("Fees payments (GET) failed", handleGET);

export const POST = guardRoute("Fees payments (POST) failed", handlePOST);

export const DELETE = guardRoute("Payment reversal failed", handleReversePayment);
