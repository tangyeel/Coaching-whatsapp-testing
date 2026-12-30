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
  School,
  Printer,
  CheckCircle2,
  ArrowRight,
} from "lucide-react";
import { formatCurrency, formatDate, getContrastInk } from "@/lib/utils";
import InvoiceReceiptModal from "@/components/InvoiceReceiptModal";
import LedgerStrip from "@/components/portal/LedgerStrip";

function getAttendanceBadge(status) {
  const normalized = String(status || "").toLowerCase();
  if (normalized === "present") {
    return {
      label: "Present",
      pill: "bg-accent-soft text-light border-accent/25",
      leftBorder: "border-l-accent",
    };
  }
  if (normalized === "late") {
    return {
      label: "Late",
      pill: "bg-surface-2 text-light-muted border-light-muted/25",
      leftBorder: "border-l-light-muted",
    };
  }
  if (normalized === "holiday") {
    return {
      label: "Holiday",
      pill: "bg-surface-2 text-light-muted border-light/20",
      leftBorder: "border-l-light/20",
    };
  }
  return {
    label: normalized ? normalized.charAt(0).toUpperCase() + normalized.slice(1) : "Absent",
    pill: "bg-danger-soft text-danger border-danger/25",
    leftBorder: "border-l-danger",
  };
}

function getInvoiceBadge(status) {
  const normalized = String(status || "").toLowerCase();
  if (normalized === "paid") {
    return {
      label: "Paid",
      pill: "bg-accent-soft text-light border-accent/25",
      leftBorder: "border-l-accent",
    };
  }
  if (normalized === "cancelled") {
    return {
      label: "Cancelled",
      pill: "bg-surface-2 text-light-muted border-light/15",
      leftBorder: "border-l-light/25",
    };
  }
  if (normalized === "overdue") {
    return {
      label: "Overdue",
      pill: "bg-danger-soft text-danger border-danger/25",
      leftBorder: "border-l-danger",
    };
  }
  return {
    label: normalized === "partial" ? "Partial" : "Due",
    pill: "bg-surface-2 text-light-muted border-light-muted/25",
    leftBorder: "border-l-light-muted",
  };
}

export default function StudentPortalPage() {
  const router = useRouter();
  const [child,setChild] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("overview");
  useEffect(()=>{
    const tab=new URLSearchParams(window.location.search).get("tab");
    if(["fees","report-card","attendance","overview"].includes(tab)) setActiveTab(tab);
  },[]);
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
        const res = await fetch("/api/student/profile?student_id="+encodeURIComponent(child), {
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
  }, [router,child]);

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-deep p-4 sm:p-8">
        <div className="max-w-6xl mx-auto space-y-6">
          <div className="panel p-6 flex items-center justify-between">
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
              <div key={idx} className="panel p-4 space-y-2">
                <div className="h-3 w-20 skeleton" />
                <div className="h-7 w-16 skeleton" />
              </div>
            ))}
          </div>
          <div className="panel p-6 space-y-3">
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
      <div className="flex min-h-screen flex-col items-center justify-center bg-deep px-5 py-16 text-center text-light">
        <div className="max-w-xl">
          <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
            Student records
          </span>
          <h1 className="mt-3 text-[34px] font-extrabold leading-[1.05] tracking-[-0.03em] text-light sm:text-[48px]">
            Student record not found.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-light-muted sm:text-base">
            {errorMsg || "Unable to retrieve student correspondence details."}
          </p>
          <button
            onClick={handleSignOut}
            className="mt-7 inline-flex min-h-[48px] items-center justify-center rounded-md bg-light px-5 text-sm font-semibold text-deep hover:bg-light/90"
          >
            Sign out and return to login
          </button>
        </div>
      </div>
    );
  }

  if (!data.student && data.children?.length) return (
    <main className="min-h-screen bg-deep text-light p-6">
      <section className="panel p-6 max-w-md mx-auto space-y-4">
        <h1 className="text-xl font-bold">Choose a student</h1>
        <select className="field" aria-label="Student" defaultValue="" onChange={event=>{
          setLoading(true);setChild(event.target.value);
        }}>
          <option disabled value="">Select a child</option>
          {data.children.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <button onClick={handleSignOut}>Sign out</button>
      </section>
    </main>
  );
  const { student, attendance, invoices, payments = [], assessments } = data;
  const attendanceLabel = attendance.percentage == null ? "No attendance recorded" : attendance.percentage+"%";
  const institute = student.institute || {};
  const accentColor = institute.banner_color || "#21CF44";
  const crestInk = getContrastInk(accentColor);

  // Financial totals in paise (exclude cancelled invoices)
  const billableInvoices = invoices.filter((i) => i.status !== "cancelled");
  const totalBilledPaise = billableInvoices.reduce((acc, i) => acc + Number(i.amount_due || 0), 0);
  const totalPaidPaise = billableInvoices.reduce((acc, i) => {
    if (i.status === "paid" && (!i.amount_paid || i.amount_paid === 0)) {
      return acc + Number(i.amount_due || 0);
    }
    return acc + Number(i.amount_paid || 0);
  }, 0);
  const totalDuePaise = billableInvoices
    .filter((i) => i.status !== "paid")
    .reduce((acc, i) => acc + Math.max(0, Number(i.amount_due || 0) - Number(i.amount_paid || 0)), 0);
  const unpaidCount = billableInvoices.filter((i) => i.status !== "paid").length;

  // Assessment aggregate stats
  let totalMaxMarks = 0;
  let totalObtainedMarks = 0;
  let gradedCount = 0;
  assessments.forEach((res) => {
    if (res.assessment?.max_marks) {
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
    const matchedPayment = payments.find((p) => String(p.invoice_id) === String(inv.id));
    const isPaid = inv.status === "paid";
    const showReceipt = Boolean(matchedPayment) || isPaid;
    const paidAmount = matchedPayment
      ? Number(matchedPayment.amount || 0)
      : isPaid
      ? Number(inv.amount_paid || inv.amount_due || 0)
      : Number(inv.amount_paid || 0);

    setReceiptModalState({
      type: showReceipt && inv.status !== "cancelled" ? "receipt" : "invoice",
      data: {
        receipt_no: matchedPayment?.receipt_no || inv.invoice_no,
        payment_date: matchedPayment?.payment_date || inv.created_at || inv.due_date,
        amount: showReceipt ? paidAmount : Number(inv.amount_due || 0),
        payment_mode: matchedPayment?.payment_mode || (isPaid ? "recorded" : "pending"),
        reference_no: matchedPayment?.reference_no || null,
        notes: matchedPayment?.notes || null,
        student: {
          full_name: student.name,
          roll_no: student.roll_no,
          guardian_name: student.guardian_name || null,
          batch_names: student.batch_names || [],
          batches: { name: student.batch },
        },
        invoice: isPaid ? { ...inv, amount_paid: Math.max(paidAmount, Number(inv.amount_paid || 0)) } : inv,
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
    <div className="flex min-h-screen flex-col bg-deep text-light print-wrapper">
      <div className="sheet-scope mx-auto w-full max-w-6xl flex-1 sm:px-6 sm:py-6 print-wrapper">
        <div className="overflow-x-clip bg-surface-1 sm:rounded-[10px] sm:border sm:border-black/10 sm:shadow-modal sm:ring-1 sm:ring-white/15 print:border-0 print:bg-transparent print:shadow-none print:ring-0">
      {/* Official Institute Letterhead Header (Hidden in print; printable sheets render their own letterhead) */}
      <header className="no-print sticky top-0 z-30 bg-white">
        <div className="h-1 w-full" style={{ backgroundColor: accentColor }} />
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 border-b border-black/10 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            {data.children?.length>1 && <select className="bg-surface text-light" aria-label="Student" value={student.id}
              onChange={e=>{setLoading(true);setErrorMsg("");setReceiptModalState(null);setChild(e.target.value);}}>
              {data.children.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}
            </select>}
            {institute.logo_url ? (
              <img
                src={institute.logo_url}
                alt={`${institute.name || "Institute"} logo`}
                className="h-10 w-10 shrink-0 rounded-md border border-light/10 bg-white object-contain p-0.5"
              />
            ) : (
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-light/10 text-base font-extrabold"
                style={{ backgroundColor: accentColor, color: crestInk }}
                aria-hidden="true"
              >
                {institute.name?.[0]?.toUpperCase() || <School className="h-5 w-5" />}
              </div>
            )}

            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                {institute.name || "Student record"}
              </p>
              <h1 className="truncate text-[28px] font-extrabold leading-tight tracking-[-0.03em] text-light sm:text-[40px]">
                {student.name}
              </h1>
              <p className="tnum truncate text-xs text-light-muted">
                {student.batch}
                {student.roll_no ? ` · Roll #${student.roll_no}` : ""}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-md border border-light/10 bg-white px-3 text-xs font-semibold text-light hover:bg-surface-2"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Print</span>
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-md border border-light/10 bg-white px-3 text-xs font-semibold text-light hover:bg-surface-2"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>



      {/* Main Content */}
      <main
        id="main-content"
        tabIndex={-1}
        className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 flex-1 print-wrapper"
      >
        {data.monthlyReports?.length>0&&<section className="panel p-4">
          <h2 className="mb-3 text-xl font-bold">Monthly reports</h2>
          <p className="text-sm text-light-muted">Recorded results at month close. For subsequent corrections, check the live record.</p>
          {data.monthlyReports.map(report=><details className="mt-3 border-t border-light/10 pt-3" key={report.period}>
            <summary className="min-h-[44px] cursor-pointer font-bold">{report.period.slice(0,7)} · {report.sessions?report.present+"/"+report.sessions+" present ("+Math.round(100*report.present/report.sessions)+"%)":"No attendance recorded"}</summary>
            {report.scores.length===0&&<p>No recorded tests.</p>}
            {report.scores.map((item,i)=><p className="tnum py-1" key={i}>{item.subject} · {item.title} · {item.score}/{item.max}</p>)}
          </details>)}
        </section>}
        {/* Tabs: 2x2 on mobile, 4 across on desktop */}
        <div
          role="tablist"
          aria-label="Student record sections"
          onKeyDown={(e) => {
            const idx = tabs.findIndex((t) => t.id === activeTab);
            if (e.key === "ArrowRight") {
              e.preventDefault();
              setActiveTab(tabs[(idx + 1) % tabs.length].id);
            } else if (e.key === "ArrowLeft") {
              e.preventDefault();
              setActiveTab(tabs[(idx - 1 + tabs.length) % tabs.length].id);
            }
          }}
          className="no-print grid grid-cols-2 gap-1 rounded-[10px] border border-light/10 bg-surface-2 p-1 sm:grid-cols-4"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                tabIndex={isActive ? 0 : -1}
                onClick={() => setActiveTab(tab.id)}
                className={`flex min-h-[48px] items-center justify-center gap-2 rounded-md px-3 text-sm font-semibold ${
                  isActive
                    ? "bg-light text-deep"
                    : "text-light-muted hover:bg-surface-3 hover:text-light"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: OVERVIEW */}
        {activeTab === "overview" && (
          <div role="tabpanel" aria-label="Overview" className={`space-y-6 ${!receiptModalState ? "printable-area" : ""}`}>
            {/* Ledger strip: real numbers on hairlines */}
            <LedgerStrip
              className="border-light/10"
              items={[
                {
                  label: "Attendance",
                  value: attendanceLabel,
                  hint: `${attendance.present} of ${attendance.effective_sessions ?? attendance.total} sessions`,
                },
                {
                  label: "Days present",
                  value: attendance.present,
                  hint: `${attendance.absent ?? Math.max(0, (attendance.effective_sessions ?? attendance.total) - attendance.present)} absent`,
                },
                {
                  label: "Latest test score",
                  value:
                    assessments.length > 0
                      ? `${assessments[0]?.marks_obtained ?? 0}/${assessments[0]?.assessment?.max_marks || 100}`
                      : "-",
                  hint: assessments[0]?.assessment?.title || "No test yet",
                },
                {
                  label: "Fees due",
                  value: formatCurrency(totalDuePaise),
                  tone: totalDuePaise > 0 ? "danger" : undefined,
                  hint:
                    totalDuePaise === 0
                      ? "All invoices settled"
                      : `${unpaidCount} pending ${unpaidCount === 1 ? "invoice" : "invoices"}`,
                },
              ]}
            />

            {/* Two-Column Overview Correspondence Summaries */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Recent Attendance Snapshot */}
              <section className="border-t border-light/10 pt-5 space-y-4">
                <div className="flex items-center justify-between border-b border-light/10 pb-3">
                  <div>
                    <h2 className="text-[22px] font-extrabold tracking-[-0.02em] text-light">Recent Attendance</h2>
                    <p className="text-xs text-light-muted">Latest logged classroom sessions</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("attendance")}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-light hover:underline min-h-[44px] px-2"
                  >
                    <span>Full Log</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {attendance.recentSessions.length === 0 ? (
                  <p className="text-xs text-light-muted py-6 text-center">
                    No attendance sessions logged yet.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {attendance.recentSessions.slice(0, 4).map((rec, i) => {
                      const badge = getAttendanceBadge(rec.status);
                      return (
                        <div
                          key={rec.id || i}
                          className={`bg-surface-2 border border-light/10 border-l-[3px] ${badge.leftBorder} rounded-md px-3.5 py-2.5 flex items-center justify-between gap-3`}
                        >
                          <div>
                            <div className="text-xs font-semibold text-light tnum">
                              {rec.session?.date || rec.date
                                ? formatDate(rec.session?.date || rec.date)
                                : "Recent Session"}
                            </div>
                            {rec.session?.holiday_title || rec.holiday_title ? (
                              <div className="text-[11px] text-light-muted">
                                {rec.session?.holiday_title || rec.holiday_title}
                              </div>
                            ) : null}
                          </div>
                          <span
                            className={`px-2.5 py-0.5 rounded-md border text-[11px] font-semibold ${badge.pill}`}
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
              <section className="border-t border-light/10 pt-5 space-y-4">
                <div className="flex items-center justify-between border-b border-light/10 pb-3">
                  <div>
                    <h2 className="text-[22px] font-extrabold tracking-[-0.02em] text-light">
                      Academic &amp; Fee Summary
                    </h2>
                    <p className="text-xs text-light-muted">Latest test and ledger standing</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("report-card")}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-light hover:underline min-h-[44px] px-2"
                  >
                    <span>Report Card</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-3">
                  {/* Latest Fee Standing */}
                  <div className="bg-surface-2 border border-light/10 rounded-md p-3.5 flex items-center justify-between gap-3">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-light-muted block">
                        Fee Account Standing
                      </span>
                      <span className="text-sm font-semibold text-light tnum block mt-0.5">
                        {totalDuePaise === 0
                          ? `Paid ${formatCurrency(totalPaidPaise)} in full`
                          : `${formatCurrency(totalDuePaise)} balance pending`}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab("fees")}
                      className="inline-flex items-center justify-center px-3 min-h-[44px] rounded-md border border-light/10 bg-surface-1 hover:bg-surface-2 text-xs font-semibold text-light shrink-0"
                    >
                      Receipts
                    </button>
                  </div>

                  {/* Latest Assessment */}
                  {assessments.length > 0 ? (
                    <div className="bg-surface-2 border border-light/10 rounded-md p-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-light-muted block">
                          Latest Assessment
                        </span>
                        <span className="text-sm font-semibold text-light block truncate mt-0.5">
                          {assessments[0]?.assessment?.title || "Test"}
                        </span>
                        <span className="text-[11px] text-light-muted tnum block">
                          {assessments[0]?.assessment?.date
                            ? formatDate(assessments[0].assessment.date)
                            : "Recorded"}
                        </span>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-base font-bold tnum text-light">
                          {assessments[0]?.marks_obtained ?? 0} /{" "}
                          {assessments[0]?.assessment?.max_marks || 100}
                        </div>
                        <div className="text-[11px] font-semibold text-light tnum">
                          {Math.round(
                            ((Number(assessments[0]?.marks_obtained) || 0) /
                              (Number(assessments[0]?.assessment?.max_marks) || 100)) *
                              100
                          )}
                          %
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-surface-2 border border-light/10 rounded-md p-4 text-xs text-light-muted text-center">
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
          <section role="tabpanel" aria-label="Attendance" className={`border-t border-light/10 pt-5 sm:pt-6 space-y-5 ${!receiptModalState ? "printable-area" : ""}`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-light/10 pb-4">
              <div>
                <h2 className="text-[26px] font-extrabold tracking-[-0.02em] text-light">
                  Classroom Attendance Ledger
                </h2>
                <p className="text-xs text-light-muted mt-0.5 tnum">
                  {attendance.present} present across {attendance.effective_sessions ?? attendance.total} recorded sessions (
                  {attendanceLabel} overall)
                </p>
              </div>
              <span className="inline-flex items-center self-start sm:self-auto px-3 py-1 rounded border border-accent/25 bg-accent-soft text-light text-xs font-semibold tnum">
                {attendanceLabel}
              </span>
            </div>

            {attendance.recentSessions.length === 0 ? (
              <div className="py-12 text-center text-sm text-light-muted">
                No attendance records logged for this student yet.
              </div>
            ) : (
              <>
                {/* Desktop Hairline Table */}
                <div className="hidden sm:block border border-light/10 rounded-md overflow-hidden">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-surface-2 border-b border-light/10 text-light-muted uppercase tracking-wider text-[11px]">
                      <tr>
                        <th className="py-2.5 px-4 font-semibold">Session Date</th>
                        <th className="py-2.5 px-4 font-semibold">Notes</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light/10">
                      {attendance.recentSessions.map((rec, i) => {
                        const badge = getAttendanceBadge(rec.status);
                        return (
                          <tr key={rec.id || i} className="hover:bg-surface-2/60">
                            <td className="py-3 px-4 font-medium text-light tnum">
                              {rec.session?.date || rec.date
                                ? formatDate(rec.session?.date || rec.date)
                                : "Recent Session"}
                            </td>
                            <td className="py-3 px-4 text-light-muted">
                              {rec.session?.holiday_title || rec.holiday_title || "Regular session"}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <span
                                className={`inline-block px-2.5 py-0.5 rounded-md border text-[11px] font-semibold ${badge.pill}`}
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
                        className={`bg-surface-2 border border-light/10 border-l-[3px] ${badge.leftBorder} rounded-md p-3.5 flex items-center justify-between gap-3`}
                      >
                        <div>
                          <div className="text-sm font-semibold text-light tnum">
                            {rec.session?.date || rec.date
                              ? formatDate(rec.session?.date || rec.date)
                              : "Recent Session"}
                          </div>
                          <div className="text-xs text-light-muted mt-0.5">
                            {rec.session?.holiday_title || rec.holiday_title || "Regular session"}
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
          <div role="tabpanel" aria-label="Report Card" className="space-y-4 print-wrapper">
            {/* Screen Print Action Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 panel p-4 no-print">
              <div>
                <h2 className="text-[22px] font-extrabold tracking-[-0.02em] text-light">
                  Official Academic Report Card
                </h2>
                <p className="text-xs text-light-muted">
                  Print-isolated A4 correspondence sheet with attendance and assessment scores.
                </p>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-lg btn-solid text-xs font-semibold shrink-0"
              >
                <Printer className="w-4 h-4" />
                <span>Print / Save PDF</span>
              </button>
            </div>

            {/* Printable Report Card Document */}
            <article
              className={`panel p-5 sm:p-9 text-light ${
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
                      alt={`${institute.name || "Institute"} logo`}
                      className="h-14 w-auto max-w-[96px] object-contain rounded border border-light/10 p-1 bg-deep"
                    />
                  ) : (
                    <div
                      className="h-14 w-14 rounded-md flex items-center justify-center font-extrabold tracking-[-0.02em] text-2xl shrink-0 border border-light/10"
                      style={{ backgroundColor: accentColor, color: crestInk }}
                    >
                      {institute.name?.[0]?.toUpperCase() || "I"}
                    </div>
                  )}
                  <div>
                    <h3 className="text-2xl font-extrabold tracking-[-0.02em] text-light">
                      {institute.name || "Educational Institute"}
                    </h3>
                    <p className="text-xs text-light-muted mt-0.5">
                      Academic Progress &amp; Assessment Statement
                    </p>
                    {institute.contact_phone && (
                      <p className="text-xs text-light-muted tnum mt-0.5">
                        Contact: {institute.contact_phone}
                      </p>
                    )}
                  </div>
                </div>

                <div className="sm:text-right shrink-0">
                  <span
                    className="inline-block px-2.5 py-1 border border-l-[3px] tnum text-[11px] font-semibold uppercase tracking-wider rounded bg-surface-2 text-light"
                    style={{ borderColor: accentColor }}
                  >
                    Progress Report Card
                  </span>
                  <div className="text-xs text-light-muted tnum mt-1.5">
                    Issued: {formatDate(new Date())}
                  </div>
                </div>
              </div>

              {/* Student Particulars Folio */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-surface-2 p-4 rounded-md border border-light/10 mb-6 text-xs print-keep">
                <div>
                  <span className="text-light-subtle block font-semibold uppercase tracking-wider text-[11px]">
                    Student Name
                  </span>
                  <span className="text-base font-extrabold tracking-[-0.02em] text-light block mt-0.5">
                    {student.name}
                  </span>
                </div>
                <div>
                  <span className="text-light-subtle block font-semibold uppercase tracking-wider text-[11px]">
                    Batch &amp; Roll No
                  </span>
                  <span className="text-sm font-medium text-light tnum block mt-0.5">
                    {student.batch_names?.length > 0 ? student.batch_names.join(", ") : student.batch}
                    {student.roll_no ? ` · #${student.roll_no}` : ""}
                  </span>
                </div>
                <div>
                  <span className="text-light-subtle block font-semibold uppercase tracking-wider text-[11px]">
                    Academic Session
                  </span>
                  <span className="text-sm tnum text-light block mt-0.5">
                    {student.academic_year || "Active Term"}
                  </span>
                </div>
              </div>

              {/* Aggregate Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6 print-keep">
                <div className="p-4 bg-surface-2 border border-light/10 border-l-[3px] border-l-accent rounded-md flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-semibold text-light uppercase tracking-wider block">
                      Attendance Record
                    </span>
                    <span className="text-xs text-light-muted mt-0.5 block tnum">
                      {attendance.present} present of {attendance.effective_sessions ?? attendance.total} logged sessions
                    </span>
                  </div>
                  <div className="text-3xl font-bold text-light tnum">
                    {attendanceLabel}
                  </div>
                </div>

                <div className="p-4 bg-surface-2 border border-light/10 border-l-[3px] border-l-light rounded-md flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-semibold text-light uppercase tracking-wider block">
                      Aggregate Score
                    </span>
                    <span className="text-xs text-light-muted mt-0.5 block tnum">
                      {gradedCount > 0
                        ? `${totalObtainedMarks} / ${totalMaxMarks} marks across ${gradedCount} ${
                            gradedCount === 1 ? "test" : "tests"
                          }`
                        : "Awaiting graded evaluations"}
                    </span>
                  </div>
                  <div className="text-3xl font-bold text-light tnum">
                    {gradedCount > 0 ? `${overallScorePct}%` : "-"}
                  </div>
                </div>
              </div>

              {/* Assessment Score Ledger */}
              <div className="mb-8">
                <h4 className="text-xs font-semibold text-light uppercase tracking-wider mb-2.5">
                  Examination &amp; Test Ledger
                </h4>

                {assessments.length === 0 ? (
                  <div className="py-8 text-center text-xs text-light-muted border border-light/10 rounded-md bg-deep">
                    No examination scorecards recorded yet.
                  </div>
                ) : (
                  <>
                    {/* Desktop & Print Table */}
                    <table className="hidden sm:table print:table w-full text-xs text-left border border-light/10 rounded-md overflow-hidden">
                      <thead className="bg-surface-2 text-light-muted uppercase text-[11px] font-semibold border-b border-light/10">
                        <tr>
                          <th className="py-2.5 px-3">Date</th>
                          <th className="py-2.5 px-3">Assessment Title</th>
                          <th className="py-2.5 px-3 text-right">Max Marks</th>
                          <th className="py-2.5 px-3 text-right">Obtained</th>
                          <th className="py-2.5 px-3 text-right">Score</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-light/10">
                        {assessments.map((res) => {
                          const max = Number(res.assessment?.max_marks || 100);
                          const obtained = Number(res.marks_obtained || 0);
                          const pct = max > 0 ? Math.round((obtained / max) * 100) : 0;

                          return (
                            <tr key={res.id} className="print-keep">
                              <td className="py-2.5 px-3 text-light-muted tnum">
                                {res.assessment?.date
                                  ? formatDate(res.assessment.date)
                                  : "-"}
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-light">
                                {res.assessment?.title || "Assessment"}
                                {res.remarks && (
                                  <span className="block font-normal text-[11px] text-light-muted mt-0.5">
                                    Note: {res.remarks}
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right tnum text-light-muted">{max}</td>
                              <td className="py-2.5 px-3 text-right tnum font-bold text-light">
                                {obtained}
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                <span className="px-2 py-0.5 rounded-md tnum font-semibold text-[11px] bg-surface-2 border border-light/10 text-light">
                                  {pct}%
                                </span>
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
                        const accentClass = pct >= 75 ? "border-l-accent" : "border-l-light-muted";

                        return (
                          <div
                            key={res.id}
                            className={`bg-surface-2 border border-light/10 border-l-[3px] ${accentClass} rounded-md p-3.5 space-y-1.5`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <div className="text-sm font-semibold text-light">
                                  {res.assessment?.title || "Assessment"}
                                </div>
                                <div className="text-xs text-light-muted tnum">
                                  {res.assessment?.date
                                    ? formatDate(res.assessment.date)
                                    : "Completed"}
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <div className="tnum font-bold text-sm text-light">
                                  {obtained} / {max}
                                </div>
                                <div className="text-xs font-semibold text-light tnum">
                                  {pct}%
                                </div>
                              </div>
                            </div>
                            {res.remarks && (
                              <p className="text-xs text-light-muted  border-t border-light/10 pt-1.5">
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
              <div className="border-t border-light/10 pt-6 grid grid-cols-1 sm:grid-cols-2 gap-8 text-xs text-light-muted print-keep">
                <div className="border-l-2 border-accent pl-4 py-0.5">
                  <span className="font-semibold text-light uppercase tracking-wider text-[11px] block mb-1.5">
                    Faculty Margin Note
                  </span>
                  <p className="text-sm font-medium text-light leading-relaxed">
                    {recordedRemarks.length > 0
                      ? recordedRemarks.map((r) => r.remarks.trim()).join(" ")
                      : gradedCount === 0
                      ? "Assessment evaluations for the current term will appear here once graded by faculty."
                      : attendance.percentage == null ? "No attendance recorded." : attendance.percentage >= 85 && overallScorePct >= 75
                      ? "Demonstrates consistent classroom attendance and strong conceptual mastery across assessments."
                      : attendance.percentage < 75
                      ? "Attendance is below the recommended threshold. Regular class participation is advised to support examination readiness."
                      : "Steady academic progress. Continued revision and regular practice assessments will strengthen performance."}
                  </p>
                </div>
                <div className="flex flex-col justify-end items-start sm:items-end">
                  <div className="border-t border-light/20 pt-2 min-w-[180px] text-center font-medium text-light">
                    Authorized Signatory / Faculty
                  </div>
                </div>
              </div>
            </article>
          </div>
        )}

        {/* TAB 4: FEE RECEIPTS (Gusto Callout + Attio Mobile Cards + Printable Modal) */}
        {activeTab === "fees" && (
          <div role="tabpanel" aria-label="Fee Receipts" className={`space-y-5 ${!receiptModalState ? "printable-area" : ""}`}>
            {/* Gusto-Inspired Bold Amount Paid / Balance Due Callout */}
            <section className="panel p-5 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-light/10 pb-4 mb-5">
                <div>
                  <h2 className="text-[26px] font-extrabold tracking-[-0.02em] text-light">
                    Tuition Invoices &amp; Fee Ledger
                  </h2>
                  <p className="text-xs text-light-muted mt-0.5">
                    Itemized correspondence ledger with printable official receipts.
                  </p>
                </div>
                {totalDuePaise === 0 ? (
                  <span className="inline-flex items-center gap-1.5 self-start sm:self-auto px-3 py-1 rounded bg-accent-soft border border-accent/25 text-light text-xs font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Account Settled</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center self-start sm:self-auto px-3 py-1 rounded bg-surface-2 border border-light-muted/25 text-light-muted text-xs font-semibold tnum">
                    {unpaidCount} Pending {unpaidCount === 1 ? "Installment" : "Installments"}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-deep border border-light/10 border-l-[3px] border-l-accent rounded-md p-4">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-light-muted block">
                    Amount Paid
                  </span>
                  <div className="text-[32px] font-extrabold sm:text-[40px] text-light tnum mt-1">
                    {formatCurrency(totalPaidPaise)}
                  </div>
                  <span className="text-xs text-light-muted block mt-1">
                    Credited toward tuition ledger
                  </span>
                </div>

                <div
                  className={`bg-deep border border-light/10 border-l-[3px] ${
                    totalDuePaise > 0 ? "border-l-danger" : "border-l-light/20"
                  } rounded-md p-4`}
                >
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-light-muted block">
                    Balance Due
                  </span>
                  <div
                    className={`text-[32px] font-extrabold sm:text-[40px] tnum mt-1 ${
                      totalDuePaise > 0 ? "text-danger" : "text-light"
                    }`}
                  >
                    {formatCurrency(totalDuePaise)}
                  </div>
                  <span className="text-xs text-light-muted block mt-1">
                    {totalDuePaise > 0
                      ? institute.contact_phone
                        ? `Pay via office (${institute.contact_phone})`
                        : "Contact institute office to settle"
                      : "Zero pending balance"}
                  </span>
                </div>

                <div className="bg-deep border border-light/10 rounded-md p-4">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-light-muted block">
                    Total Billed
                  </span>
                  <div className="text-[32px] font-extrabold sm:text-[40px] text-light tnum mt-1">
                    {formatCurrency(totalBilledPaise)}
                  </div>
                  <span className="text-xs text-light-muted block mt-1 tnum">
                    Across {billableInvoices.length} {billableInvoices.length === 1 ? "invoice" : "invoices"}
                  </span>
                </div>
              </div>
            </section>

            {/* Invoices & Receipts List */}
            <section className="border-t border-light/10 pt-5 sm:pt-6 space-y-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-light-muted">
                Issued Invoices &amp; Receipts
              </h3>

              {invoices.length === 0 ? (
                <div className="py-10 text-center text-sm text-light-muted">
                  No fee invoices have been issued for this student yet.
                </div>
              ) : (
                <>
                  {/* Desktop Hairline Table */}
                  <div className="hidden sm:block border border-light/10 rounded-md overflow-hidden">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-surface-2 border-b border-light/10 text-light-muted uppercase tracking-wider text-[11px]">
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
                      <tbody className="divide-y divide-light/10">
                        {invoices.map((inv) => {
                          const total = Number(inv.amount_due || 0);
                          const paid =
                            inv.status === "paid" && !inv.amount_paid
                              ? total
                              : Number(inv.amount_paid || 0);
                          const balance = Math.max(0, total - paid);
                          const badge = getInvoiceBadge(inv.status);

                          return (
                            <tr key={inv.id} className="hover:bg-surface-2/60">
                              <td className="py-3 px-4 tnum text-light-muted tnum">
                                {inv.invoice_no}
                              </td>
                              <td className="py-3 px-4 font-semibold text-light">{inv.title}</td>
                              <td className="py-3 px-4 text-light-muted tnum">
                                {formatDate(inv.due_date)}
                              </td>
                              <td className="py-3 px-4 text-right font-semibold text-light tnum">
                                {formatCurrency(total)}
                              </td>
                              <td className="py-3 px-4 text-right font-semibold text-light tnum">
                                {formatCurrency(balance)}
                              </td>
                              <td className="py-3 px-4">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-semibold ${badge.pill}`}
                                >
                                  {badge.label}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right">
                                <button
                                  type="button"
                                  onClick={() => openReceiptPreview(inv)}
                                  className="inline-flex items-center gap-1.5 px-3 min-h-[44px] rounded border border-light/10 bg-deep hover:bg-surface-2 text-light text-xs font-semibold"
                                >
                                  <Printer className="w-3.5 h-3.5 text-light-muted" />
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
                          className={`bg-deep border border-light/10 border-l-[3px] ${badge.leftBorder} rounded-md p-4 space-y-3`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-light">{inv.title}</div>
                              <div className="text-xs tnum text-light-muted mt-0.5 tnum">
                                #{inv.invoice_no} · Due {formatDate(inv.due_date)}
                              </div>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold shrink-0 ${badge.pill}`}
                            >
                              {badge.label}
                            </span>
                          </div>

                          <div className="flex items-center justify-between pt-2 border-t border-light/10 text-xs">
                            <div>
                              <span className="text-light-muted block">Total Billed</span>
                              <span className="font-bold text-light text-sm tnum">
                                {formatCurrency(total)}
                              </span>
                            </div>
                            <div className="text-right">
                              <span className="text-light-muted block">Balance Due</span>
                              <span
                                className={`font-bold text-sm tnum ${
                                  balance > 0 ? "text-danger" : "text-light"
                                }`}
                              >
                                {formatCurrency(balance)}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => openReceiptPreview(inv)}
                            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-md border border-light/10 bg-surface-1 hover:bg-surface-2 text-light text-xs font-semibold"
                          >
                            <Printer className="w-4 h-4 text-light-muted" />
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
        </div>
      </div>

      {/* Quiet Institute-Scoped Footer */}
      <footer className="py-5 text-center text-xs text-light-muted no-print">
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
