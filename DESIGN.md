# DESIGN.md - CoachingPulse (Deccan Folio System)

Built from the shipped tokens and components in `E:\Whatsapp_Production\school-portal`.

## 1. Visual World & Palette (`tailwind.config.js`, `app/globals.css`)
- **Canvas (`--paper`):** `#FBF9F5` — Unbleached cotton stationery ground across marketing, auth, teacher, student, dashboard, and admin shells.
- **Elevated Sheet (`--sheet`):** `#FFFFFF` — Correspondence cards, interactive tables, forms, modals, and A4 printable sheets.
- **Recessed Well (`--well`):** `#F3EFE6` — Table headers, code/currency input prefixes (`+91`), summary slips, and secondary badges.
- **Ink Scale:**
  - `--ink`: `#181715` (`16.5:1` contrast on `--paper`)
  - `--ink-muted`: `#5C5852` (`6.6:1` contrast on `--paper`)
  - `--ink-subtle`: `#635E56` (`5.7:1` contrast on `--paper`, `5.2:1` on `--well`)
- **Hairline Rules:** `--rule` (`#E5E0D5`), `--rule-strong` (`#D2CBC0`).
- **Semantic Institutional Stamps:**
  - `--stamp`: `#1F4E3D` (`9.7:1` white-on-stamp contrast) & `--stamp-soft`: `#E9F2EE` (Primary CTAs, Present/Paid/Active badges)
  - `--ochre`: `#9A5B13` & `--ochre-soft`: `#FEF3C7` (Pending dues, Late, Holiday flags)
  - `--terracotta`: `#9A3412` & `--terracotta-soft`: `#FEE2E2` (Absent, Overdue, Destructive actions)
- **Two-Slot White-Label Contract (`lib/utils.js#getContrastInk`):** Institutes customize only `institute.logo_url` and `institute.banner_color`; crest text automatically switches between `#181715` and `#FFFFFF` using WCAG sRGB relative luminance (`L > 0.179`).

## 2. Typography (`app/layout.js`)
- **Editorial Serif (`font-serif` / `--font-serif`):** `Newsreader` (`400`, `500`, `600` + `italic`) for display headlines, institute letterheads, modal document titles, and margin-note remarks.
- **UI & Tabular Sans (`font-sans` / `--font-sans`):** `Inter` (variable) paired with `.tnum` (`font-variant-numeric: tabular-nums`) on all rupee figures, roll numbers, marks, percentages, and quotas.
- **Metadata Mono (`font-mono` / `--font-mono`):** `JetBrains Mono` (`400`, `500`, `600`) scoped strictly to receipt/invoice IDs, batch codes, plan badges, timestamps, and `+91` prefixes.

## 3. Motion & Interaction System (`app/globals.css`)
- **Durations & Easing:** `--dur-micro: 120ms`, `--dur-ui: 140ms`, `--dur-enter: 220ms`, `--ease-folio: cubic-bezier(0.2, 0.8, 0.2, 1)`.
- **Tactile Physics:** Buttons use `scale(0.985)` on `:active` (never override `button` transform transitions with `transition-colors`). Card hover lift (`.sheet-lift`) applies `translateY(-2px)` strictly inside `@media (hover: hover) and (pointer: fine)`.
- **Modal Isolation:** Modal overlays use opacity-only `.modal-fade` (preventing transform shifts on `fixed inset-0` dialogs), `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, and `Escape` dismissal.
- **Reduced Motion:** `@media (prefers-reduced-motion: reduce)` caps all durations and delays to `0.01ms` and suppresses scroll-smooth & hover transforms.

## 4. Mobile, Desktop & Print Rules
- **Mobile (`390px`):** Inputs use `text-base sm:text-sm min-h-[44px]` to prevent iOS Safari auto-zoom. Primary touch targets clear `>=44px` (`min-h-[56px]` on `/teacher` roll-call rows). `PhoneInputIN` (`components/ui/PhoneInputIN.js`) normalizes pasted `+91`/`0` prefixes and validates `^[6-9]\d{9}$` onBlur/onSubmit only.
- **Desktop (`1280px` / `1440px`):** Marketing sections share `max-w-7xl` rails; `/dashboard` pairs `fullWidth` `Navbar` with an `overflow-y-auto` persistent `lg:w-60` left rail and modal-guarded `Cmd+K` / `Ctrl+K` student jump.
- **Print (`@media print` in `app/globals.css`):** A4 portrait (`12mm` margin), unwraps `.print-wrapper` modal overlays to `position: static`, isolates `.printable-area`, and enforces `break-inside: avoid` via `.print-keep` (`InvoiceReceiptModal.js`, `ReportCardModal.js`, `/student`, `AdmitFormClient.js`).

## 5. Do and Do Not
- **Do:** Keep visible marketing copy factual inside `lib/content.js` and `lib/plans.js`. Keep teacher views (`/teacher`) strictly isolated from financial data. Lazy-load heavy client bundles (`xlsx` dynamic import) on interaction.
- **Do Not:** Reintroduce dark slate backgrounds (`bg-slate-950`), `backdrop-blur` panels, ambient gradient blobs, animated layout properties (`width`/`height`/`top`/`left`), U+2014 em dashes (`—`), or unverified metrics/testimonials.
