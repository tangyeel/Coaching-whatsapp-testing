import { getAuthContext, requireInstituteAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { guardRoute } from "@/lib/monitor.mjs";

/**
 * GST summary for a date range, in the shape an accountant needs for a monthly
 * return: taxable value and tax collected, grouped by month and rate.
 *
 * Everything is read from the snapshot on the invoice (subtotal_paise,
 * gst_paise, gst_rate_percent), never recomputed from today's settings, so the
 * report matches the receipts that were actually printed.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_WINDOW_DAYS = 365;
const WINDOW_LIMIT_DAYS = 400;

function isoDay(date) {
  return date.toISOString().slice(0, 10);
}

function isIsoDay(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ""));
}

function rupees(paise) {
  return (Number(paise || 0) / 100).toFixed(2);
}

function csvCell(value) {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function toCsv(rows, totals) {
  const header = ["Month", "GST rate %", "Invoices", "Taxable value", "GST", "Invoice total"];
  const lines = [header.join(",")];
  for (const row of rows) {
    lines.push(
      [
        row.month,
        row.rate.toFixed(2),
        row.invoices,
        rupees(row.subtotal),
        rupees(row.gst),
        rupees(row.total),
      ]
        .map(csvCell)
        .join(",")
    );
  }
  lines.push(
    [
      "Total",
      "",
      totals.invoices,
      rupees(totals.subtotal),
      rupees(totals.gst),
      rupees(totals.total),
    ]
      .map(csvCell)
      .join(",")
  );
  return lines.join("\r\n");
}

async function handleGET(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });
  const forbidden = requireInstituteAdmin(auth, "Teachers cannot read GST reports");
  if (forbidden) return forbidden;

  const { searchParams } = new URL(request.url);
  const today = new Date();
  const to = searchParams.get("to") || isoDay(today);
  const from =
    searchParams.get("from") || isoDay(new Date(today.getTime() - DEFAULT_WINDOW_DAYS * DAY_MS));

  if (!isIsoDay(from) || !isIsoDay(to)) {
    return Response.json({ error: "Dates must be YYYY-MM-DD" }, { status: 400 });
  }
  if (to < from) {
    return Response.json({ error: "The end date must be on or after the start date" }, { status: 400 });
  }
  if (Date.parse(to) - Date.parse(from) > WINDOW_LIMIT_DAYS * DAY_MS) {
    return Response.json(
      { error: `Choose a window of ${WINDOW_LIMIT_DAYS} days or less` },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("fee_invoices")
    .select("created_at, gst_rate_percent, subtotal_paise, gst_paise, amount_due, gstin, status")
    .eq("institute_id", auth.instituteId)
    .neq("status", "cancelled")
    .gt("gst_paise", 0)
    .gte("created_at", `${from}T00:00:00`)
    .lte("created_at", `${to}T23:59:59`);

  if (error) return Response.json({ error: error.message }, { status: 500 });

  const buckets = new Map();
  const totals = { invoices: 0, subtotal: 0, gst: 0, total: 0 };
  let gstin = null;

  for (const invoice of data || []) {
    const month = String(invoice.created_at || "").slice(0, 7);
    const rate = Number(invoice.gst_rate_percent) || 0;
    const subtotal = Number(invoice.subtotal_paise) || 0;
    const gst = Number(invoice.gst_paise) || 0;
    const total = Number(invoice.amount_due) || subtotal + gst;

    const key = `${month}|${rate}`;
    const bucket = buckets.get(key) || { month, rate, invoices: 0, subtotal: 0, gst: 0, total: 0 };
    bucket.invoices += 1;
    bucket.subtotal += subtotal;
    bucket.gst += gst;
    bucket.total += total;
    buckets.set(key, bucket);

    totals.invoices += 1;
    totals.subtotal += subtotal;
    totals.gst += gst;
    totals.total += total;
    gstin = gstin || invoice.gstin || null;
  }

  const rows = [...buckets.values()].sort(
    (a, b) => a.month.localeCompare(b.month) || a.rate - b.rate
  );

  if (searchParams.get("format") === "csv") {
    const filename = `gst-summary-${from}-to-${to}.csv`;
    return new Response(toCsv(rows, totals), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  }

  return Response.json(
    { from, to, gstin, rows, totals },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export const GET = guardRoute("GST summary failed", handleGET);
