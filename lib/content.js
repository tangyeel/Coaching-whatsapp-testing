// Central typed content model for CoachingPulse public pages.
// All factual pricing comes directly from lib/plans.js; no invented metrics, claims, or testimonials.

export const BRAND_FACTS = {
  name: "CoachingPulse",
  plannedDomain: "coachingpulse.in",
  tagline: "WhatsApp Operations OS for Indian Coaching Institutes",
  gstNote: "Applicable taxes (18% GST) apply per plan",
  trialNote: "14-day workspace trial · Zero setup fee",
  effectiveLegalDate: "November 20, 2026",
};

export const HERO_COPY = {
  eyebrow: "Official Meta Cloud API · Indian Coaching OS",
  headlinePrefix: "WhatsApp Attendance, Fee Reminders & ",
  headlineItalic: "Report Cards",
  headlineSuffix: " for Coaching Institutes.",
  subheadline:
    "Teachers save batch roll-calls from their phone and dispatch absent parent alerts on WhatsApp, while administrators manage fee autopilot and printable stationery.",
  primaryCta: { label: "Start 14-Day Free Trial", href: "/signup" },
  secondaryCta: { label: "Book 15-Min Walkthrough", href: "#demo" },
  reassurance:
    "No parent app download required · Plans from ₹1,499/mo + GST · Sample sandbox below",
  capabilityChips: [
    "Meta Utility Messaging",
    "Private Per-Institute Data",
    "Transparent INR Tiers",
  ],
};

export const OPERATIONAL_PILLARS = [
  {
    key: "attendance",
    kicker: "Classroom Roll-Call",
    title: "Present-by-default roll call & parent absent notices",
    summary:
      "Teachers open their assigned batch, tap only the few students who are absent or mark a holiday, and save. A quick action dispatches structured WhatsApp absent alerts to guardians.",
    details: [
      "Zero student fee data exposed on teacher accounts",
      "Batch-scoped attendance analytics & calendar tracking",
      "Holiday toggle prevents false absent messages",
    ],
  },
  {
    key: "fees",
    kicker: "Fee Recovery Ledger",
    title: "7-day, 2-day & due-date fee reminders on autopilot",
    summary:
      "Generate batch invoices once and let the daily scheduler nudge pending dues ahead of the due date. Log UPI, cash, or bank fee payments and issue clean A4 receipts, with Razorpay built in for institute plan billing.",
    details: [
      "Automated reminders at 7 days, 2 days, and due date",
      "Itemized printable A4 fee receipts with your logo",
      "CSV and Excel fee export for accounting",
    ],
  },
  {
    key: "academics",
    kicker: "Academic Correspondence",
    title: "Subject marks, .xlsx uploads & stationery report cards",
    summary:
      "Import rosters from Excel in seconds, enter test scores manually or via spreadsheet, and print clean academic report cards styled with your coaching centre's letterhead.",
    details: [
      "Dedicated parent & student read-only portal (/student)",
      "Online admission form branded per institute slug",
      "Reversible soft deletes protect rosters from mistakes",
    ],
  },
];

export const WHATSAPP_COMPARISON = {
  heading: "Why parents read WhatsApp, not another coaching app",
  subheading:
    "Generic ERPs ask parents to install a separate mobile app, remember a password, and enable push notifications. CoachingPulse works inside the WhatsApp inbox parents check every day.",
  appBlasterTitle: "Forced App Portals",
  appBlasterPoints: [
    "Parents ignore installation links or uninstall apps to save phone storage.",
    "Broadcast fee blasts categorized as marketing carry higher per-message Meta rates and risk parent blocks.",
    "Front desk staff still answer daily calls asking for fee balances and last receipt dates.",
  ],
  pulseTitle: "CoachingPulse Utility Correspondence",
  pulsePoints: [
    "Zero app downloads. Parents read absent alerts, dues, and receipts in native WhatsApp.",
    "Uses structured Meta Utility messaging rather than promotional marketing blasts, keeping business numbers clean.",
    "Built-in inbound auto-desk answers FEES, ATTENDANCE, PAID, and HELP replies automatically.",
  ],
};

export const HOME_FAQS = [
  {
    q: "Do I need a separate phone number for Meta WhatsApp automation?",
    a: "Yes. Meta WhatsApp Cloud API requires a phone number that is not currently registered on a personal WhatsApp app. A fresh SIM card or dedicated landline works cleanly, and we assist during OTP verification.",
  },
  {
    q: "How does the Fee Reminder Autopilot decide when to message parents?",
    a: "Each invoice carries a due date. Our scheduled cron checks pending invoices daily and sends polite Meta Utility WhatsApp reminders 7 days before, 2 days before, and on the due date itself.",
  },
  {
    q: "Can teachers view institute revenue or other batches' students?",
    a: "No. Teacher accounts are scoped strictly to their assigned batches and only expose attendance, marks, and student contact names. Fee ledgers, invoices, and Meta API tokens stay restricted to Institute Admins.",
  },
  {
    q: "What happens if our monthly WhatsApp message allowance is exhausted?",
    a: "Your live message allowance meter is always visible in your admin dashboard. If an institute reaches its monthly limit, WhatsApp sends pause cleanly with a quota notification until the monthly reset or a plan upgrade.",
  },
  {
    q: "Can we migrate existing student lists from Excel spreadsheets?",
    a: "Yes. Both student rosters and subject test marks accept standard .xlsx uploads with pre-import row validation before saving records.",
  },
  {
    q: "Is each coaching institute's data isolated from other institutes?",
    a: "Yes. CoachingPulse runs on PostgreSQL Row Level Security (RLS) so every batch, student profile, attendance log, and financial record is strictly isolated to its own institute.",
  },
];

export const ROLE_SANDBOX_DATA = {
  instituteName: "Sankalp Science Academy",
  instituteSub: "Sample Simulation · Simulated Institute Preview",
  students: [
    { id: 1, roll: "101", name: "Ananya Roy", parent: "Subhash Roy", phone: "+91 98765 43210", attendancePct: "92%", feeStatus: "Paid", initialStatus: "present" },
    { id: 2, roll: "102", name: "Rahul Verma", parent: "Pooja Verma", phone: "+91 98111 22334", attendancePct: "81%", feeStatus: "Due ₹3,499", initialStatus: "absent" },
    { id: 3, roll: "103", name: "Priya Patel", parent: "Kirit Patel", phone: "+91 98222 33445", attendancePct: "96%", feeStatus: "Paid", initialStatus: "present" },
    { id: 4, roll: "104", name: "Arjun Nair", parent: "Meera Nair", phone: "+91 98440 55112", attendancePct: "88%", feeStatus: "Due ₹3,499", initialStatus: "present" },
  ],
};
