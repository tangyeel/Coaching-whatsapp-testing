"use client";
import { useState, useEffect } from "react";
import { TrendingUp, AlertTriangle, Users, Calendar, CheckCircle2 } from "lucide-react";

export default function AttendanceAnalyticsView({ batches }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedBatchId, setSelectedBatchId] = useState("");

  useEffect(() => {
    async function loadAnalytics() {
      setLoading(true);
      try {
        const url = `/api/analytics/attendance${selectedBatchId ? `?batch_id=${selectedBatchId}` : ""}`;
        const res = await fetch(url);
        const json = await res.json();
        if (json.success) {
          setData(json);
        }
      } catch (err) {
        console.error("Failed to load attendance analytics:", err);
      } finally {
        setLoading(false);
      }
    }
    loadAnalytics();
  }, [selectedBatchId]);

  if (loading) {
    return (
      <div className="p-8 text-center bg-sheet border border-rule rounded-lg text-xs text-ink-muted">
        Loading 30-day attendance analytics...
      </div>
    );
  }

  const dailyTrend = data?.dailyTrend || [];
  const batchComparison = data?.batchComparison || [];
  const atRiskStudents = data?.atRiskStudents || [];

  return (
    <div className="space-y-6 fade-in">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="font-serif text-xl font-medium text-ink flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-stamp" />
            <span>Attendance Ledger &amp; Retention Trends</span>
          </h2>
          <p className="text-xs text-ink-muted mt-0.5">
            30-day session consistency, batch averages, and frequent absentee alerts
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="analytics-batch-filter" className="text-xs text-ink-muted">
            Batch:
          </label>
          <select
            id="analytics-batch-filter"
            value={selectedBatchId}
            onChange={(e) => setSelectedBatchId(e.target.value)}
            className="bg-sheet border border-rule rounded-md px-3 min-h-[38px] text-xs font-medium text-ink focus:outline-none focus:border-stamp"
          >
            <option value="">All Batches</option>
            {(batches || []).map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 30-Day Trend Bars */}
        <div className="lg:col-span-7 bg-sheet border border-rule rounded-lg p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-ink uppercase tracking-wider flex items-center gap-2">
              <Calendar className="w-4 h-4 text-stamp" />
              <span>30-Day Session Turnout</span>
            </h3>
            <span className="text-xs font-mono text-ink-muted tnum">
              {dailyTrend.length} sessions
            </span>
          </div>

          {dailyTrend.length === 0 ? (
            <div className="py-12 text-center text-xs text-ink-muted">
              No attendance sessions recorded in the last 30 days.
            </div>
          ) : (
            <div className="space-y-3 pt-2">
              <div className="flex items-end gap-1.5 h-36 border-b border-rule pb-2 overflow-x-auto">
                {dailyTrend.map((d, idx) => {
                  const pctScale = Math.max(0.08, Math.min(1, d.pct / 100));
                  const isHigh = d.pct >= 85;
                  const isLow = d.pct < 65;

                  return (
                    <div
                      key={idx}
                      title={`${d.date}: ${d.pct}% (${d.present}/${d.total})`}
                      className="flex-1 min-w-[14px] h-28 flex items-end justify-center group relative"
                    >
                      <div
                        style={{ transform: `scaleY(${pctScale})` }}
                        className={`w-full h-full origin-bottom rounded-t transition-transform duration-200 ${
                          isLow
                            ? "bg-terracotta/85"
                            : isHigh
                            ? "bg-stamp"
                            : "bg-ochre/80"
                        }`}
                      />
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between text-[11px] text-ink-muted font-mono tnum">
                <span>{dailyTrend[0]?.date}</span>
                <span>{dailyTrend[dailyTrend.length - 1]?.date}</span>
              </div>
            </div>
          )}
        </div>

        {/* Batch Health Comparison */}
        <div className="lg:col-span-5 bg-sheet border border-rule rounded-lg p-5 sm:p-6 space-y-4">
          <h3 className="text-xs font-semibold text-ink uppercase tracking-wider flex items-center gap-2">
            <Users className="w-4 h-4 text-stamp" />
            <span>Batch Average Index</span>
          </h3>

          {batchComparison.length === 0 ? (
            <div className="py-12 text-center text-xs text-ink-muted">
              No batch sessions recorded yet.
            </div>
          ) : (
            <div className="space-y-3.5 max-h-56 overflow-y-auto">
              {batchComparison.map((b, idx) => (
                <div key={idx} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-ink">{b.batch_name}</span>
                    <span className="font-mono text-ink-muted font-semibold tnum">
                      {b.avg_pct}%
                    </span>
                  </div>
                  <div className="w-full bg-well rounded-full h-1.5 overflow-hidden">
                    <div
                      style={{ transform: `scaleX(${Math.max(0, Math.min(1, b.avg_pct / 100))})` }}
                      className={`h-full origin-left transition-transform duration-300 ${
                        b.avg_pct >= 80
                          ? "bg-stamp"
                          : b.avg_pct >= 60
                          ? "bg-ochre"
                          : "bg-terracotta"
                      }`}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* At-Risk Absentee Ledger */}
      <div className="bg-sheet border border-rule rounded-lg p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-ochre" />
            <h3 className="text-xs font-semibold text-ink uppercase tracking-wider">
              Frequent Absentees (3+ Absences in 30 Days)
            </h3>
          </div>
          <span className="text-[11px] px-2.5 py-0.5 rounded bg-ochre-soft text-ochre font-mono font-semibold tnum">
            {atRiskStudents.length} Students Flagged
          </span>
        </div>

        {atRiskStudents.length === 0 ? (
          <div className="py-6 text-center text-xs text-ink-muted flex items-center justify-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-stamp" />
            <span>No students have 3 or more absences in the past 30 days.</span>
          </div>
        ) : (
          <div className="overflow-x-auto border border-rule rounded-md">
            <table className="w-full text-left text-xs">
              <thead className="bg-paper text-ink-muted uppercase text-[10px] border-b border-rule">
                <tr>
                  <th className="py-2.5 px-3">Student Name</th>
                  <th className="py-2.5 px-3">Roll No</th>
                  <th className="py-2.5 px-3">Batch</th>
                  <th className="py-2.5 px-3 text-center">Absences</th>
                  <th className="py-2.5 px-3">Guardian Contact</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {atRiskStudents.map((s, idx) => (
                  <tr key={idx} className="hover:bg-paper">
                    <td className="py-2.5 px-3 font-semibold text-ink">{s.student_name}</td>
                    <td className="py-2.5 px-3 font-mono text-ink-muted tnum">
                      {s.roll_no || "-"}
                    </td>
                    <td className="py-2.5 px-3 text-ink-muted">{s.batch}</td>
                    <td className="py-2.5 px-3 text-center">
                      <span className="px-2 py-0.5 rounded bg-terracotta-soft text-terracotta font-mono font-semibold tnum">
                        {s.absence_count} Days
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-ink tnum">
                      {s.phone || "No phone"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
