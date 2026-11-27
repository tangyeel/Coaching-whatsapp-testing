// Central content model for CoachingPulse public pages.
// Copy is deliberately short. One idea per line. No invented metrics or testimonials.

export const BRAND_FACTS = {
  name: "CoachingPulse",
  plannedDomain: "coachingpulse.in",
  tagline: "WhatsApp operations for coaching institutes",
  gstNote: "Prices exclude 18% GST",
  trialNote: "14 days free. No card needed",
  effectiveLegalDate: "November 20, 2026",
};

export const HERO_COPY = {
  eyebrow: "Built for Indian coaching institutes",
  headlineTop: "Attendance and fees,",
  headlineItalic: "handled on WhatsApp",
  subheadline:
    "Mark the roll-call once. Absent notices and fee reminders reach parents on WhatsApp. No app for them to download.",
  primaryCta: { label: "Start free for 14 days", href: "/signup" },
  secondaryCta: { label: "See it in action", href: "#demo" },
  reassurance: "From ₹1,499/month · Cancel anytime",
  proofChips: ["Parents stay on WhatsApp", "Teachers never see fees"],
};

export const THREE_STEPS = [
  {
    number: "01",
    title: "Mark the roll-call",
    body: "Open the batch and tap only the students who are absent. Everyone else is present by default.",
  },
  {
    number: "02",
    title: "Parents hear at once",
    body: "Absent notices, fee reminders and receipts arrive in the WhatsApp chat they already check.",
  },
  {
    number: "03",
    title: "Print what you need",
    body: "A4 fee receipts and report cards on your own letterhead, ready to hand over.",
  },
];

export const FEATURES = [
  {
    icon: "attendance",
    title: "Attendance in seconds",
    body: "Roll-call on any phone. Holidays are skipped so no false absent messages go out.",
  },
  {
    icon: "fees",
    title: "Fee reminders on autopilot",
    body: "Nudges go out 7 days, 2 days before and on the due date. Record UPI, cash or bank payments.",
  },
  {
    icon: "marks",
    title: "Marks and report cards",
    body: "Upload marks from Excel and print clean term report cards for every student.",
  },
  {
    icon: "portal",
    title: "Portal for parents and students",
    body: "A simple read-only page for attendance, marks and receipts. No login chaos.",
  },
];

export const COMPARISON = {
  heading: "Parents ignore your app. They read WhatsApp.",
  leftTitle: "The usual parent app",
  leftPoints: [
    "Parents skip the download or delete it later.",
    "Fee blasts get muted or blocked.",
    "Your front desk still answers every balance call.",
  ],
  rightTitle: "CoachingPulse on WhatsApp",
  rightPoints: [
    "Nothing to install. Messages land where parents already are.",
    "Attendance, dues and receipts sent as one clear notice each.",
    "Replies for FEES, ATTENDANCE and PAID are answered automatically.",
  ],
};

export const HOME_FAQS = [
  {
    q: "Do I need a new phone number?",
    a: "Yes. Meta requires a number that is not already on WhatsApp. A spare SIM works, and we help with the setup.",
  },
  {
    q: "Can teachers see fees?",
    a: "No. Teachers only reach their own batches: attendance, marks and parent names. Fees stay with the admin.",
  },
  {
    q: "Will my messages run out?",
    a: "Each plan includes a monthly allowance, and your dashboard shows what is left. Messages pause at the limit and resume next month.",
  },
  {
    q: "Can I move my student list over?",
    a: "Yes. Upload your existing Excel sheet. Rows are checked before anything is saved.",
  },
  {
    q: "Is my data separate from other institutes?",
    a: "Yes. Every institute has its own private workspace. No other centre can see your students or money.",
  },
];

export const ROLE_SANDBOX_DATA = {
  instituteName: "Sankalp Science Academy",
  instituteSub: "Sample Simulation",
  students: [
    { id: 1, roll: "101", name: "Ananya Roy", parent: "Subhash Roy", phone: "+91 98765 43210", attendancePct: "92%", feeStatus: "Paid", initialStatus: "present" },
    { id: 2, roll: "102", name: "Rahul Verma", parent: "Pooja Verma", phone: "+91 98111 22334", attendancePct: "81%", feeStatus: "Due ₹3,499", initialStatus: "absent" },
    { id: 3, roll: "103", name: "Priya Patel", parent: "Kirit Patel", phone: "+91 98222 33445", attendancePct: "96%", feeStatus: "Paid", initialStatus: "present" },
    { id: 4, roll: "104", name: "Arjun Nair", parent: "Meera Nair", phone: "+91 98440 55112", attendancePct: "88%", feeStatus: "Due ₹3,499", initialStatus: "present" },
  ],
};
