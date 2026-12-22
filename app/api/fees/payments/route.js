import { getAuthContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAudit } from "@/lib/audit";
import { guardRoute } from "@/lib/monitor.mjs";
import { nextDocumentNumbers } from "@/lib/documentNumbers.mjs";
import { dispatchTemplateBatch } from "@/lib/whatsappDispatch";
import { formatPaymentModeLabel } from "@/lib/feeReceipt.mjs";
import { formatCurrency, formatDate } from "@/lib/utils";

async function handleGET(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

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
  if (auth.isTeacher) return Response.json({ error: "Only institute admins can reverse payments" }, { status: 403 });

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
  if (auth.isTeacher) return Response.json({ error: "Only institute admins can record payments" }, { status: 403 });

  const body = await request.json();
  const { invoice_id, amount, payment_mode, reference_no, payment_date, notes, send_whatsapp = false } = body;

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

  // 1. Fetch invoice to verify student & institute
  const { data: invoice, error: invErr } = await admin
    .from("fee_invoices")
    .select("id, student_id, amount_due, amount_paid, status, student:students(full_name, roll_no)")
    .eq("id", invoice_id)
    .eq("institute_id", auth.instituteId)
    .single();

  if (invErr || !invoice) {
    return Response.json({ error: "Invoice not found in your institute" }, { status: 404 });
  }
  if (invoice.status === "cancelled") {
    return Response.json({ error: "Cannot record a payment against a cancelled invoice." }, { status: 400 });
  }

  // 2. Generate Receipt Number: REC-YYYY-XXXXX
  const prefix = auth.institute?.receipt_prefix || "REC";
  const year = new Date().getFullYear();
  const [receiptNo] = await nextDocumentNumbers(admin, {
    instituteId: auth.instituteId,
    kind: "receipt",
    prefix,
    year,
    count: 1,
  });

  // 3. Insert payment (the database trigger sync_invoice_balance will auto-update the invoice!)
  const { data: payment, error: payErr } = await admin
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
        payment_date: payment_date || new Date().toISOString().split("T")[0],
        collected_by: auth.user.id,
        notes: notes?.trim() || null,
      },
    ])
    .select(`
      *,
      student:students(full_name, roll_no, guardian_name, guardian_phone, batches(name)),
      invoice:fee_invoices(invoice_no, title, amount_due, amount_paid, status, subtotal_paise, gst_rate_percent, gst_paise, gstin)
    `)
    .single();

  if (payErr) return Response.json({ error: payErr.message }, { status: 500 });

  let whatsapp = null;
  if (Boolean(send_whatsapp)) {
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
