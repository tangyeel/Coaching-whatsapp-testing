// Central content model for CoachingPulse public pages.
// Copy is deliberately short. One idea per line. No invented metrics or testimonials.

export const BRAND_FACTS = {
  legalEntity: process.env.NEXT_PUBLIC_LEGAL_ENTITY || "Helion Labs",
  name: process.env.NEXT_PUBLIC_PRODUCT_NAME || "CoachingPulse",
  plannedDomain: process.env.NEXT_PUBLIC_DOMAIN || "coachingpulse.in",
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@coachingpulse.in",
  supportPhone: process.env.NEXT_PUBLIC_SUPPORT_PHONE || "+91 73000 21978",
  businessAddress: process.env.NEXT_PUBLIC_BUSINESS_ADDRESS || "India",
  udyamNumber: process.env.NEXT_PUBLIC_UDYAM_NO || "",
  tagline: "WhatsApp operations for coaching institutes",
  gstNote: "Prices exclude 18% GST",
  trialNote: "Guided onboarding by our team",
  effectiveLegalDate: "December 22, 2026",
};

export const HERO_COPY = {
  eyebrow: "Built for Indian coaching institutes",
  headlineTop: "Attendance and fees,",
  headlineBottom: "handled on WhatsApp.",
  subheadline:
    "Mark roll-call once. Parents get absent notices and fee reminders on WhatsApp. No app to download.",
  primaryCta: { label: "Enquire now · from ₹14,999/yr", href: "/signup" },
  secondaryCta: { label: "See a walkthrough", href: "#demo" },
  specs: ["3 yearly plans", "12,000 to 100,000 credits/yr", "7d / 2d / due reminders", "0 parent apps"],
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
  rightTitle: `${BRAND_FACTS.name} on WhatsApp`,
  rightPoints: [
    "Nothing to install. Messages land where parents already are.",
    "Attendance, dues and receipts sent as one clear notice each.",
    "Replies for FEES, ATTENDANCE, PAID and REPORT are answered automatically.",
  ],
};

export const HOME_FAQS = [
  {
    q: "Do I need a new phone number?",
    a: `Not to start. Starter and Growth send through the shared ${BRAND_FACTS.name} sender so you can launch without a new SIM. On Pro, you can connect your own number if you prefer.`,
  },
  {
    q: "Can teachers see fees?",
    a: "No. Teachers only reach their own batches: attendance, marks and parent names. Fees stay with the admin.",
  },
  {
    q: "Will my credits run out?",
    a: "Each yearly plan includes a credit allowance, and your dashboard shows what is left. Sends pause at the limit and resume on renewal or upgrade.",
  },
  {
    q: "Can I move my student list over?",
    a: "Yes. Upload your existing Excel sheet. Rows are checked before anything is saved.",
  },
  {
    q: "Is my data separate from other institutes?",
    a: "Yes. Every institute has its own private workspace. No other centre can see your students or money.",
  },
  {
    q: "How do parents opt in or opt out of WhatsApp messages?",
    a: "Institutes collect parent consent during student admission or enrollment before sending attendance, marks, or fee updates. Parents can opt out anytime by replying STOP on WhatsApp, notifying their institute office, or emailing our support address.",
  },
  {
    q: "What is the cancellation and refund policy for yearly plans?",
    a: "You can cancel renewal anytime before your next yearly date. Access continues through the end of your paid year, and you can export all student, attendance, marks, and fee records as CSV/Excel. Verified duplicate payments are refunded within 7-10 business days.",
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
