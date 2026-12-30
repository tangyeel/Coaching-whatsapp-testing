# PRODUCT.md - CoachingPulse

## Platform and Stack
- **Product:** CoachingPulse (Helion Labs). Planned domain: `coachingpulse.in`.
- **Repo:** `E:\Whatsapp_Production\school-portal`
- **Stack:** Next.js 14.2 (App Router), React 18, Tailwind CSS 3.4, `lucide-react`,
  `next/font/google` Gabarito. Supabase Postgres with RLS and Auth.
- **WhatsApp:** shared CoachingPulse Meta number by default; own Gupshup app or own Meta
  number in custom mode. `xlsx` for roster and marks imports.

## Users and Surfaces
1. **Institute owners (`/`, `/pricing`, `/signup`, `/dashboard`):** `/signup` sends an
   onboarding enquiry. The operator provisions the institute from `/admin`, then the owner
   signs in at `/login`.
2. **Teachers (`/teacher`, `/setup-password`, `/activate`):** roll-call, holiday flag, marks
   entry and report card preview. No money, fees or billing.
3. **Parents and students (`/student`, `/admit/[instituteSlug]`, WhatsApp replies):**
   attendance, printable A4 report card and fee receipts, admission form, and replies for
   fees, attendance, report card, receipts and help.
4. **Platform admin (`/admin`):** tenants, payments, alerts, analytics, messaging metrics,
   operator bot, demo requests, audit log.

## Plans (yearly, prices exclude 18% GST)
`lib/plans.js` is the source of truth. Price is in INR per year.

| Plan | Price | Credits | Students | Batches |
| --- | --- | --- | --- | --- |
| Starter | 14,999 | 12,000 | 100 | 5 |
| Growth | 34,999 | 36,000 | 350 | 20 |
| Pro | 69,999 | 100,000 | 1,000 | unlimited |

- 1 credit = 1 utility template message. An announcement costs 8 credits and is paused.
- Plan limits live in `lib/planLimits.mjs`. Legacy `enterprise` accounts map to Pro.
- Billing is by invoice, UPI or bank transfer. No online checkout.

## Core Features
- Attendance with holiday exclusion, absent alerts and parent replies.
- Marks entry and Excel import. Report card PDF links signed for 7 days (Latin text only).
- Student roster, Excel import, multi-batch membership and audited batch transfers.
- Fee packages, GST invoices when a GSTIN is set, payments and receipts, fee reminder cron.
- Two-slot white label: logo and accent color for admission, student, receipts and report cards.
- Opt-out list, per-institute daily send cap, rate limits and cron heartbeat in `cron_runs`.

## Look and Feel
Dark only: deep `#010303`, light `#F9F9EF`, accent `#21CF44`. Gabarito type.
White-label pages and print use white paper with dark ink. See `DESIGN.md`.

## Boundaries
- No invented customer names, testimonials, SLAs, uptime numbers, addresses or metrics.
- No new login methods. No parent app.
- Keep `/teacher` free of financial data.
- Keep existing API field names, routes and RLS. For details see `AGENTS.md`.

## Portal changes awaiting pilot

Directors can review applications and grant guardian access. Teachers can inspect each assigned batch and open a pupil’s report for a month, April–March academic year or custom range. Attendance divides present records by recorded teaching sessions. Missing attendance stays unrecorded. Marks use total earned over total possible and retain zero scores.
