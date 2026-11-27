# AGENTS.md - Maintenance Guide for CoachingPulse

Follow these rules when updating UI, copy, pricing, or workflows in `E:\Whatsapp_Production\school-portal`.

## 1. Where Changes Live
- **Design Tokens & Print CSS:** `tailwind.config.js`, `app/globals.css`, `app/layout.js`
- **Truthful Public Copy & Pricing:** `lib/content.js`, `lib/plans.js`, `app/opengraph-image.js`
- **Shared Controls & Modals:** `components/ui/PhoneInputIN.js`, `components/Navbar.js`, `components/Toast.js`, `components/InvoiceReceiptModal.js`, `components/ReportCardModal.js`, `components/ExcelStudentImportModal.js`, `components/charts/AttendanceAnalyticsView.js`
- **Marketing & Public Pages:** `app/page.js`, `app/pricing/page.js`, `components/marketing/*`
- **Auth & Admission Pages:** `app/login/page.js` (+ `layout.js`), `app/signup/page.js` (+ `layout.js`), `app/forgot-password/page.js`, `app/reset-password/page.js`, `app/setup-password/page.js`, `app/admit/[instituteSlug]/page.js` + `components/AdmitFormClient.js`
- **Role Portals:** `app/dashboard/page.js` (Institute Director), `app/teacher/page.js` (Faculty), `app/student/page.js` (Student & Parent), `app/admin/page.js` (Global Platform Admin)

## 2. Design & Accessibility Rules
1. Stay on the **Ink & Iris** palette (`bg-paper`, `bg-sheet`, `bg-well`, `text-ink`, `text-ink-muted`, `text-ink-subtle`, `border-rule`, `stamp` + `iris`, `ochre`, `terracotta`). Never hardcode `bg-slate-900`/`950` or glass `backdrop-blur` overlays. `stamp` is indigo (primary), `iris` is violet (accent), `ochre` amber (pending/late), `terracotta` rose (absent/overdue).
2. Keep mobile form inputs at `text-base sm:text-sm min-h-[44px]` and icon/action buttons `>=44px` on `<sm`.
3. Do not add `transition-colors` on `<button>` elements (use `globals.css` button transitions so `:active` scale press remains crisp).
4. Never animate layout properties (`width`, `height`, `top`, `left`); use `scaleX` / `scaleY` or `transform` / `opacity`. Marketing entrances use `components/ui/Reveal.js` (`.reveal` / `.is-visible`) or the `.hero-rise` CSS class; every new animation must stay inside the existing `prefers-reduced-motion` guards.
5. Keep all modals accessible: `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, `Escape` handler, and `.modal-fade` opacity backdrop.
6. Never leak financial metrics or billing controls into `app/teacher/page.js`.

## 3. Writing & Truth Rules
- Never invent customer names, testimonials, case study metrics, SLA timings, unverified Meta per-message rupee figures, office street addresses, or fallback features not backed by `app/api/**`.
- Avoid `U+2014` em dashes (`—`) and filler buzzwords (`Revolutionize`, `Seamless`, `Supercharge`, `Next-Gen`).
- Keep `Sample Simulation` or `Sample Specimen` labels clear wherever preview data appears.

## 4. Verification Before Pushing
1. Run `npm run build` in `E:\Whatsapp_Production\school-portal` and confirm exit code 0 across all 33 routes.
2. Verify no forbidden tokens/tells slipped in (`backdrop-blur`, `slate-9`, unverified claims).
3. Push to GitHub when ready:
   ```powershell
   cd E:\Whatsapp_Production\school-portal
   git status
   git add -A
   git commit -m "feat: CoachingPulse Deccan Folio UI overhaul"
   git push origin main
   ```
