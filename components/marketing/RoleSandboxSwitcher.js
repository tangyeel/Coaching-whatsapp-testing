"use client";
import { useState, useRef, useEffect } from "react";
import {
  Send,
  CheckCheck,
  ShieldCheck,
  Check,
  Printer,
  MessageSquare,
  Users,
  Receipt,
  GraduationCap,
} from "lucide-react";
import { parseIntent, buildInboundReply } from "@/lib/replyHandler";
import { ROLE_SANDBOX_DATA } from "@/lib/content";

const mockInstitute = {
  name: ROLE_SANDBOX_DATA.instituteName,
  contact_phone: "+91 98765 00000",
};

const mockStudent = {
  full_name: "Ananya Roy",
  roll_no: "101",
};

const mockInvoices = [
  {
    invoice_no: "INV-2026-089",
    amount_due: 349900,
    amount_paid: 0,
    status: "sent",
    due_date: "10 Dec 2026",
  },
  {
    invoice_no: "INV-2026-042",
    amount_due: 349900,
    amount_paid: 349900,
    status: "paid",
    due_date: "10 Nov 2026",
  },
];

const mockAttendance = [
  { status: "present" },
  { status: "present" },
  { status: "present" },
  { status: "absent" },
  { status: "present" },
  { status: "present" },
  { status: "present" },
  { status: "present" },
  { status: "present" },
  { status: "present" },
];

const SEEDED_REPLY = buildInboundReply({
  intent: "balance",
  student: mockStudent,
  institute: mockInstitute,
  invoices: mockInvoices,
  attendanceRecords: mockAttendance,
});

export default function RoleSandboxSwitcher() {
  const [activeRole, setActiveRole] = useState("whatsapp");
  const [teacherRoster, setTeacherRoster] = useState(ROLE_SANDBOX_DATA.students);
  const [teacherHoliday, setTeacherHoliday] = useState(false);

  const [messages, setMessages] = useState([
    {
      id: "m0",
      sender: "user",
      text: "FEES",
      time: "09:29 AM",
    },
    {
      id: "m1",
      sender: "bot",
      text: SEEDED_REPLY,
      time: "09:29 AM",
    },
  ]);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [lastIntent, setLastIntent] = useState("balance");
  const chatScrollRef = useRef(null);
  const tabRefs = useRef({});

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages, isTyping]);

  function handleSendWhatsApp(textToSend) {
    const raw = (textToSend || input).trim();
    if (!raw || isTyping) return;

    const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    setMessages((prev) => [...prev, { id: "u-" + Date.now(), sender: "user", text: raw, time }]);
    setInput("");
    setIsTyping(true);

    const intent = parseIntent(raw);
    setLastIntent(intent);

    setTimeout(() => {
      const replyText = buildInboundReply({
        intent,
        student: mockStudent,
        institute: mockInstitute,
        invoices: mockInvoices,
        attendanceRecords: mockAttendance,
      });

      setMessages((prev) => [
        ...prev,
        {
          id: "b-" + Date.now(),
          sender: "bot",
          text: replyText,
          time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
      setIsTyping(false);
    }, 350);
  }

  function formatWhatsAppText(str) {
    if (!str) return null;
    return str.split("\n").map((line, lIdx) => {
      const boldRegex = /\*(.*?)\*/g;
      const elements = [];
      let lastIndex = 0;
      let match;
      while ((match = boldRegex.exec(line)) !== null) {
        if (match.index > lastIndex) elements.push(line.substring(lastIndex, match.index));
        elements.push(
          <strong key={match.index} className="font-semibold text-ink">
            {match[1]}
          </strong>
        );
        lastIndex = match.index + match[0].length;
      }
      if (lastIndex < line.length) elements.push(line.substring(lastIndex));
      return (
        <span key={lIdx} className="block min-h-[1.1rem]">
          {elements.length > 0 ? elements : line}
        </span>
      );
    });
  }

  function toggleTeacherStudent(id) {
    setTeacherRoster((prev) =>
      prev.map((s) =>
        s.id === id
          ? { ...s, initialStatus: s.initialStatus === "present" ? "absent" : "present" }
          : s
      )
    );
  }

  const tabs = [
    { id: "whatsapp", label: "WhatsApp Auto-Desk", icon: MessageSquare },
    { id: "teacher", label: "Teacher Roll-Call", icon: Users },
    { id: "parent", label: "Parent Report Card", icon: GraduationCap },
    { id: "admin", label: "Director Fee Ledger", icon: Receipt },
  ];

  function handleTabKeyDown(e, currentIdx) {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      const nextTab = tabs[(currentIdx + 1) % tabs.length];
      setActiveRole(nextTab.id);
      tabRefs.current[nextTab.id]?.focus();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      const prevTab = tabs[(currentIdx - 1 + tabs.length) % tabs.length];
      setActiveRole(prevTab.id);
      tabRefs.current[prevTab.id]?.focus();
    }
  }

  return (
    <div className="panel-strong overflow-hidden ">
      <div className="bg-paper border-b border-rule px-4 sm:px-6 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
          <div>
            <span className="text-[11px] font-mono uppercase tracking-wider text-stamp-ink font-semibold">
              {ROLE_SANDBOX_DATA.instituteSub}
            </span>
            <h2 className="font-serif text-xl sm:text-2xl font-medium text-ink">
              Inspect every workspace before signing up
            </h2>
          </div>
          <span className="text-xs font-mono text-ink-muted bg-well px-2.5 py-1 rounded border border-rule">
            {ROLE_SANDBOX_DATA.instituteName}
          </span>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-px" role="tablist" aria-label="Workspace role previews">
          {tabs.map((tab, idx) => {
            const Icon = tab.icon;
            const isActive = activeRole === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tab.id] = el;
                }}
                id={`sandbox-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={`sandbox-panel-${tab.id}`}
                tabIndex={isActive ? 0 : -1}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                onClick={() => setActiveRole(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 min-h-[44px] text-xs font-semibold border-b-2 whitespace-nowrap ${
                  isActive
                    ? "border-stamp text-stamp-ink bg-sheet rounded-t-md"
                    : "border-transparent text-ink-muted hover:text-ink"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-5 sm:p-8 bg-sheet">
        {activeRole === "whatsapp" && (
          <div
            id="sandbox-panel-whatsapp"
            role="tabpanel"
            aria-labelledby="sandbox-tab-whatsapp"
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start animate-fade-in"
          >
            <div className="lg:col-span-5 space-y-4">
              <h3 className="font-serif text-2xl font-medium text-ink">
                24/7 parent self-service in native WhatsApp
              </h3>
              <p className="text-sm text-ink-muted leading-relaxed">
                Parents reply directly with simple keywords such as FEES, ATTENDANCE, PAID, or HELP. CoachingPulse matches the registered guardian phone number inside isolated institute records and sends balances, receipts, or session attendance automatically.
              </p>

              <div className="space-y-2 pt-2">
                <div className="text-xs font-semibold text-ink uppercase tracking-wider">
                  Click a keyword to test live:
                </div>
                <div className="flex flex-wrap gap-2">
                  {[
                    { label: "FEES", desc: "Balance & due date" },
                    { label: "ATTENDANCE", desc: "Sessions & %" },
                    { label: "PAID", desc: "Last receipt" },
                    { label: "HELP", desc: "Command menu" },
                  ].map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => handleSendWhatsApp(chip.label)}
                      disabled={isTyping}
                      className="px-3 min-h-[44px] sm:min-h-[38px] rounded-md bg-paper hover:bg-well border border-rule text-xs font-medium text-ink flex items-center gap-1.5"
                    >
                      <span className="font-mono font-semibold text-stamp-ink">{chip.label}</span>
                      <span className="text-ink-muted hidden sm:inline">- {chip.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-4 rounded-md bg-paper border border-rule space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-ink-muted">Matched Student:</span>
                  <span className="font-medium text-ink tnum">Ananya Roy (#101)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-muted">Parsed Keyword Intent:</span>
                  <span className="font-mono font-semibold text-stamp-ink uppercase">{lastIntent}</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 border border-rule-strong rounded-lg overflow-hidden bg-paper flex flex-col h-[420px]">
              <div className="px-4 py-3 bg-stamp text-white flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center font-serif font-medium text-sm">
                    S
                  </div>
                  <div>
                    <div className="text-sm font-semibold flex items-center gap-1.5">
                      <span>{ROLE_SANDBOX_DATA.instituteName}</span>
                      <ShieldCheck className="w-3.5 h-3.5 text-stamp-soft" />
                    </div>
                    <div className="text-[11px] text-white/85">
                      {isTyping ? "Generating reply..." : "Official WhatsApp Business Desk"}
                    </div>
                  </div>
                </div>
                <span className="text-[11px] font-mono bg-white/15 px-2 py-0.5 rounded-md">
                  Sample Simulation
                </span>
              </div>

              <div
                ref={chatScrollRef}
                className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F6F7FC]"
              >
                {messages.map((m) => {
                  const isUser = m.sender === "user";
                  return (
                    <div
                      key={m.id}
                      className={`flex ${isUser ? "justify-end" : "justify-start"} animate-fade-in`}
                    >
                      <div
                        className={`max-w-[85%] rounded-md p-3 text-xs leading-relaxed border ${
                          isUser
                            ? "bg-stamp-soft border-stamp/25 text-ink"
                            : "bg-sheet border-rule text-ink shadow-sm"
                        }`}
                      >
                        <div className="whitespace-pre-line">
                          {isUser ? m.text : formatWhatsAppText(m.text)}
                        </div>
                        <div className="flex items-center justify-end gap-1 text-[11px] font-mono text-ink-subtle mt-1 tnum">
                          <span>{m.time}</span>
                          {isUser && <CheckCheck className="w-3.5 h-3.5 text-stamp-ink" />}
                        </div>
                      </div>
                    </div>
                  );
                })}
                {isTyping && (
                  <div className="text-xs font-mono text-ink-muted px-2">Preparing response...</div>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendWhatsApp();
                }}
                className="p-2.5 bg-sheet border-t border-rule flex items-center gap-2 shrink-0"
              >
                <input
                  type="text"
                  aria-label="Send a sample WhatsApp keyword message"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Type FEES, ATTENDANCE, or HELP..."
                  disabled={isTyping}
                  className="flex-1 bg-paper border border-rule rounded-md px-3 min-h-[44px] text-base sm:text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-stamp"
                />
                <button
                  type="submit"
                  disabled={!input.trim() || isTyping}
                  aria-label="Send sample WhatsApp message"
                  className="min-w-[44px] min-h-[44px] rounded-md bg-stamp hover:bg-stamp-hover disabled:opacity-40 text-white flex items-center justify-center"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>
        )}

        {activeRole === "teacher" && (
          <div
            id="sandbox-panel-teacher"
            role="tabpanel"
            aria-labelledby="sandbox-tab-teacher"
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start animate-fade-in"
          >
            <div className="lg:col-span-5 space-y-4">
              <h3 className="font-serif text-2xl font-medium text-ink">
                Present-by-default clipboard with zero financial clutter
              </h3>
              <p className="text-sm text-ink-muted leading-relaxed">
                Teachers open their batch on any phone. Every student starts pre-marked Present so faculty only tap absent exceptions, then save and dispatch parent alerts. Fee ledgers and API tokens stay hidden from teacher accounts.
              </p>
              <div className="p-4 rounded-md bg-paper border border-rule space-y-2 text-xs text-ink-muted">
                <div className="flex items-center gap-2 text-ink font-semibold">
                  <Check className="w-4 h-4 text-stamp-ink" />
                  <span>Toggle Holiday mode to pause absent alerts</span>
                </div>
                <div className="flex items-center gap-2 text-ink font-semibold">
                  <Check className="w-4 h-4 text-stamp-ink" />
                  <span>Upload test marks individually or via .xlsx sheet</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 border border-rule-strong rounded-lg overflow-hidden bg-paper">
              <div className="px-4 py-3 bg-sheet border-b border-rule flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink">
                  Class 12 Maths · Morning Batch
                </span>
                <label className="inline-flex items-center gap-2 min-h-[44px] text-xs font-medium text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={teacherHoliday}
                    onChange={(e) => setTeacherHoliday(e.target.checked)}
                    className="accent-stamp w-4 h-4"
                  />
                  <span>Mark Today Holiday</span>
                </label>
              </div>

              {teacherHoliday ? (
                <div className="p-6 text-center space-y-2">
                  <span className="inline-block px-2.5 py-1 rounded bg-ochre-soft text-ochre-ink font-mono text-xs font-semibold">
                    Holiday Mode Active
                  </span>
                  <p className="text-xs text-ink-muted">
                    No absent WhatsApp alerts will be sent for this date.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-rule bg-sheet">
                  {teacherRoster.map((s) => {
                    const isAbsent = s.initialStatus === "absent";
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => toggleTeacherStudent(s.id)}
                        className="w-full min-h-[48px] px-4 py-2.5 flex items-center justify-between hover:bg-paper text-left"
                      >
                        <div>
                          <span className="font-mono text-xs text-ink-subtle mr-2 tnum">
                            #{s.roll}
                          </span>
                          <span className="text-sm font-medium text-ink">{s.name}</span>
                        </div>
                        <span
                          className={`px-3 py-1 rounded text-xs font-mono font-semibold ${
                            isAbsent ? "bg-terracotta text-white" : "bg-stamp-soft text-stamp-ink"
                          }`}
                        >
                          {isAbsent ? "Absent" : "Present"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {activeRole === "parent" && (
          <div
            id="sandbox-panel-parent"
            role="tabpanel"
            aria-labelledby="sandbox-tab-parent"
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start animate-fade-in"
          >
            <div className="lg:col-span-5 space-y-4">
              <h3 className="font-serif text-2xl font-medium text-ink">
                Two-slot white-labeled stationery for parents
              </h3>
              <p className="text-sm text-ink-muted leading-relaxed">
                Parents sign in at /student or open printed PDF copies wearing your academy crest and accent ink. Print isolation strips web chrome automatically for crisp A4 documents.
              </p>
            </div>

            <div className="lg:col-span-7 bg-sheet border border-rule-strong border-t-4 border-t-stamp rounded-lg p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap justify-between items-start gap-2 border-b border-rule pb-4">
                <div>
                  <div className="font-serif text-lg font-medium text-ink">
                    {ROLE_SANDBOX_DATA.instituteName}
                  </div>
                  <div className="text-xs text-ink-muted">
                    Student: Ananya Roy (#101) · Class 10 Physics
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-stamp-ink bg-stamp-soft px-2 py-0.5 rounded-md font-semibold">
                    Sample Simulation
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-paper border border-rule text-[11px] font-mono text-ink">
                    <Printer className="w-3 h-3" /> A4 Ready
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 tnum">
                <div className="p-3 bg-paper border border-rule border-l-[3px] border-l-stamp rounded">
                  <div className="text-[11px] font-semibold uppercase text-ink-muted">Attendance</div>
                  <div className="text-xl font-bold text-stamp-ink">92%</div>
                </div>
                <div className="p-3 bg-paper border border-rule rounded">
                  <div className="text-[11px] font-semibold uppercase text-ink-muted">Latest Test</div>
                  <div className="text-xl font-bold text-ink">47 / 50</div>
                </div>
              </div>

              <div className="border-l-2 border-stamp pl-3 py-1">
                <div className="text-[11px] uppercase font-semibold text-ink-muted">
                  Faculty Margin Note
                </div>
                <p className="font-serif italic text-sm text-ink">
                  &ldquo;Consistent attendance and accurate problem solving in Mechanics.&rdquo;
                </p>
              </div>
            </div>
          </div>
        )}

        {activeRole === "admin" && (
          <div
            id="sandbox-panel-admin"
            role="tabpanel"
            aria-labelledby="sandbox-tab-admin"
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start animate-fade-in"
          >
            <div className="lg:col-span-5 space-y-4">
              <h3 className="font-serif text-2xl font-medium text-ink">
                Batch fee ledgers &amp; 7d / 2d reminder autopilot
              </h3>
              <p className="text-sm text-ink-muted leading-relaxed">
                Issue invoices across a batch in one click, inspect the consumer receipt parents receive, log UPI or cash payments, and let the daily scheduler nudge unpaid dues 7 days before, 2 days before, and on the due date.
              </p>
            </div>

            <div className="lg:col-span-7 border border-rule-strong rounded-lg overflow-hidden bg-sheet">
              <div className="px-4 py-3 bg-paper border-b border-rule flex items-center justify-between text-xs font-semibold text-ink">
                <span>Sample Batch Fee Register</span>
                <span className="font-mono text-stamp-ink tnum">Autopilot Active (7d / 2d / Due)</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-well text-ink-muted uppercase text-[11px] border-b border-rule">
                    <tr>
                      <th className="py-2.5 px-3">Student</th>
                      <th className="py-2.5 px-3 text-right">Attendance</th>
                      <th className="py-2.5 px-3 text-right">Fee Ledger</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule">
                    {ROLE_SANDBOX_DATA.students.map((s) => {
                      const isDue = s.feeStatus.startsWith("Due");
                      return (
                        <tr key={s.id} className="hover:bg-paper">
                          <td className="py-2.5 px-3 font-medium text-ink">
                            {s.name}{" "}
                            <span className="font-mono text-ink-subtle tnum ml-1">#{s.roll}</span>
                          </td>
                          <td className="py-2.5 px-3 text-right tnum text-ink-muted">{s.attendancePct}</td>
                          <td className="py-2.5 px-3 text-right tnum">
                            <span
                              className={`px-2 py-0.5 rounded-md font-mono font-semibold text-[11px] ${
                                isDue ? "bg-ochre-soft text-ochre-ink" : "bg-stamp-soft text-stamp-ink"
                              }`}
                            >
                              {s.feeStatus}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
