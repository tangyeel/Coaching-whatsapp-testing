"use client";
import { useState, useEffect } from "react";
import { CheckCircle2 } from "lucide-react";
import ReportPeriod from "@/components/ReportPeriod";
import {attendancePercent} from "@/lib/attendanceStats.mjs";
import LedgerStrip from "@/components/portal/LedgerStrip";

export default function AttendanceAnalyticsView({ batches, onStudent }) {
  const [period,setPeriod] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedBatchId, setSelectedBatchId] = useState("");

  useEffect(() => {
    const controller=new AbortController();
    async function loadAnalytics() {
      setLoading(true);
      try {
        const url = "/api/analytics/attendance?batch_id="+encodeURIComponent(selectedBatchId)+"&"+period;
        const res = await fetch(url,{signal:controller.signal});
        const json = await res.json();
        if (!json.success) {setData(null);return;}
        if (json.success) {
          setData(json);
        }
      } catch (err) {
        if(!controller.signal.aborted) setData(null);
      } finally {
        if(!controller.signal.aborted) setLoading(false);
      }
    }
    loadAnalytics();
    return ()=>controller.abort();
  }, [selectedBatchId,period]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="skeleton h-12 w-56" />
        <div className="grid grid-cols-2 gap-4 border-y border-light/10 py-5 lg:grid-cols-4">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className="space-y-2.5">
              <div className="skeleton h-2.5 w-20" />
              <div className="skeleton h-8 w-24" />
            </div>
          ))}
        </div>
        <div className="skeleton h-40 w-full" />
      </div>
    );
  }

  const dailyTrend = data?.dailyTrend || [];
  const batchComparison = data?.batchComparison || [];
  const atRiskStudents = data?.atRiskStudents || [];

  const totalDays = dailyTrend.length;
  const totalSessions = data?.totalSessionsAnalyzed ?? totalDays;
  const avgAttendance = attendancePercent(dailyTrend.reduce((n,d)=>n+d.present,0),dailyTrend.reduce((n,d)=>n+d.total,0));
  const bestBatch = batchComparison.reduce(
    (best, batch) => (!best || batch.avg_pct > best.avg_pct ? batch : best),
    null
  );

  return (
    <div className="space-y-7 fade-in">
      <ReportPeriod value={period} onApply={setPeriod}/>
      <p>{period ? Array.from(new URLSearchParams(period).values()).join(" – ") : "Last 30 days"}</p>
      {!data && <p role="alert">Could not load this period.</p>}
      <div className="flex flex-col items-start justify-between gap-3 border-b border-light/10 pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
            Attendance
          </p>
          <h2 className="mt-1 text-[34px] font-extrabold leading-[1.04] tracking-[-0.03em] text-light sm:text-[48px]">
            Attendance trends
          </h2>
          <p className="mt-2 max-w-xl text-sm text-light-muted">
            Session consistency, batch averages, and frequent absentees.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="analytics-batch-filter"
            className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted"
          >
            Batch
          </label>
          <select
            id="analytics-batch-filter"
            value={selectedBatchId}
            onChange={(e) => setSelectedBatchId(e.target.value)}
            className="field w-auto"
          >
            <option value="">All batches</option>
            {(batches || []).map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="text-left pb-3 font-semibold">Recorded attendance and marks by student</caption>
          <thead><tr>{["Student","Batch","Attendance","Marks","Tests"].map(name=><th key={name} className="p-2">{name}</th>)}</tr></thead>
          <tbody>{data?.students?.map(row=><tr className="border-t border-light/10" key={row.batchId+row.studentId}>
            <td className="p-2">{onStudent ? <button className="underline" onClick={()=>onStudent({
              id:row.studentId,full_name:row.name,roll_no:row.roll,batch_names:[row.batch],reportBatch:row.batchId
            },period || new URLSearchParams(data.period).toString(),row.batchId)}>{row.name}</button> : row.name}</td>
            <td className="p-2">{row.batch}</td>
            <td className="p-2">{row.attendance==null?"Unrecorded":row.present+"/"+row.total+" ("+row.attendance+"%)"}</td>
            <td className="p-2">{row.score==null?"Ungraded":Number(row.earned.toFixed(2))+"/"+Number(row.possible.toFixed(2))+" ("+row.score+"%)"}</td>
            <td className="p-2">{row.tests}</td>
          </tr>)}</tbody>
        </table>
        {!data?.students?.length && <p>No recorded results for this period.</p>}
      </div>
      {data?.subjects?.length>0&&<section className="space-y-3">
        <h3 className="text-xl font-bold">Subject performance</h3>
        <p className="text-light-muted">Each student’s score uses total earned marks divided by total possible marks on recorded tests.</p>
        {data.subjects.map(group=><details className="panel p-4" key={group.batchId+":"+group.subject}>
          <summary className="min-h-[44px] cursor-pointer">
            <strong>{group.subject} · {group.batch}</strong> · {group.learners.length} graded
            <span className="tnum block text-light-muted">Average {group.average}% · Median {group.median}% · Range {group.lowest}% to {group.highest}%</span>
          </summary>
          {group.learners.map(person=><details key={person.id} className="mt-2 border-t border-light/10 pt-3">
            <summary className="tnum min-h-[44px] cursor-pointer">{person.name} · {person.percentage}% · {person.results.length} tests</summary>
            {person.results.map((test,i)=><p key={i} className="tnum py-1">{test.date} · {test.title} · {test.score}/{test.maximum} ({Math.round(100*test.score/test.maximum)}%)</p>)}
          </details>)}
        </details>)}
      </section>}
      <LedgerStrip
        items={[
          { label: "Sessions in period", value: totalSessions },
          { label: "Average attendance", value: avgAttendance == null ? "No attendance recorded" : avgAttendance+"%" },
          { label: "Best batch", value: bestBatch ? `${bestBatch.avg_pct}%` : "-", hint: bestBatch?.batch_name || "No sessions yet" },
          { label: "Frequent absentees", value: atRiskStudents.length, tone: atRiskStudents.length > 0 ? "danger" : undefined, hint: "3 or more absences" },
        ]}
      />

      <div className="grid grid-cols-1 gap-7 lg:grid-cols-12">
        <section className="space-y-3 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
              Session turnout
            </h3>
            <span className="tnum text-xs text-light-muted">{dailyTrend.length} sessions</span>
          </div>

          {dailyTrend.length === 0 ? (
            <p className="border-y border-light/10 py-10 text-center text-sm text-light-muted">
              No attendance sessions recorded in this period.
            </p>
          ) : (
            <div className="space-y-2 border-y border-light/10 py-4">
              <div className="flex h-36 items-end gap-[3px] overflow-x-auto">
                {dailyTrend.map((d, idx) => {
                  const pctScale = Math.max(0.04, Math.min(1, d.pct / 100));
                  const isLow = d.pct < 65;
                  return (
                    <div
                      key={idx}
                      title={`${d.date}: ${d.pct}% (${d.present}/${d.total})`}
                      className="relative flex h-32 min-w-[10px] flex-1 items-end justify-center"
                    >
                      <div
                        style={{ transform: `scaleY(${pctScale})` }}
                        className={`h-full w-full origin-bottom transition-transform duration-200 ${
                          isLow ? "bg-danger/70" : "bg-accent"
                        }`}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="tnum flex items-center justify-between text-[11px] text-light-muted">
                <span>{dailyTrend[0]?.date}</span>
                <span>{dailyTrend[dailyTrend.length - 1]?.date}</span>
              </div>
            </div>
          )}
        </section>

        <section className="space-y-3 lg:col-span-5">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
            Batch average
          </h3>

          {batchComparison.length === 0 ? (
            <p className="border-y border-light/10 py-10 text-center text-sm text-light-muted">
              No batch sessions recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-light/10 border-y border-light/10">
              {batchComparison.map((b, idx) => (
                <div key={idx} className="space-y-1.5 py-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold text-light">{b.batch_name}</span>
                    <span className="tnum font-semibold text-light">{b.avg_pct}%</span>
                  </div>
                  <div className="h-1 w-full overflow-hidden bg-surface-3">
                    <div
                      style={{ transform: `scaleX(${Math.max(0, Math.min(1, b.avg_pct / 100))})` }}
                      className={`h-full origin-left ${b.avg_pct >= 60 ? "bg-accent" : "bg-danger/70"}`}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
            Frequent absentees · 3 or more absences in period
          </h3>
          <span className="tnum text-xs font-semibold text-danger">
            {atRiskStudents.length} flagged
          </span>
        </div>

        {atRiskStudents.length === 0 ? (
          <p className="flex items-center justify-center gap-2 border-y border-light/10 py-6 text-sm text-light-muted">
            <CheckCircle2 className="h-4 w-4 text-accent" aria-hidden="true" />
            <span>No students have 3 or more absences in this period.</span>
          </p>
        ) : (
          <div className="overflow-x-auto border-y border-light/10">
            <table className="w-full text-left text-sm">
              <thead className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                <tr className="border-b border-light/10">
                  <th className="py-2.5 pr-4 font-semibold">Student</th>
                  <th className="py-2.5 pr-4 font-semibold">Roll</th>
                  <th className="py-2.5 pr-4 font-semibold">Batch</th>
                  <th className="py-2.5 pr-4 text-right font-semibold">Absences</th>
                  <th className="py-2.5 pl-4 font-semibold">Guardian phone</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light/10">
                {atRiskStudents.map((s, idx) => (
                  <tr key={idx} className="h-[48px] hover:bg-surface-2">
                    <td className="pr-4 font-semibold text-light">{s.student_name}</td>
                    <td className="tnum pr-4 text-xs text-light-muted">{s.roll_no || "-"}</td>
                    <td className="pr-4 text-xs text-light-muted">{s.batch}</td>
                    <td className="tnum pr-4 text-right font-semibold text-danger">
                      {s.absence_count}
                    </td>
                    <td className="tnum pl-4 text-xs text-light">{s.phone || "No phone"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
