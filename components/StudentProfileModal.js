"use client";
import { useState, useEffect } from "react";
import { formatCurrency, formatDate } from "@/lib/utils";
import { User, Receipt, X, MessageCircle, CheckCircle2, AlertCircle, Clock } from "lucide-react";
import useDialogKeys from "@/components/ui/useDialogKeys";

const TEMPLATE_LABELS = {
  attendance_absent: "Absent alert",
  attendance_present: "Present alert",
  attendance_summary: "Attendance summary",
  marks_update: "Marks update",
  fee_reminder: "Fee reminder",
  fee_paid: "Fee receipt",
  test_message: "Announcement",
  broadcast: "Broadcast",
};

export default function StudentProfileModal({ isOpen, onClose, student }) {
  const [activeSubTab, setActiveSubTab] = useState("overview");
  const [invoices, setInvoices] = useState([]);
  const [waLogs, setWaLogs] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!student || !isOpen) {
      setInvoices([]);
      setWaLogs([]);
      setActiveSubTab("overview");
      return undefined;
    }

    let active = true;
    setInvoices([]);
    setWaLogs([]);
    setActiveSubTab("overview");

    async function fetchStudentHistory() {
      setLoading(true);
      try {
        const [invRes, waRes] = await Promise.all([
          fetch(`/api/fees/invoices?student_id=${student.id}`),
          fetch(`/api/messages/history?student_id=${student.id}&limit=10`),
        ]);
        const [invJson, waJson] = await Promise.all([
          invRes.json().catch(() => ({})),
          waRes.json().catch(() => ({})),
        ]);
        if (!active) return;
        if (invJson.data) setInvoices(invJson.data);
        if (waJson.data) setWaLogs(waJson.data);
      } catch (err) {
        console.error(err);
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchStudentHistory();
    return () => {
      active = false;
    };
  }, [student, isOpen]);

  useDialogKeys(isOpen, onClose);

  if (!isOpen || !student) return null;

  let totalDue = 0;
  let totalPaid = 0;
  invoices.forEach((inv) => {
    if (inv.status === "cancelled") return;
    totalDue += Number(inv.amount_due || 0);
    totalPaid += Number(inv.amount_paid || 0);
  });
  const balanceRemaining = Math.max(0, totalDue - totalPaid);
  const batchLabel =
    Array.isArray(student.batch_names) && student.batch_names.length > 0
      ? student.batch_names.join(", ")
      : student.batches?.name || "General Batch";

  return (
    <div
      className="fixed inset-0 z-50 bg-deep/80 flex items-center justify-center p-4 modal-fade"
      role="dialog"
      aria-modal="true"
      aria-label="Student Profile Dossier"
    >
      <div className="w-full rounded-[10px] border border-light/15 bg-surface-1 max-w-3xl overflow-hidden shadow-modal flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-light/10 bg-deep">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-md bg-accent-soft border border-accent/20 text-light flex items-center justify-center font-extrabold tracking-[-0.02em] font-medium text-lg">
              {student.full_name?.charAt(0) || "S"}
            </div>
            <div>
              <h3 className="text-[22px] font-extrabold tracking-[-0.02em] text-light">{student.full_name}</h3>
              <p className="text-xs text-light-muted tnum">
                {batchLabel}
                {student.roll_no ? ` · Roll #${student.roll_no}` : ""}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close student dossier"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-md text-light-muted hover:text-light hover:bg-surface-2"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex border-b border-light/10 px-5 gap-6 bg-deep text-xs">
          {[
            { id: "overview", label: "Student Details", icon: User },
            { id: "fees", label: `Fees Ledger (${invoices.length})`, icon: Receipt },
          ].map((tab) => {
            const TabIcon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveSubTab(tab.id)}
                className={`flex items-center gap-1.5 py-3 border-b-2 font-semibold  tnum ${
                  activeSubTab === tab.id
                    ? "border-accent text-light"
                    : "border-transparent text-light-muted hover:text-light"
                }`}
              >
                <TabIcon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="p-6 overflow-y-auto space-y-6 flex-1 text-sm">
          {activeSubTab === "overview" && (
            <div className="space-y-5 fade-in">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-deep p-4 rounded-md border border-light/10 text-xs">
                <div>
                  <span className="text-light-subtle block">Guardian Phone (WhatsApp)</span>
                  <div className="flex flex-wrap items-center gap-2 mt-0.5">
                    <span className="text-light tnum font-medium">
                      {student.guardian_phone || "-"}
                    </span>
                    {student.whatsapp_opted_out && (
                      <span
                        title="Parent replied STOP on WhatsApp. Ask them to reply START to resume alerts."
                        className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30"
                      >
                        WA Paused (STOP)
                      </span>
                    )}
                  </div>
                </div>
                <div>
                  <span className="text-light-subtle block">Guardian Name</span>
                  <span className="text-light font-medium block mt-0.5">
                    {student.guardian_name || "-"}
                  </span>
                </div>
                <div>
                  <span className="text-light-subtle block">Enrollment Date</span>
                  <span className="text-light font-medium tnum block mt-0.5">
                    {formatDate(student.enrollment_date)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-4 bg-deep border border-light/10 rounded-md">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-light-muted block">
                    Total Invoiced
                  </span>
                  <span className="text-lg font-bold tnum text-light mt-0.5 block">
                    {formatCurrency(totalDue)}
                  </span>
                </div>
                <div className="p-4 bg-deep border border-light/10 border-l-[3px] border-l-accent rounded-md">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-light-muted block">
                    Paid to Date
                  </span>
                  <span className="text-lg font-bold tnum text-light mt-0.5 block">
                    {formatCurrency(totalPaid)}
                  </span>
                </div>
                <div className="p-4 bg-deep border border-light/10 border-l-[3px] border-l-light-muted rounded-md">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-light-muted block">
                    Balance Pending
                  </span>
                  <span className="text-lg font-bold tnum text-light-muted mt-0.5 block">
                    {formatCurrency(balanceRemaining)}
                  </span>
                </div>
              </div>

              {/* Inline Per-Student WhatsApp Delivery Timeline */}
              <div className="bg-deep border border-light/10 rounded-md p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-light-muted flex items-center gap-1.5">
                    <MessageCircle className="w-3.5 h-3.5 text-accent" />
                    <span>Recent WhatsApp Delivery</span>
                  </h4>
                  <span className="text-[11px] text-light-subtle tnum">
                    Last {waLogs.length} message{waLogs.length === 1 ? "" : "s"}
                  </span>
                </div>

                {loading && waLogs.length === 0 ? (
                  <p className="text-xs text-light-subtle py-2">Loading delivery log...</p>
                ) : waLogs.length === 0 ? (
                  <p className="text-xs text-light-subtle py-2">
                    No WhatsApp messages logged for this student yet.
                  </p>
                ) : (
                  <div className="divide-y divide-light/10">
                    {waLogs.map((log) => {
                      const isSent = log.status === "sent";
                      const isFailed = log.status === "failed";
                      const StatusIcon = isSent ? CheckCircle2 : isFailed ? AlertCircle : Clock;
                      return (
                        <div
                          key={log.id}
                          className="py-2.5 flex items-start justify-between gap-3 text-xs"
                        >
                          <div className="flex items-start gap-2 min-w-0">
                            <StatusIcon
                              className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                                isSent
                                  ? "text-accent"
                                  : isFailed
                                  ? "text-danger"
                                  : "text-light-muted"
                              }`}
                            />
                            <div className="min-w-0">
                              <p className="text-light font-medium truncate">
                                {TEMPLATE_LABELS[log.template_key] || log.template_key}
                              </p>
                              <p className="text-[11px] text-light-subtle tnum">
                                {log.sent_at
                                  ? new Date(log.sent_at).toLocaleString("en-IN", {
                                      day: "2-digit",
                                      month: "short",
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    })
                                  : "Queued"}
                                {log.phone ? ` · ${log.phone}` : ""}
                              </p>
                              {isFailed && log.error_message && (
                                <p className="text-[11px] text-danger mt-0.5 break-words">
                                  {log.error_message}
                                </p>
                              )}
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border uppercase shrink-0 ${
                              isSent
                                ? "bg-accent/10 border-accent/30 text-accent"
                                : isFailed
                                ? "bg-danger-soft border-danger/30 text-danger"
                                : "bg-surface-2 border-light/15 text-light-muted"
                            }`}
                          >
                            {log.status}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeSubTab === "fees" && (
            <div className="space-y-4 fade-in">
              <div className="overflow-x-auto rounded-md border border-light/10 text-xs">
                <table className="w-full min-w-[500px] text-left">
                  <thead className="bg-surface-2 text-light-muted text-[11px] uppercase tracking-wider font-semibold border-b border-light/10">
                    <tr>
                      <th className="py-2.5 px-3">Invoice #</th>
                      <th className="py-2.5 px-3">Description</th>
                      <th className="py-2.5 px-3 text-right">Amount Due</th>
                      <th className="py-2.5 px-3 text-right">Paid</th>
                      <th className="py-2.5 px-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light/10">
                    {loading ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-light-muted">
                          Loading student invoices...
                        </td>
                      </tr>
                    ) : invoices.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-light-muted">
                          No invoices issued for this student yet.
                        </td>
                      </tr>
                    ) : (
                      invoices.map((inv) => (
                        <tr key={inv.id} className="hover:bg-surface-2">
                          <td className="py-2.5 px-3 tnum font-semibold text-light">
                            {inv.invoice_no}
                          </td>
                          <td className="py-2.5 px-3 text-light">{inv.title}</td>
                          <td className="py-2.5 px-3 text-right tnum text-light-muted">
                            {formatCurrency(inv.amount_due)}
                          </td>
                          <td className="py-2.5 px-3 text-right tnum font-semibold text-light">
                            {formatCurrency(inv.amount_paid)}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase ${
                                inv.status === "paid"
                                  ? "bg-accent-soft text-light"
                                  : "bg-surface-2 text-light-muted"
                              }`}
                            >
                              {inv.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
