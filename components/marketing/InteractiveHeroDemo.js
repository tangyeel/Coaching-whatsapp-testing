"use client";
import { useState } from "react";
import { Check, CheckCheck, ShieldCheck, ArrowRight } from "lucide-react";

export default function InteractiveHeroDemo() {
  const [students, setStudents] = useState([
    {
      id: 1,
      roll: "101",
      name: "Ananya Roy",
      parent: "Subhash Roy",
      phone: "+91 98765 43210",
      status: "present",
    },
    {
      id: 2,
      roll: "102",
      name: "Rahul Verma",
      parent: "Pooja Verma",
      phone: "+91 98111 22334",
      status: "absent",
    },
    {
      id: 3,
      roll: "103",
      name: "Priya Patel",
      parent: "Kirit Patel",
      phone: "+91 98222 33445",
      status: "present",
    },
  ]);

  const [dispatched, setDispatched] = useState({
    student: "Rahul Verma",
    parent: "Pooja Verma (+91 98111 22334)",
    time: "10:04 AM",
    status: "absent",
  });

  function toggleStudent(id) {
    setStudents((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        const nextStatus = s.status === "present" ? "absent" : "present";
        if (nextStatus === "absent") {
          setDispatched({
            student: s.name,
            parent: `${s.parent} (${s.phone})`,
            time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            status: "absent",
          });
        }
        return { ...s, status: nextStatus };
      })
    );
  }

  const absentCount = students.filter((s) => s.status === "absent").length;
  const presentCount = students.length - absentCount;

  return (
    <div
      className="bg-sheet border border-rule-strong rounded-lg shadow-sm overflow-hidden text-left"
      aria-label="Interactive roll-call and parent WhatsApp preview"
    >
      {/* Top Specimen Strip */}
      <div className="px-4 py-2.5 bg-well border-b border-rule flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-mono font-medium text-ink-muted">
          Sample Simulation · Class 10 Physics Roll-Call
        </span>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-stamp-soft text-stamp font-mono text-[10px] font-semibold">
          <ShieldCheck className="w-3 h-3" />
          Meta Cloud Utility Flow
        </span>
      </div>

      {/* Interactive Roll-Call Ledger */}
      <div className="p-4 sm:p-5 space-y-3 border-b border-rule bg-sheet">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-ink">
              Tap any student to toggle Present / Absent
            </p>
            <p className="text-[11px] text-ink-muted tnum">
              {presentCount} Present · {absentCount} Absent
            </p>
          </div>
          <span className="text-[11px] font-mono text-ink-muted tnum">
            Batch #PHY-10A
          </span>
        </div>

        <div className="border border-rule rounded-md divide-y divide-rule overflow-hidden">
          {students.map((s) => {
            const isAbsent = s.status === "absent";
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => toggleStudent(s.id)}
                className={`w-full min-h-[48px] px-3.5 py-2.5 flex items-center justify-between text-left transition-colors ${
                  isAbsent ? "bg-terracotta-soft/45 hover:bg-terracotta-soft/70" : "bg-sheet hover:bg-paper"
                }`}
              >
                <div className="min-w-0 pr-3">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-ink-subtle tnum">
                      #{s.roll}
                    </span>
                    <span className="text-sm font-medium text-ink truncate">{s.name}</span>
                  </div>
                  <div className="text-[11px] text-ink-muted truncate tnum">
                    Guardian: {s.parent} · {s.phone}
                  </div>
                </div>

                <span
                  className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-mono font-semibold ${
                    isAbsent
                      ? "bg-terracotta text-white"
                      : "bg-stamp-soft text-stamp"
                  }`}
                >
                  {isAbsent ? "Absent" : "Present"}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Simulated Parent WhatsApp Dispatch */}
      <div className="p-4 sm:p-5 bg-paper space-y-3">
        <div className="flex items-center justify-between text-[11px] text-ink-muted">
          <span className="font-semibold text-ink flex items-center gap-1.5">
            <span>Parent WhatsApp Preview</span>
            <ArrowRight className="w-3 h-3 text-stamp" />
            <span className="font-normal text-ink-muted truncate">{dispatched.parent}</span>
          </span>
          <span className="font-mono text-[10px] text-stamp font-semibold shrink-0">
            Simulated View
          </span>
        </div>

        <div className="bg-sheet border border-rule border-l-[3px] border-l-stamp rounded-md p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-stamp">
              Sankalp Science Academy · Official Notice
            </span>
            <span className="text-[10px] font-mono text-ink-subtle">attendance_absent</span>
          </div>
          <p className="text-xs text-ink leading-relaxed">
            Dear Parent, <strong>{dispatched.student}</strong> was marked{" "}
            <span className="font-semibold text-terracotta">ABSENT</span> for today&apos;s{" "}
            <strong>Class 10 Physics</strong> session. Reply <span className="font-mono">ATTENDANCE</span>{" "}
            anytime to check full session records.
          </p>
          <div className="flex items-center justify-between pt-1.5 border-t border-rule text-[10px] font-mono text-ink-muted tnum">
            <span>Meta Cloud Utility Template</span>
            <span className="inline-flex items-center gap-1 text-stamp font-semibold">
              {dispatched.time}
              <CheckCheck className="w-3.5 h-3.5" />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
