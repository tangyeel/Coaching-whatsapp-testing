# AGENTS.md - Maintenance Guide for CoachingPulse

Rules for work in `E:\Whatsapp_Production\school-portal`.

## 1. Where Changes Live
- **Design tokens, print CSS, fonts:** `tailwind.config.js`, `app/globals.css`, `app/layout.js`
- **Plans and prices:** `lib/plans.js`, `lib/planLimits.mjs`
- **Public copy:** `lib/content.js`, `components/marketing/*`
- **Shared controls:** `components/ui/*`, `components/Navbar.js`, `components/Toast.js`
- **Receipts and report cards:** `components/InvoiceReceiptModal.js`, `components/ReportCardModal.js`,
  `lib/reportCardPdf.mjs`, `lib/reportCardLink.mjs`
- **Auth pages:** `components/auth/AuthShell.js`, `app/login`, `app/signup`, `app/forgot-password`,
  `app/reset-password`, `app/setup-password`, `app/activate`
- **Portals:** `app/dashboard` (Director), `app/teacher` (Faculty), `app/student` (Parent),
  `app/admin` (Platform Admin)
- **WhatsApp:** `lib/whatsapp.js`, `lib/whatsappDispatch.js`, `lib/quota.mjs`,
  `app/api/whatsapp/webhook/route.js`, `docs/WHATSAPP_TEMPLATES.md`

## 2. Design Rules
1. Dark only. Use the tokens: `bg-deep`, `bg-surface-1`, `bg-surface-2`, `bg-surface-3`,
   `text-light`, `text-light-muted`, `text-light-subtle`, `border-light/10`, `accent`, `danger`.
   Do not bring back the old Ink & Iris cream tokens or a light theme.
2. White-label pages and print use `.sheet-scope` (white paper, dark ink), not cream.
3. Font is Gabarito only. No serif, no italics, no monospace. Use `.tnum` for money and counts.
4. Mobile inputs are `text-base sm:text-sm min-h-[44px]`. Touch targets are 44px or more.
   Teacher roll-call rows are 56px.
5. No `transition-colors` on buttons. Use the shared press scale.
6. Do not animate layout properties. Use `transform`, `opacity`, `clip-path`, `mask`, `filter`.
   Every animation respects `prefers-reduced-motion`.
7. No `backdrop-blur`. Dialogs need `role="dialog"`, `aria-modal="true"`,
   `aria-labelledby`, Escape, focus trap and body lock.
8. `/teacher` never shows money, fees, invoices or dues.
9. Touch nothing in `E:\Whatsapp_Production\ui-backup-2026-12-12`. Do not weaken RLS.

## 3. Writing Rules
- No em dashes (`—`) in user-facing strings. No filler buzzwords.
- Do not invent customer names, testimonials, SLAs, uptime numbers, addresses or features.
- Keep `Sample` labels wherever sample data appears.
- Plans are yearly. Starter 14,999 (12,000 credits, 100 students, 5 batches),
  Growth 34,999 (36,000, 350, 20), Pro 69,999 (100,000, 1,000, unlimited). Prices exclude 18% GST.

## 4. Checks Before Pushing
```
npm test          # node --test tests/*.test.mjs
npm run lint      # next lint; known img and exhaustive-deps warnings
npm run build     # must exit 0 (stop the dev server first)
```
Never commit `.env`, `.env.local`, keys or tokens. `.env.example` holds names only.
Commit and push only when the user asks.

## 5. Commit Identity
- Author and committer must be `Aditya Goyal <adityagoyal016@gmail.com>`.
- Commit messages must not include Freebuff or any AI attribution footers
  (for example `Generated with Freebuff` or `Co-Authored-By: Freebuff`).
