"use client";
import { useState } from "react";
import { CheckCheck, ChevronLeft, Video, Phone } from "lucide-react";

const WA = {
  header: "#075E54",
  accent: "#128C7E",
  wallpaper: "#ECE5DD",
  bubble: "#DCF8C6",
  tick: "#34B7F1",
};

const INITIAL = [
  { id: 1, roll: "101", name: "Ananya Roy", parent: "Subhash Roy", phone: "+91 98765 43210", status: "present" },
  { id: 2, roll: "102", name: "Rahul Verma", parent: "Pooja Verma", phone: "+91 98111 22334", status: "absent" },
  { id: 3, roll: "103", name: "Priya Patel", parent: "Kirit Patel", phone: "+91 98222 33445", status: "present" },
];

export default function InteractiveHeroDemo() {
  const [students, setStudents] = useState(INITIAL);
  const [dispatched, setDispatched] = useState({
    student: "Rahul Verma",
    parent: "Pooja Verma",
    phone: "+91 98111 22334",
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
            parent: s.parent,
            phone: s.phone,
            time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            status: "absent",
          });
        }
        return { ...s, status: nextStatus };
      })
    );
  }

  const absentCount = students.filter((s) => s.status === "absent").length;

  return (
    <div
      className="overflow-hidden rounded-2xl border border-rule-strong bg-sheet shadow-sheet"
      aria-label="Sample roll-call and the WhatsApp message the parent receives"
    >
      {/* Roll call */}
      <div className="p-4 sm:p-5">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-ink-subtle">
            Sample · Class 10 Physics
          </p>
          <p className="text-[11px] font-mono text-ink-muted tnum">
            {students.length - absentCount} present · {absentCount} absent
          </p>
        </div>

        <ul className="mt-3 divide-y divide-rule rounded-xl border border-rule bg-paper/60">
          {students.map((s) => {
            const isAbsent = s.status === "absent";
            return (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => toggleStudent(s.id)}
                  aria-pressed={isAbsent}
                  className="flex min-h-[48px] w-full items-center gap-3 px-3 py-2 text-left outline-none hover:bg-well focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-stamp/40"
                >
                  <span
                    aria-hidden="true"
                    className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-[11px] font-semibold ${
                      isAbsent
                        ? "bg-terracotta-soft text-terracotta-ink"
                        : "bg-stamp-soft text-stamp-ink"
                    }`}
                  >
                    {s.name.split(" ").map((w) => w[0]).join("")}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">
                    {s.name}
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
                      isAbsent
                        ? "bg-terracotta text-white"
                        : "bg-stamp-soft text-stamp-ink"
                    }`}
                  >
                    {isAbsent ? "Absent" : "Present"}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* WhatsApp preview */}
      <div className="border-t border-rule bg-paper p-4 sm:p-5">
        <p className="mb-3 text-[11px] font-mono uppercase tracking-[0.14em] text-ink-subtle">
          What the parent gets
        </p>

        <div
          className="overflow-hidden rounded-2xl ring-1 ring-black/10"
          style={{ backgroundColor: WA.wallpaper }}
        >
          {/* Chat header */}
          <div
            className="flex items-center gap-2.5 px-3 py-2.5 text-white"
            style={{ backgroundColor: WA.header }}
          >
            <ChevronLeft className="h-4 w-4 shrink-0 opacity-80" aria-hidden="true" />
            <span
              aria-hidden="true"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/20 text-[11px] font-semibold"
            >
              {dispatched.parent.split(" ").map((w) => w[0]).join("")}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold leading-tight">
                {dispatched.parent}
              </p>
              <p className="truncate text-[11px] leading-tight text-white/70 tnum">
                {dispatched.phone}
              </p>
            </div>
            <Video className="h-4 w-4 shrink-0 opacity-80" aria-hidden="true" />
            <Phone className="h-4 w-4 shrink-0 opacity-80" aria-hidden="true" />
          </div>

          {/* Messages */}
          <div className="px-3 py-4" aria-live="polite" aria-atomic="true">
            <div className="mb-3 flex justify-center">
              <span className="rounded-md bg-white/80 px-2 py-0.5 text-[9px] font-medium uppercase tracking-wider text-[#667781]">
                Today
              </span>
            </div>

            <div
              key={`${dispatched.student}-${dispatched.time}`}
              className="flash-in ml-auto max-w-[92%] rounded-lg rounded-tr-[3px] px-3 py-2 shadow-[0_1px_1px_rgba(11,20,26,0.13)]"
              style={{ backgroundColor: WA.bubble }}
            >
              <p
                className="text-[11px] font-bold uppercase tracking-wide"
                style={{ color: "#065E52" }}
              >
                Sankalp Science Academy
              </p>
              <p className="mt-1 text-[13px] leading-snug text-[#111B21]">
                Dear Parent,{" "}
                <strong>
                  {dispatched.student} was marked {dispatched.status}
                </strong>{" "}
                in today&apos;s Class 10 Physics class.
              </p>
              <div className="mt-1 flex items-center justify-end gap-1">
                <span className="text-[9px] text-[#667781] tnum">
                  {dispatched.time}
                </span>
                <CheckCheck
                  className="h-3 w-3"
                  style={{ color: WA.tick }}
                  aria-label="Delivered"
                />
              </div>
            </div>
          </div>
        </div>

        <p className="mt-3 text-center text-[11px] text-ink-muted">
          Sent from the school WhatsApp number. No app for parents to install.
        </p>
      </div>
    </div>
  );
}
