"use client";
import { useState, useRef, useEffect } from "react";
import { MessageSquare, Send, ShieldCheck, Sparkles, Bot, PhoneCall, CheckCheck } from "lucide-react";
import { parseIntent, buildInboundReply } from "@/lib/replyHandler";

// Demo mock student & billing data
const mockInstitute = {
  name: "Apex Coaching Classes",
  contact_phone: "+91 98765 00000",
};

const mockStudent = {
  full_name: "Ananya Roy",
  roll_no: "101",
};

const mockInvoices = [
  {
    invoice_no: "INV-2026-089",
    amount_due: 350000, // in paise = ₹3,500
    amount_paid: 0,
    status: "sent",
    due_date: "10 Dec 2026",
  },
  {
    invoice_no: "INV-2026-042",
    amount_due: 350000,
    amount_paid: 350000,
    status: "paid",
    due_date: "10 Nov 2026",
  },
];

const mockAttendanceRecords = [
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

export default function InteractiveWhatsAppChatDemo() {
  const [messages, setMessages] = useState([
    {
      id: "m0",
      sender: "bot",
      text: "*Apex Coaching Classes &bull; Auto-Desk*\n\nHello! I am your 24/7 student portal on WhatsApp. Tap any keyword below to check live records for *Ananya Roy*:",
      time: "09:30 AM",
    },
  ]);

  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [lastIntent, setLastIntent] = useState("help");
  const [lastLatency, setLastLatency] = useState("380ms");
  const chatScrollRef = useRef(null);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages, isTyping]);

  function handleSend(textToSend) {
    const raw = (textToSend || input).trim();
    if (!raw || isTyping) return;

    const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const userMsg = {
      id: "u-" + Date.now(),
      sender: "user",
      text: raw,
      time,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsTyping(true);

    const intent = parseIntent(raw);
    setLastIntent(intent);
    setLastLatency(Math.floor(280 + Math.random() * 150) + "ms");

    setTimeout(() => {
      const replyText = buildInboundReply({
        intent,
        student: mockStudent,
        institute: mockInstitute,
        invoices: mockInvoices,
        attendanceRecords: mockAttendanceRecords,
      });

      const botMsg = {
        id: "b-" + Date.now(),
        sender: "bot",
        text: replyText,
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };

      setMessages((prev) => [...prev, botMsg]);
      setIsTyping(false);
    }, 550);
  }

  // Format WhatsApp markdown (*bold* to <strong>)
  function formatWhatsAppText(str) {
    if (!str) return null;
    const parts = str.split("\n");
    return parts.map((line, lIdx) => {
      // replace *text* with bold
      const boldRegex = /\*(.*?)\*/g;
      const elements = [];
      let lastIndex = 0;
      let match;

      while ((match = boldRegex.exec(line)) !== null) {
        if (match.index > lastIndex) {
          elements.push(line.substring(lastIndex, match.index));
        }
        elements.push(
          <strong key={match.index} className="font-semibold text-white">
            {match[1]}
          </strong>
        );
        lastIndex = match.index + match[0].length;
      }
      if (lastIndex < line.length) {
        elements.push(line.substring(lastIndex));
      }

      return (
        <span key={lIdx} className="block min-h-[1.1rem]">
          {elements.length > 0 ? elements : line}
        </span>
      );
    });
  }

  return (
    <div className="w-full max-w-5xl mx-auto rounded-3xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden">
      {/* App Frame Titlebar (taste-skill standard) */}
      <div className="px-5 py-3.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex gap-1.5">
            <div className="w-3 h-3 rounded-full bg-rose-500/80" />
            <div className="w-3 h-3 rounded-full bg-amber-500/80" />
            <div className="w-3 h-3 rounded-full bg-emerald-500/80" />
          </div>
          <span className="text-xs font-mono text-slate-400 ml-2">
            whatsapp-inbound-daemon / meta-webhook &bull; 24/7 parent-desk
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 font-mono text-[10px] border border-emerald-500/20 font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            AUTO-RESPONDER ONLINE
          </span>
        </div>
      </div>

      {/* Main Grid: Left Explanatory telemetry & Right Chat Handset */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-800">
        {/* Left Pane: Benefit & Real Intent Parser Telemetry */}
        <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-500/10 text-blue-400 text-xs font-mono font-medium border border-blue-500/20">
              <Bot className="w-3.5 h-3.5" />
              <span>Zero-Touch Parent Support</span>
            </div>

            <h3 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
              Parents get answers in 1 second. Your staff takes zero calls.
            </h3>

            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              Parents frequently call institutes about pending fee balances, receipt confirmations, and attendance percentages.
              CoachingPulse handles routine inquiries automatically via Meta WhatsApp Cloud API webhooks.
            </p>

            <div className="space-y-2.5 pt-2">
              <div className="text-xs font-mono font-bold text-slate-300 uppercase tracking-wider">
                Click a keyword to test the live bot:
              </div>
              <div className="flex flex-wrap gap-2">
                {[
                  { label: "FEES", desc: "Check balance" },
                  { label: "ATTENDANCE", desc: "Attendance %" },
                  { label: "PAID", desc: "Last receipt" },
                  { label: "HELP", desc: "Menu options" },
                ].map((chip) => (
                  <button
                    key={chip.label}
                    onClick={() => handleSend(chip.label)}
                    disabled={isTyping}
                    className="px-3 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-xs font-mono text-slate-200 transition-all active:scale-[0.98] flex items-center gap-1.5"
                  >
                    <span className="font-bold text-emerald-400">[{chip.label}]</span>
                    <span className="text-[11px] text-slate-400 hidden sm:inline">&bull; {chip.desc}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Telemetry Box */}
          <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-2 text-xs font-mono">
            <div className="flex items-center justify-between text-slate-400">
              <span>Webhook Intent:</span>
              <span className="text-blue-400 font-bold uppercase">{lastIntent}</span>
            </div>
            <div className="flex items-center justify-between text-slate-400">
              <span>Query Execution:</span>
              <span className="text-emerald-400 font-bold">{lastLatency}</span>
            </div>
            <div className="flex items-center justify-between text-slate-400">
              <span>Student Matched:</span>
              <span className="text-slate-200 font-bold">Ananya Roy (#101)</span>
            </div>
            <div className="flex items-center justify-between text-slate-400">
              <span>Security Isolation:</span>
              <span className="text-indigo-400 font-bold">PostgreSQL RLS Active</span>
            </div>
          </div>
        </div>

        {/* Right Pane: Simulated WhatsApp Handset Interface */}
        <div className="lg:col-span-7 bg-[#0b141a] p-4 sm:p-6 flex flex-col justify-between h-[520px]">
          {/* Handset Header */}
          <div className="p-3 bg-[#1f2c34] text-white rounded-2xl border border-slate-800 shadow-md flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-emerald-700/80 border border-emerald-400/30 flex items-center justify-center font-bold text-sm">
                AC
              </div>
              <div>
                <div className="font-bold text-sm flex items-center gap-1 text-white">
                  <span>Apex Coaching Classes</span>
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 inline" />
                </div>
                <div className="text-[10px] text-emerald-300/80 font-mono">
                  {isTyping ? "typing..." : "Official Business Account &bull; online"}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#111b21] text-slate-300 border border-slate-700/40">
                +91 98765 00000
              </span>
            </div>
          </div>

          {/* Chat Messages Log */}
          <div
            ref={chatScrollRef}
            className="flex-1 overflow-y-auto my-3 space-y-3 pr-1 scrollbar-thin scrollbar-thumb-slate-800"
          >
            <div className="text-center">
              <span className="text-[10px] font-mono text-slate-500 bg-[#182229] px-2.5 py-1 rounded-full border border-slate-800">
                End-to-end encrypted &bull; Meta WhatsApp Business API
              </span>
            </div>

            {messages.map((m) => {
              const isUser = m.sender === "user";
              return (
                <div
                  key={m.id}
                  className={`flex ${isUser ? "justify-end" : "justify-start"} animate-fade-in`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl p-3 text-xs leading-relaxed shadow-sm ${
                      isUser
                        ? "bg-[#005c4b] text-white rounded-br-none"
                        : "bg-[#202c33] text-slate-200 rounded-bl-none border border-slate-700/40"
                    }`}
                  >
                    <div className="whitespace-pre-line text-xs font-sans">
                      {isUser ? m.text : formatWhatsAppText(m.text)}
                    </div>
                    <div
                      className={`flex items-center gap-1 text-[9px] font-mono mt-1 ${
                        isUser ? "justify-end text-emerald-200/80" : "justify-end text-slate-400"
                      }`}
                    >
                      <span>{m.time}</span>
                      {isUser && <CheckCheck className="w-3 h-3 text-emerald-300" />}
                    </div>
                  </div>
                </div>
              );
            })}

            {isTyping && (
              <div className="flex justify-start">
                <div className="bg-[#202c33] text-slate-300 rounded-2xl rounded-bl-none px-3.5 py-2.5 border border-slate-700/40 flex items-center gap-1.5">
                  <div className="w-2 h-2 rounded-full bg-slate-400 animate-bounce" />
                  <div className="w-2 h-2 rounded-full bg-slate-400 animate-bounce [animation-delay:0.2s]" />
                  <div className="w-2 h-2 rounded-full bg-slate-400 animate-bounce [animation-delay:0.4s]" />
                </div>
              </div>
            )}
          </div>

          {/* Inbound Input Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-center gap-2 pt-2 border-t border-slate-800/80 shrink-0"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type FEES, ATTENDANCE, PAID or ask something..."
              disabled={isTyping}
              className="flex-1 bg-[#2a3942] border border-slate-700/60 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-emerald-500 font-sans"
            />
            <button
              type="submit"
              disabled={!input.trim() || isTyping}
              className="w-9 h-9 rounded-xl bg-[#00a884] hover:bg-[#029071] disabled:opacity-40 disabled:cursor-not-allowed text-white flex items-center justify-center transition-all active:scale-[0.96] shrink-0"
              aria-label="Send WhatsApp message"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
