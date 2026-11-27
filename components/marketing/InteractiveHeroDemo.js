"use client";
import { useState } from "react";
import { CheckCircle2, XCircle, Send, Check, ShieldCheck, Sparkles, MessageSquare } from "lucide-react";

export default function InteractiveHeroDemo() {
  const [students, setStudents] = useState([
    { id: 1, name: "Ananya Roy", roll: "101", status: "present", parent: "Subhash Roy", phone: "+91 98765 43210" },
    { id: 2, name: "Rahul Verma", roll: "102", status: "absent", parent: "Pooja Verma", phone: "+91 98111 22334" },
    { id: 3, name: "Priya Patel", roll: "103", status: "present", parent: "Kirit Patel", phone: "+91 98222 33445" },
  ]);

  const [activeMessage, setActiveMessage] = useState({
    recipient: "Pooja Verma (+91 98111 22334)",
    student: "Rahul Verma",
    time: "10:04 AM",
    template: "attendance_absent",
    status: "delivered",
  });

  const [lastDispatched, setLastDispatched] = useState("Rahul Verma");

  function toggleStudentStatus(id) {
    setStudents((prev) =>
      prev.map((s) => {
        if (s.id === id) {
          const nextStatus = s.status === "present" ? "absent" : "present";
          if (nextStatus === "absent") {
            setLastDispatched(s.name);
            setActiveMessage({
              recipient: `${s.parent} (${s.phone})`,
              student: s.name,
              time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
              template: "attendance_absent",
              status: "delivered",
            });
          }
          return { ...s, status: nextStatus };
        }
        return s;
      })
    );
  }

  const absentCount = students.filter((s) => s.status === "absent").length;

  return (
    <div className="w-full max-w-5xl mx-auto mt-12 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-2xl overflow-hidden backdrop-blur-xl">
      {/* Top Window Bar (taste-skill app-frame) */}
      <div className="px-4 py-3 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex gap-1.5">
            <div className="w-3 h-3 rounded-full bg-rose-500/80" />
            <div className="w-3 h-3 rounded-full bg-amber-500/80" />
            <div className="w-3 h-3 rounded-full bg-emerald-500/80" />
          </div>
          <span className="text-[11px] font-mono text-slate-400 ml-2">
            apex-physics / class-10-rollcall &bull; live-orchestration
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 font-mono text-[10px] border border-emerald-500/20 font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            META CLOUD API: CONNECTED (1.1s latency)
          </span>
        </div>
      </div>

      {/* Split Interactive Screen */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-800">
        {/* Left Pane: Real Roll Call Interface */}
        <div className="lg:col-span-6 p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400 font-mono">
                Teacher Roll-Call &bull; Class 10 Physics
              </div>
              <h4 className="text-sm font-bold text-white mt-0.5">Click any student to toggle status:</h4>
            </div>
            <span className="text-xs font-mono px-2 py-1 rounded bg-slate-950 text-slate-300 border border-slate-800">
              {absentCount} Absent
            </span>
          </div>

          <div className="space-y-2">
            {students.map((student) => {
              const isAbsent = student.status === "absent";
              return (
                <div
                  key={student.id}
                  onClick={() => toggleStudentStatus(student.id)}
                  className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between select-none ${
                    isAbsent
                      ? "bg-rose-950/20 border-rose-500/40 hover:border-rose-500"
                      : "bg-slate-950/60 border-slate-800/80 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs text-slate-500 font-semibold">
                      #{student.roll}
                    </span>
                    <div>
                      <div className="font-semibold text-xs text-white">{student.name}</div>
                      <div className="text-[10px] text-slate-400">
                        Parent: {student.parent} &bull; {student.phone}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                        isAbsent
                          ? "bg-rose-500 text-white shadow-sm shadow-rose-900/50"
                          : "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                      }`}
                    >
                      {isAbsent ? "Absent" : "Present"}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="p-2.5 bg-slate-950/40 rounded-xl border border-slate-800/60 text-[11px] text-slate-400 flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-blue-400 shrink-0" />
            <span>Marking absent auto-triggers instantaneous WhatsApp notification to parent.</span>
          </div>
        </div>

        {/* Right Pane: Simulated Parent WhatsApp Phone Handset */}
        <div className="lg:col-span-6 bg-slate-950/90 p-5 sm:p-6 space-y-4 flex flex-col justify-between">
          <div>
            {/* WhatsApp Header Mockup */}
            <div className="p-3 bg-[#075e54] text-white rounded-xl shadow-md flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center font-bold text-xs">
                  AP
                </div>
                <div>
                  <div className="font-bold text-xs flex items-center gap-1">
                    <span>Apex Coaching Classes</span>
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-300 inline" />
                  </div>
                  <div className="text-[10px] text-emerald-100/90">Official Business Account</div>
                </div>
              </div>
              <span className="text-[10px] font-mono text-emerald-200">99.8% SLA</span>
            </div>

            {/* WhatsApp Chat Bubbles */}
            <div className="mt-4 space-y-3 min-h-[140px]">
              <div className="text-center text-[10px] font-mono text-slate-500 uppercase">
                Today, {activeMessage.time}
              </div>

              {/* Inbound Parent WhatsApp Message Bubble */}
              <div className="bg-[#1f2c34] text-slate-100 p-3.5 rounded-2xl rounded-tl-sm border border-slate-700/50 max-w-sm shadow-md space-y-1.5 animate-fade-in">
                <div className="flex items-center gap-1 text-[11px] font-bold text-amber-400 uppercase tracking-wider">
                  <span>🚨 Attendance Alert &bull; Official Dispatch</span>
                </div>
                <p className="text-xs text-slate-200 leading-relaxed">
                  Dear Parent, <strong>{activeMessage.student}</strong> was marked{" "}
                  <span className="text-rose-400 font-bold">ABSENT</span> on{" "}
                  {new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short" })} for{" "}
                  <strong>Class 10 Physics</strong> at Apex Coaching Classes.
                </p>
                <div className="flex items-center justify-between pt-1 border-t border-slate-700/40 text-[10px] text-slate-400 font-mono">
                  <span>Template: attendance_absent</span>
                  <span className="flex items-center gap-1 text-emerald-400">
                    <span>{activeMessage.time}</span>
                    <span className="font-bold">&bull; Read ✓✓</span>
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Micro Telemetry Bar */}
          <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-[11px] font-mono text-slate-400">
            <span>Target: {activeMessage.recipient}</span>
            <span className="text-emerald-400 font-semibold">Status: Delivered &bull; Read</span>
          </div>
        </div>
      </div>
    </div>
  );
}
