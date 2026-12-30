import {planDefaults} from "./planDefaults.mjs";
import {REMINDER_DESCRIPTION} from "./whatsappAlerts.mjs";
// Central yearly plan tiers, credit allowances, and pricing constants.
// 1 credit = 1 utility template message. An announcement costs 8 credits.
// Announcements are paused for now, so only premade utility templates send.
export const PLANS = {
  starter: {
    tier: "starter",
    label: "Starter",
    name: "Starter Plan",
    ...planDefaults.starter,
    description: "Yearly plan for small tuitions and individual tutors.",
    features: [
      "Up to 5 Batches & 100 Students",
      "1 credit per utility alert",
      "Attendance alerts, fee reminders & receipts",
      "Teacher Portal Access",
      "Shared WhatsApp Sender Setup",
      "Utility templates only (announcements paused)",
    ],
    highlight: false,
    badge: null,
  },
  growth: {
    tier: "growth",
    label: "Growth",
    name: "Growth Plan",
    ...planDefaults.growth,
    description: "Yearly plan for growing coaching centres with several teachers.",
    features: [
      "Up to 20 Batches & 350 Students",
      "1 credit per utility alert",
      REMINDER_DESCRIPTION,
      "Student Excel Import & Batch Transfers",
      "White-Label Branding (Logo & Accent)",
      "Shared WhatsApp Sender Setup",
    ],
    highlight: true,
    badge: "Most Popular",
  },
  pro: {
    tier: "pro",
    label: "Pro",
    name: "Pro Institute",
    ...planDefaults.pro,
    description: "Yearly plan for established institutes and academies.",
    features: [
      "Up to 1,000 Students & Unlimited Batches",
      "1 credit per utility alert",
      "Batch-Wise Bulk Invoicing",
      "Print-Isolated Report Cards & Receipts",
      "Own Meta WhatsApp Number Setup",
      "Guided WhatsApp Number Setup",
    ],
    highlight: false,
    badge: "For large academies",
  },
};

export const PLAN_LIST = [PLANS.starter, PLANS.growth, PLANS.pro];

// Old accounts may still carry the retired enterprise tier. Treat them as Pro
// until an operator moves them to one of the three yearly plans.
const LEGACY_TIER_ALIASES = { enterprise: "pro" };

export function getPlanDetails(tier) {
  if (PLANS[tier]) return PLANS[tier];
  const mapped = LEGACY_TIER_ALIASES[tier];
  return mapped ? PLANS[mapped] : PLANS.starter;
}

export function isKnownPlanTier(tier) {
  return Boolean(PLANS[tier]);
}
