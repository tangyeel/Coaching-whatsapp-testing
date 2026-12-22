# DESIGN.md - CoachingPulse Visual System

Reflects the shipped tokens and components in `school-portal/`.

## 1. Palette (`tailwind.config.js`, `app/globals.css`)
One dark theme across marketing, auth, teacher, dashboard, and global admin. Print and white-label stationery sheets use `.sheet-scope` (white paper, dark ink).

- **Deep Canvas (`--c-deep`):** `#010303` (page canvas, footer plinth, shadows)
- **Surfaces:**
  - `--c-surface-1`: `#121817` (panels, modals, elevated sheets)
  - `--c-surface-2`: `#1C2321` (inputs, hover plates, recessed bands)
  - `--c-surface-3`: `#2A3230` (skeletons, track backgrounds)
- **Text:**
  - `--c-light`: `#F9F9EF` (primary text, solid primary buttons)
  - `--c-light-muted`: `#ADB3A9` (secondary copy, descriptions, eyebrows)
  - `--c-light-subtle`: `#7E867F` (captions, placeholders, timestamps)
- **Accent & Semantic:**
  - `--c-accent`: `#21CF44` (active indicators, focus rings, status marks)
  - `--c-accent-hover`: `#45DE63`
  - `--c-accent-soft`: `#0F2417`
  - `--c-danger`: `#E5484D` (destructive actions, absent/overdue states)
  - `--c-danger-soft`: `#2A1517`
- **White-label & Print (`.sheet-scope`, `@media print`):**
  - Resets surface tokens to `#FFFFFF` / `#F6F7F5` and ink to `#0B0F0F`.
  - Institute brand color is restricted to top rules, crests, and contrast-checked badges via `getContrastInk()`.

All primary text/background pairs are verified by `node scripts/check-contrast.mjs`.

## 2. Typography (`app/layout.js`, `tailwind.config.js`)
- Single variable family: `Gabarito` (`400..900` via `next/font/google`, mapped to `--font-display`).
- Tabular figures: apply `.tnum` to money, counts, roll numbers, marks, dates, and quotas.
- No italic accents and no monospace font dependency.
- Uppercase micro labels (`11px`, `0.12em` tracking) for eyebrows and table headers.

## 3. Shared Layout & Interaction Primitives (`components/ui/`, `components/portal/`)
- **`PortalShell`**: 64px top bar, 240px sticky desktop sidebar (primary and `More` groups visible at once), 56px mobile bottom bar with active accent indicator and `More` bottom sheet.
- **`PageHeader`**: Eyebrow, large display title (`34px` mobile / `56px` desktop), one sentence, primary action.
- **`LedgerStrip`**: Hairline-separated tabular metrics without card chrome.
- **`.field` / `.sheet-field`**: Layered form controls (`min-h-[48px]`, `16px` mobile / `14px` desktop, `2px` accent focus ring). Dark native `<select option>` colors are set in `app/globals.css`.
- **Buttons**: `.btn-primary` (solid light plate, deep text), `.btn-secondary` (hairline outline on surface-1). Press-scale micro-interaction only (no `transition-colors` on buttons).
- **`ConfirmDialog`**: Portaled dark confirmation dialog supporting optional `HoldToConfirm` (800ms hold ring for destructive actions) and an optional text input. Replaces all native `confirm()` / `prompt()` calls.
- **`HoldToConfirm`**, **`ProgressButton`**, **`ToggleSquash`**, **`PillGlide`**, **`SearchExpand`**, **`OriginMenu`**, **`StageFocus`**, **`IconSwap`**, **`Reveal`**.

## 4. Rules
- No em dashes in user-facing UI strings.
- No `backdrop-blur`, no heavy drop-shadow card haze (`shadow-modal` reserved for modals, floating paper specimens, and sticky mobile bars).
- Minimum `44px` touch targets (`56px` on teacher roll-call rows).
- `/teacher` never fetches, renders, or leaks billing, invoices, dues, or fee totals.
- Accessible modals (`role="dialog"`, `aria-modal="true"`, `aria-labelledby`, Escape closes topmost dialog, ref-counted body scroll lock).
- Reduced motion respected globally in `app/globals.css`.
