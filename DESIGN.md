# DESIGN.md - CoachingPulse (Ink & Iris System)

Built from the shipped tokens and components in `E:\Whatsapp_Production\school-portal`.

## 1. Visual World & Palette (`tailwind.config.js`, `app/globals.css`)
- **Canvas (`--paper`):** `#F1F3FB` — Cool gallery ground across marketing, auth, teacher, student, dashboard, and admin shells.
- **Elevated Sheet (`--sheet`):** `#FFFFFF` — Cards, interactive tables, forms, modals, and A4 printable sheets.
- **Recessed Well (`--well`):** `#ECEEF8` — Table headers, code/currency input prefixes (`+91`), summary slips, and secondary badges.
- **Ink Scale:**
  - `--ink`: `#0D1224` (`17.6:1` contrast on `--paper`)
  - `--ink-muted`: `#4B5369` (`7.4:1` contrast on `--paper`)
  - `--ink-subtle`: `#5C6478` (`5.9:1` contrast on `--paper`, `5.4:1` on `--well`)
- **Hairline Rules:** `--rule` (`#E2E5F1`), `--rule-strong` (`#CCD2E4`).
- **Semantic Accents:**
  - `--stamp`: `#4F46E5` indigo (`6.3:1` white-on-stamp contrast) & `--stamp-soft`: `#EDEEFF` (Primary CTAs, Present/Paid/Active badges)
  - `--iris`: `#7C3AED` violet & `--iris-soft`: `#F4EBFF` (Gradient accents, secondary highlights)
  - `--ochre`: `#B45309` & `--ochre-soft`: `#FEF5E7` (Pending dues, Late, Holiday flags)
  - `--terracotta`: `#E11D48` & `--terracotta-soft`: `#FFE7ED` (Absent, Overdue, Destructive actions)
- **Theme Mechanism:** Every colour is a space-separated RGB channel (`--c-paper: 241 243 251`) consumed by `tailwind.config.js` as `rgb(var(--c-*) / <alpha-value>)`, so opacity utilities keep working and a theme is a number swap. `app/globals.css` keeps hex aliases (`--paper: rgb(var(--c-paper))`) for hand-written rules.
- **Dark Theme (`[data-theme="dark"]`):** `#0B0D19` canvas, `#141727` sheet, `#1C2033` well, ink `#E7EAF6` (`13:1` on sheet). Brand hues deliberately stay at their daylight values because they are solid surfaces under white labels and inside gradients; accent *text* uses the `-ink` variants (`text-stamp-ink` `#A5B4FC`, `text-ochre-ink` `#FBBF24`, `text-terracotta-ink` `#FB7185`, `text-iris-ink` `#C4B5FD`) which are lifted for AA contrast. Never write `text-stamp` for accent text: it is the surface token.
- **Theme Switch:** `components/ui/ThemeToggle.js` flips `data-theme` + `color-scheme` + `theme-color` and persists to `localStorage["cp-theme"]`. `app/layout.js` ships a blocking inline script so a dark-mode user never sees a white flash; `suppressHydrationWarning` on `<html>` covers the pre-hydration attribute. Print always resolves to paper white through a `@media print` token reset.
- **Two-Slot White-Label Contract (`lib/utils.js#getContrastInk`):** Institutes customize only `institute.logo_url` and `institute.banner_color`; crest text automatically switches between `#0D1224` and `#FFFFFF` using WCAG sRGB relative luminance (`L > 0.179`).

## 2. Typography (`app/layout.js`)
- **Editorial Serif (`font-serif` / `--font-serif`):** `Newsreader` (`400`, `500`, `600` + `italic`) for display headlines, institute letterheads, modal document titles, and margin-note remarks.
- **UI & Tabular Sans (`font-sans` / `--font-sans`):** `Inter` (variable) paired with `.tnum` (`font-variant-numeric: tabular-nums`) on all rupee figures, roll numbers, marks, percentages, and quotas.
- **Metadata Mono (`font-mono` / `--font-mono`):** `JetBrains Mono` (`400`, `500`, `600`) scoped strictly to receipt/invoice IDs, batch codes, plan badges, timestamps, and `+91` prefixes.

## 3. Motion & Interaction System (`app/globals.css`)
- **Durations & Easing:** `--dur-micro: 120ms`, `--dur-ui: 160ms`, `--dur-enter: 240ms`, `--dur-reveal: 620ms`, `--ease-folio: cubic-bezier(0.16, 0.84, 0.24, 1)`.
- **Entrances:** `.hero-rise` is pure CSS (plays before hydration); `components/ui/Reveal.js` adds `.is-visible` via `IntersectionObserver` with a `--reveal-delay` stagger. `.reveal` only hides content under `prefers-reduced-motion: no-preference`, and `layout.js` ships a `<noscript>` override so the page never strands content.
- **Ambient Motion:** `.hero-aurora` drifts two blurred colour fields with `transform` only; `.float-y` lifts the hero demo; `.pulse-dot` marks the live eyebrow. `.cta-sheen` sweeps a gradient across primary CTAs on pointer hover only.
- **Tactile Physics:** Buttons use `scale(0.985)` on `:active` (never override `button` transform transitions with `transition-colors`). Card hover lift (`.sheet-lift`) applies `translateY(-4px)` strictly inside `@media (hover: hover) and (pointer: fine)`.
- **Modal Isolation:** Modal overlays use opacity-only `.modal-fade` (preventing transform shifts on `fixed inset-0` dialogs), `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, and `Escape` dismissal.
- **Reduced Motion:** `@media (prefers-reduced-motion: reduce)` caps all durations and delays to `0.01ms` and suppresses scroll-smooth & hover transforms.

## 4. Mobile, Desktop & Print Rules
- **Mobile (`390px`):** Inputs use `text-base sm:text-sm min-h-[44px]` to prevent iOS Safari auto-zoom. Primary touch targets clear `>=44px` (`min-h-[56px]` on `/teacher` roll-call rows). `PhoneInputIN` (`components/ui/PhoneInputIN.js`) normalizes pasted `+91`/`0` prefixes and validates `^[6-9]\d{9}$` onBlur/onSubmit only.
- **Desktop (`1280px` / `1440px`):** Marketing sections share `max-w-7xl` rails; `/dashboard` pairs `fullWidth` `Navbar` with an `overflow-y-auto` persistent `lg:w-60` left rail and modal-guarded `Cmd+K` / `Ctrl+K` student jump.
- **Print (`@media print` in `app/globals.css`):** A4 portrait (`12mm` margin), unwraps `.print-wrapper` modal overlays to `position: static`, isolates `.printable-area`, and enforces `break-inside: avoid` via `.print-keep` (`InvoiceReceiptModal.js`, `ReportCardModal.js`, `/student`, `AdmitFormClient.js`).

## 4a. Abuse Limits (`lib/rateLimit.mjs`)
- **Never key a limit on the network for signed-in work.** Ten teachers share one staff-room IP; every authenticated limit is keyed on `user.id` (`messages:send` 600/hour, `messages:broadcast` 60/hour), so one teacher's roll-call never throttles another's.
- **Anonymous forms** (`/api/admit`, `/api/demo-requests`) are the only IP-keyed paths, and their ceilings sit above a busy front desk: 12 admissions per 10 minutes per network, 3 per hour per parent number, 8 demo requests per hour.
- Rejections return `429` with `Retry-After` and calm, actionable copy; the store is per instance, so it is a brake, not a quota. The WhatsApp monthly quota remains the hard ceiling.
- The Meta webhook fails closed: no `WHATSAPP_VERIFY_TOKEN` means no handshake, and a configured `META_APP_SECRET` makes an unsigned POST a `403` (verified with `crypto.timingSafeEqual`).

## 5. Do and Do Not
- **Do:** Keep visible marketing copy factual inside `lib/content.js` and `lib/plans.js`. Keep teacher views (`/teacher`) strictly isolated from financial data. Lazy-load heavy client bundles (`xlsx` dynamic import) on interaction.
- **Do Not:** Reintroduce dark slate backgrounds (`bg-slate-950`), `backdrop-blur` panels, animated layout properties (`width`/`height`/`top`/`left`), U+2014 em dashes (`—`), or unverified metrics/testimonials.

## 6. Portal Surfaces (`/dashboard`, `/admin`, `/teacher`, `/student`)
- **One sheet language:** every in-app card uses the `.panel` (12px radius, `--rule` hairline, `shadow-sheet`) or `.panel-strong` (modal and emphasis surfaces, `shadow-sheet-lg`) component class from `app/globals.css`. Both live in `@layer components`, so a utility such as `hover:bg-well` or `border-l-[3px]` still overrides them.
- **Never rebuild a card by hand:** `bg-white border rounded-lg shadow-2xl` is retired. Reach for `.panel`, add padding utilities, and keep the radius at `rounded-xl` so dashboards read as the same product as the marketing and auth pages.
- **Section eyebrows:** `.panel-eyebrow` gives the mono, tracked-out indigo label used above serif section titles.
- **One primary button:** every commit action uses `.btn-solid` (indigo to violet gradient, `shadow-glow` on the active tab). Never hand-roll `bg-stamp hover:bg-stamp-hover` again; secondary actions stay `bg-sheet` or `bg-paper` with a `--rule-strong` border.
- **One tab scheme:** segmented tab strips share a `bg-well` track with `rounded-xl` and a solid indigo active pill (`bg-stamp text-white shadow-glow`). The dashboard's `lg` side rail is the only place a white pill with an indigo left rule is allowed, because it is a navigation rail rather than a tab strip.
- **Modal chrome:** header bars are `px-5 py-4 bg-paper border-b border-rule`, bodies scroll, footers sit on `bg-paper border-t border-rule` with the primary action right-aligned.
- **Role chrome:** each portal keeps a single `h-16` `Navbar` with a 44px sign-out target and one role chip; `/student` keeps its own white-label letterhead because it is the public-facing record.

## 7. Dialogs, Loading and Marketing Rhythm
- **One keyboard contract:** every dialog passes `isOpen`/`onClose` to `components/ui/useDialogKeys.js`. It owns Escape, the Tab trap, body scroll lock and returning focus to the trigger. Do not hand-write another `window.addEventListener("keydown", ...)` for Escape, and keep `role="dialog"`, `aria-modal="true"` and `aria-labelledby` on whichever element should trap focus.
- **Loading is a skeleton, not a spinner:** routes render `app/<route>/loading.js` and the four portals return `PortalSkeleton` while their client data loads. Skeletons keep the `h-16` bar and the `max-w-6xl` column so nothing jumps when the ledger arrives. `.skeleton` is the only placeholder fill.
- **Long ledgers paginate:** anything that can grow without bound (fee invoices, message outbox) renders through `TablePager` with 20 to 25 rows per page, and paging resets when a filter changes.
- **Marketing rhythm:** `--paper` is a tinted canvas (`#F1F3FB`), never pure white. The hero uses `.hero-canvas`, feature sections use `.section-tint`, emphasis cards use `.card-iris`, and the product screenshot sits in a one-pixel `.demo-frame` gradient. Keep at least one tinted section between two white ones so the page reads as bands, not a blank sheet.
