"use client";
import { useState, useEffect } from "react";
import { formatCurrency, formatDate } from "@/lib/utils";
import { User, Receipt, X } from "lucide-react";
import useDialogKeys from "@/components/ui/useDialogKeys";

export default function StudentProfileModal({ isOpen, onClose, student }) {
  const [activeSubTab, setActiveSubTab] = useState("overview");
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!student || !isOpen) return;

    async function fetchStudentHistory() {
      setLoading(true);
      try {
        const invRes = await fetch(`/api/fees/invoices?student_id=${student.id}`);
        const invJson = await invRes.json();
        if (invJson.data) setInvoices(invJson.data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }

    fetchStudentHistory();
  }, [student, isOpen]);

  useDialogKeys(isOpen, onClose);

  if (!isOpen || !student) return null;

  let totalDue = 0;
  let totalPaid = 0;
  invoices.forEach((inv) => {
    totalDue += Number(inv.amount_due || 0);
    totalPaid += Number(inv.amount_paid || 0);
  });
  const balanceRemaining = Math.max(0, totalDue - totalPaid);

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4 modal-fade"
      role="dialog"
      aria-modal="true"
      aria-label="Student Profile Dossier"
    >
      <div className="panel-strong w-full max-w-3xl overflow-hidden shadow-sheet-lg flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-rule bg-paper">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-md bg-stamp-soft border border-stamp/20 text-stamp-ink flex items-center justify-center font-serif font-medium text-lg">
              {student.full_name?.charAt(0) || "S"}
            </div>
            <div>
              <h3 className="font-serif font-medium text-lg text-ink">{student.full_name}</h3>
              <p className="text-xs text-ink-muted tnum">
                {student.batches?.name || "General Batch"}
                {student.roll_no ? ` · Roll #${student.roll_no}` : ""}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close student dossier"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-md text-ink-muted hover:text-ink hover:bg-well"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex border-b border-rule px-5 gap-6 bg-paper text-xs">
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
                    ? "border-stamp text-stamp-ink"
                    : "border-transparent text-ink-muted hover:text-ink"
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
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-paper p-4 rounded-md border border-rule text-xs">
                <div>
                  <span className="text-ink-subtle block">Guardian Phone (WhatsApp)</span>
                  <span className="text-ink font-mono font-medium tnum block mt-0.5">
                    {student.guardian_phone}
                  </span>
                </div>
                <div>
                  <span className="text-ink-subtle block">Guardian Name</span>
                  <span className="text-ink font-medium block mt-0.5">
                    {student.guardian_name || "-"}
                  </span>
                </div>
                <div>
                  <span className="text-ink-subtle block">Enrollment Date</span>
                  <span className="text-ink font-medium tnum block mt-0.5">
                    {formatDate(student.enrollment_date)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-4 bg-paper border border-rule rounded-md">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted block">
                    Total Invoiced
                  </span>
                  <span className="text-lg font-bold tnum text-ink mt-0.5 block">
                    {formatCurrency(totalDue)}
                  </span>
                </div>
                <div className="p-4 bg-paper border border-rule border-l-[3px] border-l-stamp rounded-md">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted block">
                    Paid to Date
                  </span>
                  <span className="text-lg font-bold tnum text-stamp-ink mt-0.5 block">
                    {formatCurrency(totalPaid)}
                  </span>
                </div>
                <div className="p-4 bg-paper border border-rule border-l-[3px] border-l-ochre rounded-md">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted block">
                    Balance Pending
                  </span>
                  <span className="text-lg font-bold tnum text-ochre-ink mt-0.5 block">
                    {formatCurrency(balanceRemaining)}
                  </span>
                </div>
              </div>
            </div>
          )}

          {activeSubTab === "fees" && (
            <div className="space-y-4 fade-in">
              <div className="border border-rule rounded-md overflow-hidden text-xs">
                <table className="w-full text-left">
                  <thead className="bg-well text-ink-muted text-[11px] uppercase tracking-wider font-semibold border-b border-rule">
                    <tr>
                      <th className="py-2.5 px-3">Invoice #</th>
                      <th className="py-2.5 px-3">Description</th>
                      <th className="py-2.5 px-3 text-right">Amount Due</th>
                      <th className="py-2.5 px-3 text-right">Paid</th>
                      <th className="py-2.5 px-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule">
                    {loading ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-ink-muted">
                          Loading student invoices...
                        </td>
                      </tr>
                    ) : invoices.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-ink-muted">
                          No invoices issued for this student yet.
                        </td>
                      </tr>
                    ) : (
                      invoices.map((inv) => (
                        <tr key={inv.id} className="hover:bg-paper">
                          <td className="py-2.5 px-3 font-mono font-semibold text-ink">
                            {inv.invoice_no}
                          </td>
                          <td className="py-2.5 px-3 text-ink">{inv.title}</td>
                          <td className="py-2.5 px-3 text-right tnum text-ink-muted">
                            {formatCurrency(inv.amount_due)}
                          </td>
                          <td className="py-2.5 px-3 text-right tnum font-semibold text-stamp-ink">
                            {formatCurrency(inv.amount_paid)}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase ${
                                inv.status === "paid"
                                  ? "bg-stamp-soft text-stamp-ink"
                                  : "bg-ochre-soft text-ochre-ink"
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
