import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveReportSecret, verifyReportToken } from "@/lib/reportCardLink.mjs";
import { renderReportCardPdf } from "@/lib/reportCardPdf.mjs";
import { resolveReportCardLogo } from "@/lib/reportCardLogo.mjs";
import { checkDurableRateLimit, getClientIp, tooManyRequests } from "@/lib/rateLimit.mjs";
import { guardRoute } from "@/lib/monitor.mjs";

export const dynamic = "force-dynamic";

function safeFilename(name) {
  const slug = String(name || "student")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `report-card-${slug || "student"}.pdf`;
}

async function handleGET(request, { params }) {
  const secret = resolveReportSecret();
  if (!secret) {
    return NextResponse.json(
      { error: "Report card links are not configured on this server." },
      { status: 503 }
    );
  }

  const token = decodeURIComponent(params?.token || "");
  const check = verifyReportToken(token, secret);
  if (!check.ok) {
    return NextResponse.json(
      {
        error:
          check.reason === "expired"
            ? "This report card link has expired. Send REPORT on WhatsApp to get a new one."
            : "This report card link is not valid.",
      },
      { status: check.reason === "expired" ? 410 : 403 }
    );
  }

  const admin = createAdminClient();
  const limit = await checkDurableRateLimit(
    admin,
    `report-card:ip:${getClientIp(request)}`,
    60,
    60 * 60 * 1000
  );
  if (!limit.allowed) {
    return tooManyRequests(limit.resetInMs, "Too many report card downloads. Please wait a moment.");
  }

  const { data: student } = await admin
    .from("students")
    .select(
      "id, full_name, roll_no, guardian_name, guardian_phone, is_active, deleted_at, batches(name)"
    )
    .eq("id", check.studentId)
    .eq("institute_id", check.instituteId)
    .maybeSingle();

  if (!student || student.deleted_at || student.is_active === false) {
    return NextResponse.json({ error: "Report card not found." }, { status: 404 });
  }

  const [{ data: institute }, { data: attendanceRows }, { data: resultRows }] = await Promise.all([
    admin
      .from("institutes")
      .select("id, name, address, contact_phone, banner_color, logo_url")
      .eq("id", check.instituteId)
      .maybeSingle(),
    admin
      .from("attendance_records")
      .select("status, session:attendance_sessions(date, is_holiday)")
      .eq("student_id", student.id),
    admin
      .from("assessment_results")
      .select(
        "marks_obtained, grade, remarks, assessment:assessments(id, title, subject, max_marks, date)"
      )
      .eq("student_id", student.id),
  ]);

  if (!institute) {
    return NextResponse.json({ error: "Report card not found." }, { status: 404 });
  }

  const attendanceList = attendanceRows || [];
  const holidays = attendanceList.filter((row) => row.session?.is_holiday).length;
  const activeRows = attendanceList.filter((row) => !row.session?.is_holiday);
  const present = activeRows.filter((row) => row.status === "present").length;

  const logo = await resolveReportCardLogo(institute.logo_url, {
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
  });

  const pdf = renderReportCardPdf({
    institute: { ...institute, logo },
    student: {
      full_name: student.full_name,
      roll_no: student.roll_no,
      guardian_name: student.guardian_name,
      guardian_phone: student.guardian_phone,
      batch_name: student.batches?.name || "General",
    },
    attendance: { present, active: activeRows.length, holidays },
    results: resultRows || [],
  });

  return new Response(pdf, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${safeFilename(student.full_name)}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

export const GET = guardRoute("Report card download failed", handleGET);

// Lightweight HEAD handler validates the token and student existence without
// fetching logos or generating the PDF on every link preview check.
export const HEAD = guardRoute("Report card HEAD failed", async (request, { params }) => {
  const secret = resolveReportSecret();
  if (!secret) return new Response(null, { status: 503 });

  const token = decodeURIComponent(params?.token || "");
  const check = verifyReportToken(token, secret);
  if (!check.ok) {
    return new Response(null, { status: check.reason === "expired" ? 410 : 403 });
  }

  const admin = createAdminClient();
  const { data: student } = await admin
    .from("students")
    .select("id, full_name, is_active, deleted_at")
    .eq("id", check.studentId)
    .eq("institute_id", check.instituteId)
    .maybeSingle();

  if (!student || student.deleted_at || student.is_active === false) {
    return new Response(null, { status: 404 });
  }

  return new Response(null, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${safeFilename(student.full_name)}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
});
