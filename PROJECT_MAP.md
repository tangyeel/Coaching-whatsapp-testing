# CoachingPulse project map

Current application: `school-portal/`. The older WhatsApp sender and its plans describe a previous version. Start with this map, `AGENTS.md`, and `PRODUCT.md` for current work. Source and migrations take precedence over summaries.

See [current implementation progress](docs/LOCAL_PROGRESS.md) for optional staff, schedules, platform expenses, admissions and reports.

## System

```mermaid
flowchart TD
  G[Global admin /admin] --> API[Next.js route handlers]
  D[Institute admin /dashboard] --> API
  T[Teacher /teacher] --> API
  P[Student or parent account /student] --> API
  A[Public /admit/slug] --> API
  API --> Auth[Supabase Auth + role and institute checks]
  API --> DB[(Supabase Postgres)]
  API --> Dispatch[Shared WhatsApp dispatch]
  Dispatch --> Queue[(Jobs and recipient leases)]
  Queue --> Worker[Minute scheduler and dispatchWorker.js]
  Worker --> Meta
  Dispatch --> Meta[Meta Cloud API / Gupshup]
  Meta --> Webhook[WhatsApp webhook]
  Webhook --> API
  Cron[Vercel cron] --> API
```

Next.js 14 App Router, React 18, Tailwind, Gabarito, Supabase Auth/Postgres. Server routes use `lib/auth.js` for identity, active profile, tenant and role checks. `assertBatchAccess` checks teacher assignments. Many server routes use the Supabase admin client, so explicit tenant checks matter alongside RLS. `middleware.js` gates portal sessions.

## Portal screens

Pages own tab selection, data loading and action handlers. Follow the component for layout and its parent page for state.

| Route | Screen modules |
|---|---|
| /dashboard | components/dashboard contains DashboardOverview, BatchDirectory, StudentDirectory, FacultyDirectory, AdmissionsTab, FeeLedger, PaymentModal, DashboardMessagesTab and DashboardSettingsTab |
| /teacher | components/teacher contains RollCall, Assessments and BatchRoster. AttendanceAnalyticsView and ReportCardModal are shared |
| /admin | components/admin contains TenantDirectory, DemoRequests, PlatformPayments, PlatformAlerts, MessagingMetricsTab, AdminAnalyticsTab, AdminAuditTab and AdminOperatorTab |
| /student | app/student/page.js selects the child and requests the scoped profile |

For release evidence see [release checklist](docs/RELEASE_CHECKLIST.md). Browser coverage lives in tests/e2e, compiled routes in tests/api, schema upgrades in tests/db and independent PostgreSQL sessions in tests/concurrent.

## Feature index

| Area | Where to start |
|---|---|
| Marketing, pricing, enquiry, legal | `app/page.js`, `app/pricing`, `app/signup`, `app/privacy`, `app/terms`, `components/marketing`, `lib/content.js`, `lib/plans.js` |
| Login, reset, invitation/setup | `app/login`, `app/forgot-password`, `app/reset-password`, `app/setup-password`, `app/activate`, `lib/supabase` |
| Global admin | `app/admin/page.js`, `components/admin`, `app/api/admin`: institutes, provisioning, quotas, payments, alerts, messaging metrics, audit, operator controls |
| Institute dashboard | `app/dashboard/page.js`: overview, batches, admissions, students, teachers, fees, attendance analytics, messages, settings. Shared shell in `components/portal` |
| Rosters | `app/api/students`, `app/api/batches`, `app/api/teachers`, `lib/studentBatches.mjs`, `lib/studentRoster.mjs`: imports, memberships, transfers, archive, rollover |
| Teacher workspace | `app/teacher/page.js`, `app/api/attendance/sessions`, `app/api/assessments`: assigned batches, roll call, holidays, marks and report previews. Teachers must not receive financial data |
| Student and parent view | `app/student/page.js`, `app/api/student/profile`: linked account, attendance, report card, fee receipts. `components/ReportCardModal.js`, `lib/reportCardPdf.mjs` |
| Public admission | `app/admit/[instituteSlug]`, `components/AdmitFormClient.js`, `app/api/admit` |
| Fees | `app/api/fees`, `components/fees`, `components/InvoiceReceiptModal.js`, `lib/feePackages.mjs`, `lib/feeReceipt.mjs`, `lib/documentNumbers.mjs`: packages, invoices, payments, GST, receipts |
| Messaging | `lib/whatsappDispatch.js`, `lib/whatsappSend.js`, `lib/whatsapp.js`, `lib/whatsappAlerts.mjs`, `app/api/messages`: recipient selection, dispatch, history, retry, quotas, opt-outs |
| Inbound WhatsApp | `app/api/whatsapp/webhook`, `lib/replyHandler.mjs`, `lib/inboundRouting.mjs`, `lib/whatsappSignature.mjs`: STOP/START, report links, fees, attendance, receipts, help |
| Templates | `docs/WHATSAPP_TEMPLATES.md` specifies provider names and positional parameters. `lib/whatsapp.js` formats wire parameters. `lib/templates.js` contains preview definitions |
| Report links | `lib/reportCardLink.mjs`, `app/api/report-card/[token]`: signed expiring PDF links, rate limiting, no-store responses |
| Plans and quotas | `lib/plans.js`, `lib/planLimits.mjs`, `lib/quota.mjs`, `lib/trial.mjs`: yearly plans, credits, roster capacity and manual trials |
| Scheduled work | `vercel.json`, `app/api/cron/fee-reminders`, `app/api/cron/daily`, `lib/cronJobs.mjs`, `lib/cronHeartbeat.mjs`: fee notices/nudges, quota rollover, pruning, heartbeats |
| Operations | `lib/monitor.mjs`, `lib/telegram.mjs`, `lib/alerts.mjs`, `instrumentation.js`, `app/api/ping`, `scripts/backup.mjs`, `docs/MAINTENANCE.md` |
| Design | `DESIGN.md`, `tailwind.config.js`, `app/globals.css`, `components/ui`: dark Gabarito interface, white print sheets, accessible dialogs and shared controls |

## Changes across phases 1–7

Modules are listed in [the release checklist](docs/RELEASE_CHECKLIST.md).
## Data and behavior

- Tenant key is `institute_id`. Roles include `global_admin`, `institute_admin`, `teacher` and linked student accounts. Check actual authorization in each route.
- `student_batches` is the roster for multiple batches. `students.batch_id` is the primary pointer. Preserve history when transferring or archiving.
- Academic records live in `attendance_sessions`, `attendance_records`, `assessments`, `assessment_results`. Holiday sessions are excluded from attendance denominators.
- Financial records use `fee_invoices`, `fee_payments`, `fee_packages` and integer paise. Document numbers use database counters.
- Messages use `message_jobs` and `message_recipients`. Shared sender defaults to platform Meta credentials, custom mode can use Meta or Gupshup. Utility sends consume credits. Announcements are currently gated off. Inspect dispatch and quota code for exact retry and reservation behavior.
- Dispatch defaults to request processing. DISPATCH_QUEUE enables durable source-backed work through lib/dispatchWorker.js and /api/cron/dispatch. Schedule it separately.
- A student may belong to multiple batches. Teachers are assigned batches through `teacher_batch_assignments`; the primary batch pointer is not the full roster.
- Fee reminders use the daily cron and per-invoice notice/nudge stamps. Check `lib/whatsappAlerts.mjs` and `lib/whatsappSend.js` for eligibility and recipient selection.
- Parent report links require `REPORT_CARD_SECRET` and expire after seven days. lib/printReport.mjs embeds Noto fonts for Latin and Devanagari on long or multilingual reports.

## Database and operations

- `supabase/schema.sql`, `schema_v2.sql`, `migrations/`, `seed.sql` and generated `setup_all.sql` hold schema and policies. Run new migrations in order for existing installations and regenerate the bundle with `npm run db:bundle` when editing migrations.
- Cron schedules in `vercel.json` run fee reminders at 06:30 UTC and daily maintenance at 07:00 UTC. Both require `CRON_SECRET`.
- Yearly plans are defined in `lib/plans.js`. Payment is manual. Provider approval and environment configuration are needed for live sends.
- Local commands are in `README.md`. `npm test`, `npm run lint`, `npm run build` are the documented checks. Do not expose `.env` values.

## Working rules

Read `AGENTS.md` before changes. Keep teacher responses free of financial information, preserve RLS, use shared design tokens and accessible dialogs, and leave `ui-backup-2026-12-12` untouched. Commit or push only on request. The portal has existing tests in `tests/` and operational guides in `docs/`.
