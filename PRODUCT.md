# PRODUCT.md - CoachingPulse

## Platform & Stack
- **Product Name:** CoachingPulse (target domain: `coachingpulse.in`, planned)
- **Repository:** `E:\Whatsapp_Production\school-portal`
- **Framework:** Next.js 14.2.3 (App Router) + React 18.3.1
- **Styling:** Tailwind CSS 3.4.3, `lucide-react` 0.383.0, `clsx`, `tailwind-merge`, `next/font/google` (zero new npm dependencies)
- **Backend & Integrations:** Supabase (PostgreSQL with Row Level Security + SSR Auth), WhatsApp delivery from the shared CoachingPulse number via Meta Cloud API by default, or an institute's own Gupshup app or Meta token in custom mode, manual subscription receipts and billing cycles, `xlsx` for roster and marks spreadsheets

## Users & Role Surfaces
1. **Coaching Institute Owners & Administrators (`/`, `/pricing`, `/signup`, `/dashboard`):** Manage batches, student enrollments, `.xlsx` imports, teachers, bulk invoicing, fee autopilot reminders, WhatsApp broadcasts/templates, and 2-slot white-label branding (logo + accent ink).
2. **Teachers & Faculty (`/teacher`, `/setup-password`):** Mobile-first classroom roll-call, holiday flags, marks entry (manual and `.xlsx`), and student report card preview. Strictly isolated from financial metrics and billing controls.
3. **Parents & Students (`/student`, `/admit/[instituteSlug]`, WhatsApp Auto-Desk):** Check attendance, download print-isolated A4 academic report cards and fee receipts, submit online admission inquiries, and query `FEES`, `ATTENDANCE`, `PAID`, and `HELP` directly on WhatsApp without installing a third-party app.
4. **Global Platform Admins (`/admin`):** Manage multi-tenant institute onboarding, subscription tiers, monthly WhatsApp quotas, Meta Phone Number IDs, and demo requests.

## Product Purpose
Operate daily Indian coaching institute administration (attendance, absent notifications, fee collection reminders, marks, report cards, and admissions) over an approved WhatsApp Business channel (shared CoachingPulse number by default; own Gupshup app or Meta number in custom mode) paired with calm, role-scoped web portals.

## Positioning (What Is True Without Invention)
- **Transparent INR Pricing (`lib/plans.js`):** Starter (`₹1,499/mo`, 500 msgs, 2 batches / 50 students), Growth (`₹3,499/mo`, 2,000 msgs, 10 batches / 250 students), Pro (`₹6,999/mo`, 5,000 msgs, unlimited batches & students), Enterprise (`₹14,999/mo`, 15,000+ msgs). `+ 18% GST` tax invoice clarity.
- **Fee Packages & GST Invoices:** Institutes save reusable fee packages (monthly, quarterly, half-yearly, yearly, one time) or raise a custom amount per student. When a GSTIN is saved in Settings, every invoice automatically adds GST at the configured rate and prints the breakdown; without a GSTIN no tax line appears at all.
- **Multi-Batch Students:** A child enrolled in Science and Maths belongs to both rosters independently, through `student_batches`, and still has one primary batch for messages and exports.
- **No Forced Parent App:** Works inside native WhatsApp that Indian parents already check daily, backed by a lightweight web portal for printable A4 report cards and fee receipts.
- **Zero-Financial-Clutter Teacher Isolation:** Teachers never see revenue numbers or pending dues on `/teacher`.
- **Two-Slot White-Label Parity:** Institutes add their crest logo and primary accent color once, automatically styling `/admit/[instituteSlug]`, `/student`, fee receipts, and report cards.

## Operating Context
- **Market:** Indian coaching centres, private tuitions, test-prep batches (Class 8-12, JEE/NEET/Foundation, commerce academies).
- **Primary Devices:** Institute owners on laptop (`1280px` / `1440px`) + mobile; teachers in classroom on Android phones (`390px` portrait); parents receiving WhatsApp links on mobile (`390x664` in-app browser) and printing A4 PDFs.

## Capabilities & Constraints
- No invented testimonials, client institute names, customer logos, stock photography, office addresses, GSTINs, or unverified telemetry (`99.8%`, `6x faster`, `1.1s`, `< 60s`, `24h` onboarding are banned).
- Sample simulation previews must be explicitly marked `Sample Simulation`.
- Public SSR marketing routes (`/`, `/pricing`, `/admit/[slug]`) use React Server Components wrapping focused Client Islands.
- No breaking changes to existing Supabase auth flows, form field contracts, API endpoints (`/api/**`), or database queries.

## Brand Commitments
- **Aesthetic Direction:** Warm Academic Craft - high-trust stationery and editorial clarity for Indian parents and coaching institutes.
- **Tactile & Honest UI:** Warm paper surfaces, archival charcoal ink, tabular numerals on every score and rupee amount, hairline ledgers, and clean A4 print parity.

## Evidence on Hand
- Full source codebase in `E:\Whatsapp_Production\school-portal` (14 page routes + 47 API route handlers).
- Verified research synthesis across 24 external direct, premium, adjacent, and acquisition benchmarks in `.bunshin/research/synthesis.md`.
- Harvested factual inventory and missing-facts boundaries in `.bunshin/harvest/`.

## Product Principles
1. Show real artifacts (roll-call slip, WhatsApp thread, fee receipt, report card) instead of decorative blobs or stock photos.
2. Separate self-serve trial (`/signup`) from guided walkthrough (`#demo`), never hiding INR prices behind demo gates.
3. Make teacher roll-call present-by-default and mobile-thumb ergonomic.
4. Keep `/admit/[instituteSlug]` and `/student` clean, chrome-free institute stationery.

## Accessibility & Inclusion
- Minimum contrast >= 4.5:1 body text, >= 3:1 large text and hairline controls.
- Mobile inputs >= `16px` (`text-base sm:text-sm`) to prevent iOS Safari zoom; touch targets >= `44x44px` (`48px` on primary roll-call rows).
- Unified `+91` phone input (`inputMode="numeric"`, `onBlur`/`onSubmit` validation only).
- Explicit `prefers-reduced-motion` degradation in CSS.
- Full keyboard focus indicators (`:focus-visible`) on every control.

## Must Never Be Invented (Strict Boundary)
- Customer testimonials, partner logos, review counts (`aggregateRating`), unverified SLA latencies or fee recovery multipliers, physical street addresses, support phone numbers, or founding years.
