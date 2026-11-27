"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  LayoutGrid,
  Calendar,
  Award,
  Receipt,
  LogOut,
  AlertCircle,
  School,
  Printer,
  CheckCircle2,
  ArrowRight,
} from "lucide-react";
import { formatCurrency, formatDate, getContrastInk } from "@/lib/utils";
import InvoiceReceiptModal from "@/components/InvoiceReceiptModal";

function getAttendanceBadge(status) {
  const normalized = String(status || "").toLowerCase();
  if (normalized === "present") {
    return {
      label: "Present",
      pill: "bg-stamp-soft text-stamp border-stamp/25",
      leftBorder: "border-l-stamp",
    };
  }
  if (normalized === "late") {
    return {
      label: "Late",
      pill: "bg-ochre-soft text-ochre border-ochre/25",
      leftBorder: "border-l-ochre",
    };
  }
  if (normalized === "holiday") {
    return {
      label: "Holiday",
      pill: "bg-well text-ink-muted border-rule-strong",
      leftBorder: "border-l-rule-strong",
    };
  }
  return {
    label: normalized ? normalized.charAt(0).toUpperCase() + normalized.slice(1) : "Absent",
    pill: "bg-terracotta-soft text-terracotta border-terracotta/25",
    leftBorder: "border-l-terracotta",
  };
}

function getInvoiceBadge(status) {
  const normalized = String(status || "").toLowerCase();
  if (normalized === "paid") {
    return {
      label: "Paid",
      pill: "bg-stamp-soft text-stamp border-stamp/25",
      leftBorder: "border-l-stamp",
    };
  }
  if (normalized === "overdue") {
    return {
      label: "Overdue",
      pill: "bg-terracotta-soft text-terracotta border-terracotta/25",
      leftBorder: "border-l-terracotta",
    };
  }
  return {
    label: normalized === "partial" ? "Partial" : "Due",
    pill: "bg-ochre-soft text-ochre border-ochre/25",
    leftBorder: "border-l-ochre",
  };
}

export default function StudentPortalPage() {
  const router = useRouter();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("overview");
  const [errorMsg, setErrorMsg] = useState("");
  const [receiptModalState, setReceiptModalState] = useState(null);

  useEffect(() => {
    async function loadStudentData() {
      const supabase = createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        router.replace("/login");
        return;
      }

      try {
        const res = await fetch("/api/student/profile", {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });

        const json = await res.json();
        if (!res.ok || !json.success) {
          setErrorMsg(json.error || "Failed to load student profile");
          return;
        }

        setData(json);
      } catch (err) {
        setErrorMsg("Failed to connect to student records");
      } finally {
        setLoading(false);
      }
    }

    loadStudentData();
  }, [router]);

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-paper paper-grain p-4 sm:p-8">
        <div className="max-w-5xl mx-auto space-y-6">
          <div className="bg-sheet border border-rule rounded-lg p-6 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 skeleton" />
              <div className="space-y-2">
                <div className="h-5 w-44 skeleton" />
                <div className="h-3.5 w-32 skeleton" />
              </div>
            </div>
            <div className="h-10 w-24 skeleton" />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="bg-sheet border border-rule rounded-md p-4 space-y-2">
                <div className="h-3 w-20 skeleton" />
                <div className="h-7 w-16 skeleton" />
              </div>
            ))}
          </div>
          <div className="bg-sheet border border-rule rounded-lg p-6 space-y-3">
            <div className="h-5 w-48 skeleton" />
            <div className="h-12 w-full skeleton" />
            <div className="h-12 w-full skeleton" />
          </div>
        </div>
      </div>
    );
  }

  if (errorMsg || !data) {
    return (
      <div className="min-h-screen bg-paper paper-grain text-ink flex flex-col items-center justify-center p-4 text-center">
        <div className="max-w-md w-full bg-sheet border border-rule rounded-lg p-8 space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-md bg-terracotta-soft text-terracotta border border-terracotta/20 flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h1 className="font-serif text-2xl font-medium text-ink">Student Record Not Found</h1>
          <p className="text-sm text-ink-muted leading-relaxed">
            {errorMsg || "Unable to retrieve student correspondence details."}
          </p>
          <button
            onClick={handleSignOut}
            className="mt-2 inline-flex items-center justify-center px-5 min-h-[44px] bg-stamp hover:bg-stamp-hover text-white text-xs font-semibold rounded-md"
          >
            Sign Out &amp; Return to Login
          </button>
        </div>
      </div>
    );
  }

  const { student, attendance, invoices, assessments } = data;
  const institute = student.institute || {};
  const accentColor = institute.banner_color || "#4F46E5";
  const crestInk = getContrastInk(accentColor);

  // Financial totals in paise
  const totalBilledPaise = invoices.reduce((acc, i) => acc + Number(i.amount_due || 0), 0);
  const totalPaidPaise = invoices.reduce((acc, i) => {
    if (i.status === "paid" && (!i.amount_paid || i.amount_paid === 0)) {
      return acc + Number(i.amount_due || 0);
    }
    return acc + Number(i.amount_paid || 0);
  }, 0);
  const totalDuePaise = invoices
    .filter((i) => i.status !== "paid")
    .reduce((acc, i) => acc + Math.max(0, Number(i.amount_due || 0) - Number(i.amount_paid || 0)), 0);
  const unpaidCount = invoices.filter((i) => i.status !== "paid").length;

  // Assessment aggregate stats
  let totalMaxMarks = 0;
  let totalObtainedMarks = 0;
  let gradedCount = 0;
  assessments.forEach((res) => {
    if (!res.is_absent && res.assessment?.max_marks) {
      totalMaxMarks += Number(res.assessment.max_marks || 0);
      totalObtainedMarks += Number(res.marks_obtained || 0);
      gradedCount += 1;
    }
  });
  const overallScorePct = totalMaxMarks > 0 ? Math.round((totalObtainedMarks / totalMaxMarks) * 100) : 0;

  // Collect explicit faculty remarks from assessments if recorded
  const recordedRemarks = assessments
    .filter((res) => res.remarks && res.remarks.trim().length > 0)
    .slice(0, 3);

  const openReceiptPreview = (inv) => {
    const isPaid = inv.status === "paid";
    const paidAmount = isPaid
      ? Number(inv.amount_paid || inv.amount_due || 0)
      : Number(inv.amount_paid || 0);

    setReceiptModalState({
      type: isPaid ? "receipt" : "invoice",
      data: {
        receipt_no: inv.invoice_no,
        payment_date: inv.created_at || inv.due_date,
        amount: isPaid ? paidAmount : Number(inv.amount_due || 0),
        payment_mode: isPaid ? "Verified" : "Pending",
        student: {
          full_name: student.name,
          roll_no: student.roll_no,
          batches: { name: student.batch },
        },
        invoice: isPaid ? { ...inv, amount_paid: paidAmount } : inv,
      },
    });
  };

  const tabs = [
    { id: "overview", label: "Overview", icon: LayoutGrid },
    { id: "attendance", label: "Attendance", icon: Calendar },
    { id: "report-card", label: "Report Card", icon: Award },
    { id: "fees", label: "Fee Receipts", icon: Receipt },
  ];

  return (
    <div className="min-h-screen bg-paper paper-grain text-ink flex flex-col print-wrapper">
      {/* Official Institute Letterhead Header (Hidden in print; printable sheets render their own letterhead) */}
      <header className="bg-sheet border-b border-rule sticky top-0 z-30 no-print">
        <div className="h-1 w-full" style={{ backgroundColor: accentColor }} />
        <div
          className="max-w-5xl mx-auto px-4 py-3.5 border-b"
          style={{ borderColor: accentColor }}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              {institute.logo_url ? (
                <img
                  src={institute.logo_url}
                  alt={institute.name || "Institute"}
                  className="h-11 w-auto max-w-[72px] rounded border border-rule bg-paper object-contain p-1 shrink-0"
                />
              ) : (
                <div
                  className="h-11 w-11 rounded-md flex items-center justify-center font-serif font-medium text-lg border border-rule shrink-0"
                  style={{ backgroundColor: accentColor, color: crestInk }}
                  aria-hidden="true"
                >
                  {institute.name?.[0]?.toUpperCase() || <School className="w-5 h-5" />}
                </div>
              )}

              <div className="min-w-0">
                <p className="text-[11px] font-mono uppercase tracking-wider text-ink-muted truncate">
                  {institute.name || "Parent & Student Portal"}
                </p>
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                  <h1 className="font-serif text-lg sm:text-xl font-medium text-ink truncate">
                    {student.name}
                  </h1>
                  <span className="text-xs text-ink-muted tnum">
                    {student.batch}
                    {student.roll_no ? ` · Roll #${student.roll_no}` : ""}
                  </span>
                </div>
              </div>
            </div>

            <button
              onClick={handleSignOut}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[44px] min-w-[44px] rounded-md border border-rule bg-paper hover:bg-well text-ink text-xs font-semibold shrink-0"
            >
              <LogOut className="w-3.5 h-3.5 text-ink-muted" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-5xl mx-auto w-full px-4 py-6 sm:py-8 space-y-6 flex-1 print-wrapper">
        {/* 4-Tab Navigation Strip */}
        <nav
          aria-label="Student correspondence sections"
          className="bg-sheet border border-rule rounded-lg p-1.5 grid grid-cols-2 sm:grid-cols-4 gap-1.5 no-print"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                aria-current={isActive ? "page" : undefined}
                className={`flex items-center justify-center gap-2 px-3 min-h-[44px] rounded-md text-xs font-semibold ${
                  isActive
                    ? "bg-stamp text-white"
                    : "text-ink-muted hover:text-ink hover:bg-paper"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* TAB 1: OVERVIEW */}
        {activeTab === "overview" && (
          <div className="space-y-6">
            {/* 4 Tabular KPI Ledger Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-sheet border border-rule rounded-md p-4">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted block">
                  Attendance Rate
                </span>
                <div
                  className={`text-2xl sm:text-3xl font-bold tnum mt-1.5 ${
                    attendance.percentage >= 80 ? "text-stamp" : "text-ochre"
                  }`}
                >
                  {attendance.percentage}%
                </div>
                <div className="text-xs text-ink-muted mt-1 tnum">
                  {attendance.present} of {attendance.total} classes
                </div>
              </div>

              <div className="bg-sheet border border-rule rounded-md p-4">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted block">
                  Fee Balance Due
                </span>
                <div
                  className={`text-2xl sm:text-3xl font-bold tnum mt-1.5 ${
                    totalDuePaise === 0 ? "text-ink" : "text-terracotta"
                  }`}
                >
                  {formatCurrency(totalDuePaise)}
                </div>
                <div className="text-xs text-ink-muted mt-1 tnum">
                  {totalDuePaise === 0
                    ? "All invoices settled"
                    : `${unpaidCount} pending ${unpaidCount === 1 ? "invoice" : "invoices"}`}
                </div>
              </div>

              <div className="bg-sheet border border-rule rounded-md p-4">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted block">
                  Aggregate Score
                </span>
                <div className="text-2xl sm:text-3xl font-bold text-ink tnum mt-1.5">
                  {gradedCount > 0 ? `${overallScorePct}%` : "-"}
                </div>
                <div className="text-xs text-ink-muted mt-1 tnum">
                  {assessments.length} {assessments.length === 1 ? "assessment" : "assessments"}
                </div>
              </div>

              <div className="bg-sheet border border-rule rounded-md p-4">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted block">
                  Roll Number
                </span>
                <div className="text-2xl sm:text-3xl font-bold font-mono text-ink tnum mt-1.5">
                  {student.roll_no || "-"}
                </div>
                <div className="text-xs text-ink-muted mt-1 truncate">
                  {student.academic_year || "Active Enrollment"}
                </div>
              </div>
            </div>

            {/* Two-Column Overview Correspondence Summaries */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Recent Attendance Snapshot */}
              <section className="bg-sheet border border-rule rounded-lg p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-rule pb-3">
                  <div>
                    <h2 className="font-serif text-lg font-medium text-ink">Recent Attendance</h2>
                    <p className="text-xs text-ink-muted">Latest logged classroom sessions</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("attendance")}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-stamp hover:underline min-h-[44px] px-2"
                  >
                    <span>Full Log</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {attendance.recentSessions.length === 0 ? (
                  <p className="text-xs text-ink-muted py-6 text-center">
                    No attendance sessions logged yet.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {attendance.recentSessions.slice(0, 4).map((rec, i) => {
                      const badge = getAttendanceBadge(rec.status);
                      return (
                        <div
                          key={rec.id || i}
                          className={`bg-paper border border-rule border-l-[3px] ${badge.leftBorder} rounded-md px-3.5 py-2.5 flex items-center justify-between gap-3`}
                        >
                          <div>
                            <div className="text-xs font-semibold text-ink tnum">
                              {rec.session?.session_date
                                ? formatDate(rec.session.session_date)
                                : "Recent Session"}
                            </div>
                            <div className="text-[11px] font-mono text-ink-muted tnum">
                              {new Date(rec.created_at).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </div>
                          </div>
                          <span
                            className={`px-2.5 py-0.5 rounded border text-[11px] font-semibold ${badge.pill}`}
                          >
                            {badge.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Fee & Report Card Snapshot */}
              <section className="bg-sheet border border-rule rounded-lg p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-rule pb-3">
                  <div>
                    <h2 className="font-serif text-lg font-medium text-ink">
                      Academic &amp; Fee Summary
                    </h2>
                    <p className="text-xs text-ink-muted">Latest test and ledger standing</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("report-card")}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-stamp hover:underline min-h-[44px] px-2"
                  >
                    <span>Report Card</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-3">
                  {/* Latest Fee Standing */}
                  <div className="bg-paper border border-rule rounded-md p-3.5 flex items-center justify-between gap-3">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted block">
                        Fee Account Standing
                      </span>
                      <span className="text-sm font-semibold text-ink tnum block mt-0.5">
                        {totalDuePaise === 0
                          ? `Paid ${formatCurrency(totalPaidPaise)} in full`
                          : `${formatCurrency(totalDuePaise)} balance pending`}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab("fees")}
                      className="inline-flex items-center justify-center px-3 min-h-[44px] rounded-md border border-rule bg-sheet hover:bg-well text-xs font-semibold text-ink shrink-0"
                    >
                      Receipts
                    </button>
                  </div>

                  {/* Latest Assessment */}
                  {assessments.length > 0 ? (
                    <div className="bg-paper border border-rule rounded-md p-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted block">
                          Latest Assessment
                        </span>
                        <span className="text-sm font-semibold text-ink block truncate mt-0.5">
                          {assessments[0].assessment?.title || "Test"}
                        </span>
                        <span className="text-[11px] text-ink-muted tnum block">
                          {assessments[0].assessment?.test_date
                            ? formatDate(assessments[0].assessment.test_date)
                            : "Recorded"}
                        </span>
                      </div>
                      <div className="text-right shrink-0">
                        {assessments[0].is_absent ? (
                          <span className="px-2 py-0.5 rounded bg-terracotta-soft text-terracotta text-[11px] font-semibold">
                            Absent
                          </span>
                        ) : (
                          <>
                            <div className="text-base font-bold font-mono text-ink tnum">
                              {assessments[0].marks_obtained || 0} /{" "}
                              {assessments[0].assessment?.max_marks || 100}
                            </div>
                            <div className="text-[11px] font-semibold text-stamp tnum">
                              {Math.round(
                                ((assessments[0].marks_obtained || 0) /
                                  (assessments[0].assessment?.max_marks || 100)) *
                                  100
                              )}
                              %
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="bg-paper border border-rule rounded-md p-4 text-xs text-ink-muted text-center">
                      No assessment marks published yet.
                    </div>
                  )}
                </div>
              </section>
            </div>
          </div>
        )}

        {/* TAB 2: ATTENDANCE */}
        {activeTab === "attendance" && (
          <section className="bg-sheet border border-rule rounded-lg p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-rule pb-4">
              <div>
                <h2 className="font-serif text-xl font-medium text-ink">
                  Classroom Attendance Ledger
                </h2>
                <p className="text-xs text-ink-muted mt-0.5 tnum">
                  {attendance.present} present across {attendance.total} recorded sessions (
                  {attendance.percentage}% overall)
                </p>
              </div>
              <span className="inline-flex items-center self-start sm:self-auto px-3 py-1 rounded border border-stamp/25 bg-stamp-soft text-stamp text-xs font-semibold tnum">
                {attendance.percentage}% Present
              </span>
            </div>

            {attendance.recentSessions.length === 0 ? (
              <div className="py-12 text-center text-sm text-ink-muted">
                No attendance records logged for this student yet.
              </div>
            ) : (
              <>
                {/* Desktop Hairline Table */}
                <div className="hidden sm:block border border-rule rounded-md overflow-hidden">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-paper border-b border-rule text-ink-muted uppercase tracking-wider text-[11px]">
                      <tr>
                        <th className="py-2.5 px-4 font-semibold">Session Date</th>
                        <th className="py-2.5 px-4 font-semibold">Recorded Time</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rule">
                      {attendance.recentSessions.map((rec, i) => {
                        const badge = getAttendanceBadge(rec.status);
                        return (
                          <tr key={rec.id || i} className="hover:bg-paper/60">
                            <td className="py-3 px-4 font-medium text-ink tnum">
                              {rec.session?.session_date
                                ? formatDate(rec.session.session_date)
                                : "Recent Session"}
                            </td>
                            <td className="py-3 px-4 font-mono text-ink-muted tnum">
                              {new Date(rec.created_at).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <span
                                className={`inline-block px-2.5 py-0.5 rounded border text-[11px] font-semibold ${badge.pill}`}
                              >
                                {badge.label}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Attio-Style 3px Left Semantic Border Cards (390px) */}
                <div className="sm:hidden space-y-2.5">
                  {attendance.recentSessions.map((rec, i) => {
                    const badge = getAttendanceBadge(rec.status);
                    return (
                      <div
                        key={rec.id || i}
                        className={`bg-paper border border-rule border-l-[3px] ${badge.leftBorder} rounded-md p-3.5 flex items-center justify-between gap-3`}
                      >
                        <div>
                          <div className="text-sm font-semibold text-ink tnum">
                            {rec.session?.session_date
                              ? formatDate(rec.session.session_date)
                              : "Recent Session"}
                          </div>
                          <div className="text-xs font-mono text-ink-muted tnum mt-0.5">
                            Logged{" "}
                            {new Date(rec.created_at).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </div>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded border text-xs font-semibold shrink-0 ${badge.pill}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        )}

        {/* TAB 3: REPORT CARD (Printable A4 Stationery + Faculty Margin Note) */}
        {activeTab === "report-card" && (
          <div className="space-y-4 print-wrapper">
            {/* Screen Print Action Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-sheet border border-rule rounded-lg p-4 no-print">
              <div>
                <h2 className="font-serif text-lg font-medium text-ink">
                  Official Academic Report Card
                </h2>
                <p className="text-xs text-ink-muted">
                  Print-isolated A4 correspondence sheet with attendance and assessment scores.
                </p>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-md bg-stamp hover:bg-stamp-hover text-white text-xs font-semibold shrink-0"
              >
                <Printer className="w-4 h-4" />
                <span>Print / Save PDF</span>
              </button>
            </div>

            {/* Printable Report Card Document */}
            <article
              className={`bg-sheet border border-rule rounded-lg p-5 sm:p-9 text-ink ${
                !receiptModalState ? "printable-area" : ""
              }`}
            >
              {/* Institute Letterhead */}
              <div
                className="flex flex-col sm:flex-row justify-between items-start gap-4 border-b-2 pb-5 mb-6"
                style={{ borderColor: accentColor }}
              >
                <div className="flex items-center gap-4">
                  {institute.logo_url ? (
                    <img
                      src={institute.logo_url}
                      alt={institute.name || "Institute"}
                      className="h-14 w-auto max-w-[96px] object-contain rounded border border-rule p-1 bg-paper"
                    />
                  ) : (
                    <div
                      className="h-14 w-14 rounded-md flex items-center justify-center font-serif font-medium text-2xl shrink-0 border border-rule"
                      style={{ backgroundColor: accentColor, color: crestInk }}
                    >
                      {institute.name?.[0]?.toUpperCase() || "I"}
                    </div>
                  )}
                  <div>
                    <h3 className="font-serif text-2xl font-medium text-ink tracking-tight">
                      {institute.name || "Educational Institute"}
                    </h3>
                    <p className="text-xs text-ink-muted mt-0.5">
                      Academic Progress &amp; Assessment Statement
                    </p>
                    {institute.contact_phone && (
                      <p className="text-xs text-ink-muted tnum mt-0.5">
                        Contact: {institute.contact_phone}
                      </p>
                    )}
                  </div>
                </div>

                <div className="sm:text-right shrink-0">
                  <span
                    className="inline-block px-2.5 py-1 border font-mono text-[11px] font-semibold uppercase tracking-wider rounded bg-paper"
                    style={{ borderColor: accentColor, color: accentColor }}
                  >
                    Progress Report Card
                  </span>
                  <div className="text-xs text-ink-muted tnum mt-1.5">
                    Issued: {formatDate(new Date())}
                  </div>
                </div>
              </div>

              {/* Student Particulars Folio */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-paper p-4 rounded-md border border-rule mb-6 text-xs print-keep">
                <div>
                  <span className="text-ink-subtle block font-semibold uppercase tracking-wider text-[10px]">
                    Student Name
                  </span>
                  <span className="font-serif text-base font-medium text-ink block mt-0.5">
                    {student.name}
                  </span>
                </div>
                <div>
                  <span className="text-ink-subtle block font-semibold uppercase tracking-wider text-[10px]">
                    Batch &amp; Roll No
                  </span>
                  <span className="text-sm font-medium text-ink tnum block mt-0.5">
                    {student.batch}
                    {student.roll_no ? ` · #${student.roll_no}` : ""}
                  </span>
                </div>
                <div>
                  <span className="text-ink-subtle block font-semibold uppercase tracking-wider text-[10px]">
                    Academic Session
                  </span>
                  <span className="text-sm font-mono text-ink tnum block mt-0.5">
                    {student.academic_year || "Active Term"}
                  </span>
                </div>
              </div>

              {/* Aggregate Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6 print-keep">
                <div className="p-4 bg-paper border border-rule border-l-[3px] border-l-stamp rounded-md flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-semibold text-ink uppercase tracking-wider block">
                      Attendance Record
                    </span>
                    <span className="text-xs text-ink-muted mt-0.5 block tnum">
                      {attendance.present} present of {attendance.total} logged sessions
                    </span>
                  </div>
                  <div className="text-3xl font-bold text-stamp tnum">
                    {attendance.percentage}%
                  </div>
                </div>

                <div className="p-4 bg-paper border border-rule border-l-[3px] border-l-ink rounded-md flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-semibold text-ink uppercase tracking-wider block">
                      Aggregate Score
                    </span>
                    <span className="text-xs text-ink-muted mt-0.5 block tnum">
                      {gradedCount > 0
                        ? `${totalObtainedMarks} / ${totalMaxMarks} marks across ${gradedCount} ${
                            gradedCount === 1 ? "test" : "tests"
                          }`
                        : "Awaiting graded evaluations"}
                    </span>
                  </div>
                  <div className="text-3xl font-bold text-ink tnum">
                    {gradedCount > 0 ? `${overallScorePct}%` : "-"}
                  </div>
                </div>
              </div>

              {/* Assessment Score Ledger */}
              <div className="mb-8">
                <h4 className="text-xs font-semibold text-ink uppercase tracking-wider mb-2.5">
                  Examination &amp; Test Ledger
                </h4>

                {assessments.length === 0 ? (
                  <div className="py-8 text-center text-xs text-ink-muted border border-rule rounded-md bg-paper">
                    No examination scorecards recorded yet.
                  </div>
                ) : (
                  <>
                    {/* Desktop & Print Table */}
                    <table className="hidden sm:table print:table w-full text-xs text-left border border-rule rounded-md overflow-hidden">
                      <thead className="bg-well text-ink-muted uppercase text-[10px] font-semibold border-b border-rule">
                        <tr>
                          <th className="py-2.5 px-3">Date</th>
                          <th className="py-2.5 px-3">Assessment Title</th>
                          <th className="py-2.5 px-3 text-right">Max Marks</th>
                          <th className="py-2.5 px-3 text-right">Obtained</th>
                          <th className="py-2.5 px-3 text-right">Score</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-rule">
                        {assessments.map((res) => {
                          const max = Number(res.assessment?.max_marks || 100);
                          const obtained = Number(res.marks_obtained || 0);
                          const pct = max > 0 ? Math.round((obtained / max) * 100) : 0;

                          return (
                            <tr key={res.id} className="print-keep">
                              <td className="py-2.5 px-3 text-ink-muted tnum">
                                {res.assessment?.test_date
                                  ? formatDate(res.assessment.test_date)
                                  : "-"}
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-ink">
                                {res.assessment?.title || "Assessment"}
                                {res.remarks && (
                                  <span className="block font-normal text-[11px] text-ink-muted mt-0.5">
                                    Note: {res.remarks}
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right tnum text-ink-muted">{max}</td>
                              <td className="py-2.5 px-3 text-right tnum font-bold text-ink">
                                {res.is_absent ? "Absent" : obtained}
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                {res.is_absent ? (
                                  <span className="px-2 py-0.5 rounded bg-terracotta-soft text-terracotta text-[11px] font-semibold">
                                    Absent
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded font-mono font-semibold text-[11px] bg-paper border border-rule text-ink tnum">
                                    {pct}%
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>

                    {/* Mobile 3px Left-Accent Cards (Hidden on print so A4 table renders cleanly) */}
                    <div className="sm:hidden print:hidden space-y-2.5">
                      {assessments.map((res) => {
                        const max = Number(res.assessment?.max_marks || 100);
                        const obtained = Number(res.marks_obtained || 0);
                        const pct = max > 0 ? Math.round((obtained / max) * 100) : 0;
                        const accentClass = res.is_absent
                          ? "border-l-terracotta"
                          : pct >= 75
                          ? "border-l-stamp"
                          : "border-l-ochre";

                        return (
                          <div
                            key={res.id}
                            className={`bg-paper border border-rule border-l-[3px] ${accentClass} rounded-md p-3.5 space-y-1.5`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <div className="text-sm font-semibold text-ink">
                                  {res.assessment?.title || "Assessment"}
                                </div>
                                <div className="text-xs text-ink-muted tnum">
                                  {res.assessment?.test_date
                                    ? formatDate(res.assessment.test_date)
                                    : "Completed"}
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                {res.is_absent ? (
                                  <span className="px-2 py-0.5 rounded bg-terracotta-soft text-terracotta text-xs font-semibold">
                                    Absent
                                  </span>
                                ) : (
                                  <>
                                    <div className="font-mono font-bold text-sm text-ink tnum">
                                      {obtained} / {max}
                                    </div>
                                    <div className="text-xs font-semibold text-stamp tnum">
                                      {pct}%
                                    </div>
                                  </>
                                )}
                              </div>
                            </div>
                            {res.remarks && (
                              <p className="text-xs text-ink-muted italic border-t border-rule pt-1.5">
                                {res.remarks}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>

              {/* Editorial Faculty Margin Note & Signatory */}
              <div className="border-t border-rule pt-6 grid grid-cols-1 sm:grid-cols-2 gap-8 text-xs text-ink-muted print-keep">
                <div className="border-l-2 border-stamp pl-4 py-0.5">
                  <span className="font-semibold text-ink uppercase tracking-wider text-[10px] block mb-1.5">
                    Faculty Margin Note
                  </span>
                  <p className="font-serif italic text-sm text-ink leading-relaxed">
                    {recordedRemarks.length > 0
                      ? recordedRemarks.map((r) => r.remarks.trim()).join(" ")
                      : gradedCount === 0
                      ? "Assessment evaluations for the current term will appear here once graded by faculty."
                      : attendance.percentage >= 85 && overallScorePct >= 75
                      ? "Demonstrates consistent classroom attendance and strong conceptual mastery across assessments."
                      : attendance.percentage < 75
                      ? "Attendance is below the recommended threshold. Regular class participation is advised to support examination readiness."
                      : "Steady academic progress. Continued revision and regular practice assessments will strengthen performance."}
                  </p>
                </div>
                <div className="flex flex-col justify-end items-start sm:items-end">
                  <div className="border-t border-rule-strong pt-2 min-w-[180px] text-center font-medium text-ink">
                    Authorized Signatory / Faculty
                  </div>
                </div>
              </div>
            </article>
          </div>
        )}

        {/* TAB 4: FEE RECEIPTS (Gusto Callout + Attio Mobile Cards + Printable Modal) */}
        {activeTab === "fees" && (
          <div className="space-y-5">
            {/* Gusto-Inspired Bold Amount Paid / Balance Due Callout */}
            <section className="bg-sheet border border-rule rounded-lg p-5 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-rule pb-4 mb-5">
                <div>
                  <h2 className="font-serif text-xl font-medium text-ink">
                    Tuition Invoices &amp; Fee Ledger
                  </h2>
                  <p className="text-xs text-ink-muted mt-0.5">
                    Itemized correspondence ledger with printable official receipts.
                  </p>
                </div>
                {totalDuePaise === 0 ? (
                  <span className="inline-flex items-center gap-1.5 self-start sm:self-auto px-3 py-1 rounded bg-stamp-soft border border-stamp/25 text-stamp text-xs font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Account Settled</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center self-start sm:self-auto px-3 py-1 rounded bg-ochre-soft border border-ochre/25 text-ochre text-xs font-semibold tnum">
                    {unpaidCount} Pending {unpaidCount === 1 ? "Installment" : "Installments"}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-paper border border-rule border-l-[3px] border-l-stamp rounded-md p-4">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted block">
                    Amount Paid
                  </span>
                  <div className="text-2xl sm:text-3xl font-bold text-stamp tnum mt-1">
                    {formatCurrency(totalPaidPaise)}
                  </div>
                  <span className="text-xs text-ink-muted block mt-1">
                    Credited toward tuition ledger
                  </span>
                </div>

                <div
                  className={`bg-paper border border-rule border-l-[3px] ${
                    totalDuePaise > 0 ? "border-l-terracotta" : "border-l-rule-strong"
                  } rounded-md p-4`}
                >
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted block">
                    Balance Due
                  </span>
                  <div
                    className={`text-2xl sm:text-3xl font-bold tnum mt-1 ${
                      totalDuePaise > 0 ? "text-terracotta" : "text-ink"
                    }`}
                  >
                    {formatCurrency(totalDuePaise)}
                  </div>
                  <span className="text-xs text-ink-muted block mt-1">
                    {totalDuePaise > 0
                      ? institute.contact_phone
                        ? `Pay via office (${institute.contact_phone})`
                        : "Contact institute office to settle"
                      : "Zero pending balance"}
                  </span>
                </div>

                <div className="bg-paper border border-rule rounded-md p-4">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted block">
                    Total Billed
                  </span>
                  <div className="text-2xl sm:text-3xl font-bold text-ink tnum mt-1">
                    {formatCurrency(totalBilledPaise)}
                  </div>
                  <span className="text-xs text-ink-muted block mt-1 tnum">
                    Across {invoices.length} {invoices.length === 1 ? "invoice" : "invoices"}
                  </span>
                </div>
              </div>
            </section>

            {/* Invoices & Receipts List */}
            <section className="bg-sheet border border-rule rounded-lg p-5 sm:p-6 space-y-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Issued Invoices &amp; Receipts
              </h3>

              {invoices.length === 0 ? (
                <div className="py-10 text-center text-sm text-ink-muted">
                  No fee invoices have been issued for this student yet.
                </div>
              ) : (
                <>
                  {/* Desktop Hairline Table */}
                  <div className="hidden sm:block border border-rule rounded-md overflow-hidden">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-paper border-b border-rule text-ink-muted uppercase tracking-wider text-[11px]">
                        <tr>
                          <th className="py-2.5 px-4 font-semibold">Invoice No.</th>
                          <th className="py-2.5 px-4 font-semibold">Particulars</th>
                          <th className="py-2.5 px-4 font-semibold">Due Date</th>
                          <th className="py-2.5 px-4 font-semibold text-right">Amount</th>
                          <th className="py-2.5 px-4 font-semibold text-right">Balance</th>
                          <th className="py-2.5 px-4 font-semibold">Status</th>
                          <th className="py-2.5 px-4 font-semibold text-right">Document</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-rule">
                        {invoices.map((inv) => {
                          const total = Number(inv.amount_due || 0);
                          const paid =
                            inv.status === "paid" && !inv.amount_paid
                              ? total
                              : Number(inv.amount_paid || 0);
                          const balance = Math.max(0, total - paid);
                          const badge = getInvoiceBadge(inv.status);

                          return (
                            <tr key={inv.id} className="hover:bg-paper/60">
                              <td className="py-3 px-4 font-mono text-ink-muted tnum">
                                {inv.invoice_no}
                              </td>
                              <td className="py-3 px-4 font-semibold text-ink">{inv.title}</td>
                              <td className="py-3 px-4 text-ink-muted tnum">
                                {formatDate(inv.due_date)}
                              </td>
                              <td className="py-3 px-4 text-right font-semibold text-ink tnum">
                                {formatCurrency(total)}
                              </td>
                              <td className="py-3 px-4 text-right font-semibold text-ink tnum">
                                {formatCurrency(balance)}
                              </td>
                              <td className="py-3 px-4">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold ${badge.pill}`}
                                >
                                  {badge.label}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right">
                                <button
                                  type="button"
                                  onClick={() => openReceiptPreview(inv)}
                                  className="inline-flex items-center gap-1.5 px-3 min-h-[44px] rounded border border-rule bg-paper hover:bg-well text-ink text-xs font-semibold"
                                >
                                  <Printer className="w-3.5 h-3.5 text-ink-muted" />
                                  <span>{inv.status === "paid" ? "Receipt" : "Invoice"}</span>
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Attio-Style 3px Left Semantic Border Cards (390px) */}
                  <div className="sm:hidden space-y-3">
                    {invoices.map((inv) => {
                      const total = Number(inv.amount_due || 0);
                      const paid =
                        inv.status === "paid" && !inv.amount_paid
                          ? total
                          : Number(inv.amount_paid || 0);
                      const balance = Math.max(0, total - paid);
                      const badge = getInvoiceBadge(inv.status);

                      return (
                        <div
                          key={inv.id}
                          className={`bg-paper border border-rule border-l-[3px] ${badge.leftBorder} rounded-md p-4 space-y-3`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-ink">{inv.title}</div>
                              <div className="text-xs font-mono text-ink-muted mt-0.5 tnum">
                                #{inv.invoice_no} · Due {formatDate(inv.due_date)}
                              </div>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded border text-[11px] font-semibold shrink-0 ${badge.pill}`}
                            >
                              {badge.label}
                            </span>
                          </div>

                          <div className="flex items-center justify-between pt-2 border-t border-rule text-xs">
                            <div>
                              <span className="text-ink-muted block">Total Billed</span>
                              <span className="font-bold text-ink text-sm tnum">
                                {formatCurrency(total)}
                              </span>
                            </div>
                            <div className="text-right">
                              <span className="text-ink-muted block">Balance Due</span>
                              <span
                                className={`font-bold text-sm tnum ${
                                  balance > 0 ? "text-terracotta" : "text-stamp"
                                }`}
                              >
                                {formatCurrency(balance)}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => openReceiptPreview(inv)}
                            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-md border border-rule bg-sheet hover:bg-well text-ink text-xs font-semibold"
                          >
                            <Printer className="w-4 h-4 text-ink-muted" />
                            <span>
                              {inv.status === "paid"
                                ? "View & Print Receipt"
                                : "View & Print Invoice"}
                            </span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </section>
          </div>
        )}
      </main>

      {/* Quiet Institute-Scoped Footer */}
      <footer className="py-5 border-t border-rule text-center text-xs text-ink-subtle no-print">
        {institute.name ? `${institute.name} · ` : ""}Student &amp; Parent Correspondence Portal
      </footer>

      {/* Printable Official Fee Receipt / Invoice Modal */}
      <InvoiceReceiptModal
        isOpen={Boolean(receiptModalState)}
        onClose={() => setReceiptModalState(null)}
        data={receiptModalState?.data}
        institute={institute}
        type={receiptModalState?.type || "receipt"}
      />
    </div>
  );
}
