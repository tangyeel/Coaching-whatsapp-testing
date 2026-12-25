import { getAuthContext, requireInstituteAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { neutralizeSpreadsheetCell } from "@/lib/sanitize";
import { guardRoute } from "@/lib/monitor.mjs";

export const dynamic = "force-dynamic";

function csvCell(value) {
  const text = String(neutralizeSpreadsheetCell(value) ?? "");
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

async function handleGET(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return new Response(auth.error, { status: auth.status });
  const forbidden = requireInstituteAdmin(auth, "Teachers cannot export student rosters");
  if (forbidden) return forbidden;

  const { searchParams } = new URL(request.url);
  const batchId = searchParams.get("batch_id");
  const includeArchived = searchParams.get("include_archived") === "true";
  const admin = createAdminClient();

  const columns =
    "roll_no, full_name, guardian_name, guardian_phone, student_phone, enrollment_date, monthly_fee_paise, is_active, deleted_at, batches(name)";
  let query = admin
    .from("students")
    .select(batchId ? `${columns}, student_batches!inner(batch_id)` : columns)
    .eq("institute_id", auth.instituteId)
    .order("full_name", { ascending: true });

  if (!includeArchived) query = query.is("deleted_at", null).eq("is_active", true);
  if (batchId) query = query.eq("student_batches.batch_id", batchId);

  const { data, error } = await query;
  if (error) return Response.json({ error: error.message }, { status: 500 });

  const rows = (data || []).map((student) => ({
    "Roll No": student.roll_no || "",
    "Student Name": student.full_name,
    Batch: student.batches?.name || "Unassigned",
    "Guardian Name": student.guardian_name || "",
    "Guardian Phone": student.guardian_phone || "",
    "Student Phone": student.student_phone || "",
    "Enrollment Date": student.enrollment_date || "",
    "Monthly Fee (INR)": student.monthly_fee_paise ? Number(student.monthly_fee_paise) / 100 : "",
    Status: student.deleted_at ? "Archived" : "Active",
  }));

  const headers = Object.keys(rows[0] || {
    "Roll No": "",
    "Student Name": "",
    Batch: "",
    "Guardian Name": "",
    "Guardian Phone": "",
    "Student Phone": "",
    "Enrollment Date": "",
    "Monthly Fee (INR)": "",
    Status: "",
  });
  const lines = [
    headers.join(","),
    ...rows.map((row) => headers.map((header) => csvCell(row[header])).join(",")),
  ];
  const today = new Date().toISOString().split("T")[0];

  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="students_${today}.csv"`,
    },
  });
}

export const GET = guardRoute("Student export failed", handleGET);
