# CoachingPulse Redesign Status

Status: shipped on `main` (UI overhaul, login redesign and plan docs).
This file records what changed and what is still open. Old plan text is in git history.

## What shipped

- Dark-only system: `--c-deep #010303`, `--c-light #F9F9EF`, `--c-accent #21CF44`.
  White-label and print sheets stay white paper with dark ink (`.sheet-scope`, `@media print`).
- One type family: Gabarito, two weights, tabular numerals. No serif, no italics.
  Theme toggle, theme script and `data-theme` are removed.
- Hero rebuilt as `components/marketing/HeroStory.js` with `public/hero/classroom-hero.jpg`.
  No mock dashboard or fake charts.
- Marketing: navbar, footer, sticky mobile CTA, pricing and plan ledger, estimator,
  FAQ, demo form, legal pages, not-found, error pages, OG image.
- Auth: shared `AuthShell` on login, signup, forgot, reset, setup and `/activate`.
  `/login` routes users to `/admin`, `/teacher`, `/student` or `/dashboard`.
  `/signup` is now an onboarding enquiry form, not self-serve account creation.
  `/api/auth/signup` returns 410.
- Portals: shared `PortalShell` with desktop rail, mobile bottom bar and `More` sheet.
  `/dashboard`, `/teacher`, `/student` and `/admin` use the new shell and tabs.
  Admin tabs are split into `components/admin/*`.
- Shared primitives in `components/ui/`: `HoldToConfirm`, `ProgressButton`,
  `ToggleSquash`, `PillGlide`, `SearchExpand`, `OriginMenu`, `StageFocus`,
  `IconSwap`, `Reveal`, `ConfirmDialog`, `PageHeader`, `Field`, `PulseConfirm`.
- Plans: three yearly plans (Starter, Growth, Pro) with credits instead of monthly sends.
  See `lib/plans.js` and `PRODUCT.md`.

## Still open

- Visual QA in a browser was not done for every screen. Check 390px and 1440px.
- The hero scroll story, reduced motion and keyboard paths need a manual pass.
- Live WhatsApp sending is blocked by the Meta WABA restriction.
- Missing local env: `REPORT_CARD_SECRET`, `RESEND_API_KEY`, shared Meta sender,
  webhook secrets and Telegram. See `.env.example`.

## Rules that did not change

- No em dashes in user-facing strings.
- Touch targets 44px or more. Teacher roll-call rows 56px.
- No `transition-colors` on buttons. No `backdrop-blur`.
- `/teacher` shows no money, fees, invoices or dues.
- Accessible dialogs: `role="dialog"`, `aria-modal="true"`, `aria-labelledby`,
  Escape closes, focus returns.
- Keep `ui-backup-2026-12-12` untouched. Do not weaken RLS.
- `npm run build` exits 0.
