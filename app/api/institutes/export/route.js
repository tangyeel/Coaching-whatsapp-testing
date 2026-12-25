import { getAuthContext, requireInstituteAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { neutralizeSpreadsheetCell } from "@/lib/sanitize";
import { guardRoute, reportFailure } from "@/lib/monitor.mjs";
import * as XLSX from "xlsx";

export const dynamic = "force-dynamic";

const PAGE = 1000;

async function fetchAll(admin, table, columns, instituteId, orderBy = "created_at") {
  const rows = [];
  for (let from = 0; from < 10000; from += PAGE) {
    const { data, error } = await admin
      .from(table)
      .select(columns)
      .eq("institute_id", instituteId)
      .order(orderBy, { ascending: false })
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...(data || []));
    if (!data || data.length < PAGE) break;
  }
  return rows;
}

// One workbook with the whole tenant, for offboarding, a DPDP request, or an
// offline backup. Read-only and capped at 10k rows per sheet.
async function handleGET(request) {
  try {
    const auth = await getAuthContext(request);
    if (auth.error) return new Response(auth.error, { status: auth.status });
    const forbidden = requireInstituteAdmin(auth, "Admin access required");
    if (forbidden) return forbidden;

    const admin = createAdminClient();
    const instituteId = auth.instituteId;

    const [students, batches, staff, invoices, payments, jobs, audit] = await Promise.all([
      fetchAll(admin, "students", "full_name, roll_no, guardian_name, guardian_phone, monthly_fee_paise, is_active, deleted_at, created_at, batch:batches(name)", instituteId),
      fetchAll(admin, "batches", "name, academic_year, is_active, deleted_at, created_at", instituteId),
      fetchAll(admin, "profiles", "full_name, email, phone, role, is_active, created_at", instituteId),
      fetchAll(admin, "fee_invoices", "invoice_no, title, amount_due, amount_paid, due_date, status, created_at, student:students(full_name, roll_no)", instituteId),
      fetchAll(admin, "fee_payments", "receipt_no, amount, payment_mode, payment_date, reference_no, notes, created_at, student:students(full_name, roll_no), invoice:fee_invoices(invoice_no)", instituteId),
      fetchAll(admin, "message_jobs", "template_key, status, total_count, success_count, failed_count, created_at", instituteId),
      fetchAll(admin, "audit_logs", "action, actor_email, entity_type, entity_name, created_at", instituteId),
    ]);

    const wb = XLSX.utils.book_new();

    const addSheet = (name, rows, mapper) => {
      const mapped = (rows || []).map((row) => {
        const raw = mapper(row);
        const safe = {};
        for (const [k, v] of Object.entries(raw)) {
          safe[k] = neutralizeSpreadsheetCell(v);
        }
        return safe;
      });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(mapped), name);
    };

    addSheet("Students", students, (s) => ({
      "Full Name": s.full_name,
      "Roll No": s.roll_no || "",
      Batch: s.batch?.name || "Unassigned",
      "Guardian Name": s.guardian_name || "",
      "Guardian Phone": s.guardian_phone || "",
      "Monthly Fee (INR)": s.monthly_fee_paise ? Number(s.monthly_fee_paise) / 100 : "",
      Active: s.is_active ? "yes" : "no",
      Archived: s.deleted_at ? "yes" : "no",
      Enrolled: (s.created_at || "").slice(0, 10),
    }));

    addSheet("Batches", batches, (b) => ({
      Name: b.name,
      "Academic Year": b.academic_year || "",
      Active: b.is_active ? "yes" : "no",
      Archived: b.deleted_at ? "yes" : "no",
      Created: (b.created_at || "").slice(0, 10),
    }));

    addSheet("Staff", staff, (p) => ({
      Name: p.full_name,
      Email: p.email,
      Phone: p.phone || "",
      Role: p.role,
      Active: p.is_active ? "yes" : "no",
      Created: (p.created_at || "").slice(0, 10),
    }));

    addSheet("Invoices", invoices, (i) => ({
      "Invoice No": i.invoice_no,
      Student: i.student?.full_name || "",
      "Roll No": i.student?.roll_no || "",
      Title: i.title,
      "Amount Due (INR)": Number(i.amount_due || 0) / 100,
      "Amount Paid (INR)": Number(i.amount_paid || 0) / 100,
      "Due Date": i.due_date,
      Status: i.status,
      Created: (i.created_at || "").slice(0, 10),
    }));

    addSheet("Payments", payments, (p) => ({
      "Receipt No": p.receipt_no,
      Student: p.student?.full_name || "",
      "Roll No": p.student?.roll_no || "",
      "Invoice No": p.invoice?.invoice_no || "",
      "Amount (INR)": Number(p.amount || 0) / 100,
      Mode: p.payment_mode,
      "Payment Date": p.payment_date,
      Reference: p.reference_no || "",
      Notes: p.notes || "",
    }));

    addSheet("Dispatch History", jobs, (j) => ({
      Template: j.template_key,
      Status: j.status,
      Total: j.total_count,
      Sent: j.success_count,
      Failed: j.failed_count,
      Created: (j.created_at || "").slice(0, 10),
    }));

    addSheet("Activity", audit, (a) => ({
      Action: a.action,
      Actor: a.actor_email || "system",
      "Entity Type": a.entity_type || "",
      Entity: a.entity_name || "",
      At: a.created_at,
    }));

    const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
    const date = new Date().toISOString().split("T")[0];
    const slug = (auth.institute?.slug || "institute").replace(/[^a-z0-9-]/gi, "");

    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${slug}-export-${date}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    await reportFailure("Institute export failed", err, { severity: "warning" });
    return Response.json({ error: err.message || "Export failed" }, { status: 500 });
  }
}

export const GET = guardRoute("Institute export (GET) failed", handleGET);
