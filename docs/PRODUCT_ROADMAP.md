# Institute platform implementation roadmap

**Roadmap in progress.** See [current implementation and validation](LOCAL_PROGRESS.md). Commercial launch remains gated. The working product name is temporary. All paths are relative to the repository root. New file names, schema objects, limits and acceptance thresholds below are proposals.

Read alongside [project map](../PROJECT_MAP.md), [earlier remediation plan](../IMPLEMENTATION_PLAN.md) and [release checklist](RELEASE_CHECKLIST.md). Keep their outstanding live checks. This roadmap covers the next product release and optional extensions.

## Decisions that govern every phase

1. One shared Next.js application, one existing Supabase project, existing GitHub workflows and already configured monitoring. No new hosting account, paid API, external queue, analytics subscription, AI subscription or always-on computer. No automatic purchases or plan upgrades. The future domain is a separate owner decision.
2. A single institute admin can run the entire institute. Admins may invite more equal institute admins. Accountant and receptionist are independent, optional roles. No workflow may require an employee in either role. Global platform finance stays private even from institute admins.
3. A standalone institute is the default. Branch management is opt-in. Each branch retains its own tenant boundary. One deployment serves all tenants.
4. Core functionality must pass with outbound integrations disabled, including email, WhatsApp and payment gateways. In-app notices, verified manual payments, printable receipts and authenticated report downloads remain available. Disable chargeable delivery by default. No silent switch to a billable fallback.
5. Target ten institutes on existing allowances. Treat volume, provider terms and capacity as launch criteria. Tenant count alone cannot establish feasibility. No guarantee of free commercial operation, uninterrupted service or permanent free-tier limits.
6. Set up once through versioned migrations, automated health checks and resumable jobs. Routine work runs without an operator. Human review remains necessary for exceptional payments, ambiguous sends, credential changes, restore approval and data disputes.

## Cost and deployment gates

| Check before activation | Consequence and zero-incremental-cost path |
|---|---|
| [Vercel terms, Hobby Plan](https://vercel.com/legal/terms) and [cron limits](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing) | The repo references Hobby. The owner confirmed Vercel Hobby and Supabase Free only. Hobby restricts commercial use and allows each cron only daily. Do not launch paying institutes on Hobby. Use an already entitled commercial deployment if available. Otherwise keep commercial launch blocked under this budget. A domain does not change eligibility. |
| [Supabase allowances](https://supabase.com/pricing) | Published Free figures include 500 MB database and 5 GB uncached egress. Check actual project and organization usage, storage, auth, compute, inactivity and other projects sharing allowances. Budget backups, indexes, PDFs and retries. Recheck at release. |
| [Supabase scheduled requests](https://supabase.com/docs/guides/functions/schedule-functions) | Verify existing project support for Cron, pg_net and Vault. Keep database work inside Postgres. Only wake the existing dispatch route when work is due and delivery is permitted. Never expose a service-role key in scheduler SQL. If extensions are unavailable, test existing daily triggers for daily jobs. Leave time-sensitive delivery off if latency cannot be met. |
| [Supabase Auth email](https://supabase.com/docs/guides/auth/auth-smtp) | Built-in SMTP restricts recipients. Test any already configured SMTP. Otherwise use authenticated, audited generation of short-lived single-use setup links with verified private handoff. Use verified admin-assisted recovery where needed. No public link directory or default passwords. |
| [Meta pricing](https://whatsappbusiness.com/products/platform-pricing/) | Delivered messages can incur charges. Internal credits do not cover vendor costs automatically. Until approved sender, pricing, consent and billing controls are verified, keep sending off. Even after approval keep any potentially billable category disabled on a zero budget. |
| GitHub Actions and backup retention | Inspect included runner minutes, storage and retention in the existing account. Measure actual run lengths and encrypted archive sizes. Cap spending at zero where available. Keep restore verification and alert on approaching limits. Never silently drop backups. |

## Delivery sequence

| Phase | Deliverable | Depends on | Initial effort for one engineer |
|---|---|---|---|
| 0 | Operational baseline and capacity model | Existing code | 2–4 days |
| 1 | Tenant permissions and optional staff | 0 | 5–8 days |
| 2 | Scheduled work, recovery and cost controls | 0–1 | 5–8 days |
| 3 | Recurring fees, instalments and collections | 1–2 | 8–14 days |
| 4 | Admissions, action centre and daily usability | 1–3 | 6–10 days |
| 5 | Academic analytics, student profiles and interventions | 1–2 | 7–12 days |
| 6 | Monthly reports and parent experience | 5 | 5–9 days |
| 7 | WhatsApp controls, assistant and delayed activation | 2–6 | 7–12 days plus approval |
| 8 | Platform profitability and SaaS operations | 1–3 | 5–9 days |
| 9 | Timetable, homework and mobile resilience | 1, 4–6 | 8–14 days |
| 10 | Optional multi-branch operations | 1–9 | 10–18 days |
| 11 | Capacity proof and controlled rollout | All enabled modules | 4–7 days plus observation |

Estimates exclude vendor review and unknown data cleanup. Ship independent modules behind flags. Start local phases 0–2 during the expected ten-day review when implementation is authorized. Continue local work if review takes longer. Phase 7 design and fixtures can run early. Naming, DNS and real delivery follow approval on their own schedule.

## Architecture and ownership

```mermaid
flowchart TD
  U[Staff and guardian portals] --> A[Next.js route handlers]
  A --> P[Session, tenant, capability and limits]
  P --> DB[(Existing Postgres with RLS)]
  C[One scheduled trigger per task] --> J[Due schedules and leased tasks]
  J --> DB
  DB --> I[Portal notices and report summaries]
  DB --> Q[Existing message jobs and recipients]
  Q --> W[Bounded dispatch worker]
  W --> G{Delivery permitted and within budget?}
  G -->|Yes| M[Approved Meta sender]
  G -->|No| H[Visible hold or portal only]
  M --> V[Verified webhook and reconciliation]
  V --> DB
  DB --> O[Health, quota and exception summaries]
  B[Existing GitHub backup and monitoring] --> O
```

### Common engineering contract

- Add the next ordered SQL migrations after `20261231_attendance_history.sql`. Use the migration suffixes below with fresh sequence prefixes. Register each in `scripts/bundle-sql.mjs` and regenerate `supabase/setup_all.sql`. Never replay the fresh bundle against live data. Add nullable fields, backfill in pages, verify orphan and duplicate counts, then enforce constraints. Preserve old readers during rollout.
- Scope all tenant records by institute. Use composite tenant and entity foreign keys where supported, per-tenant unique constraints, indexes matching filters, RLS and least-privilege grants. Pin function search paths, revoke public execution on privileged RPCs and authorize service-client operations explicitly. Never accept an actor or trusted tenant directly from form data.
- Keep shared validation, money parsing, date rules and capability checks under `lib/`. Validate API input and output shapes. Introduce type checking incrementally via JSDoc and checked modules, then TypeScript for new domain modules if the current build passes. Avoid a wholesale rewrite. Use integer paise, Asia/Kolkata civil dates and UTC timestamps. Use stable cursor pagination, bounded exports and one request ID per operation. Redact tokens, phone numbers and student data from logs.
- Every mutating feature gets an audit event, idempotency or revision check, explicit error state, safe retry and rollback switch. Make flags server-enforced. Preserve approved plan overrides, quota rollover and expired/suspended restrictions. Use existing design tokens, Gabarito, accessible dialogs, reduced motion, 44px touch targets and white print pages.
- Each phase includes schema, handlers, UI, tests, feature map, deployment notes and recovery steps in the same release. Paths ending in an API directory imply its `route.js`. Keep names and domain configurable.

## Phase 0 · Establish the baseline

**Change**

1. Inventory the actual deployment tier, database extensions, scheduler owner, auth redirects, secret names, SMTP, migration versions, grants and existing backup results. Capture aggregate baseline sizes with pg_database_size and pg_total_relation_size. Include indexes and storage objects. Record no student data in the evidence.
2. Reconcile `README.md`, `docs/SUPABASE_SETUP.md`, `docs/MAINTENANCE.md`, `vercel.json`, `.github/workflows/` and `docs/RELEASE_CHECKLIST.md`. The two checked-in daily schedules do not drive the minute dispatch route. Remove outdated schedule assumptions and secret-bearing example URLs. Use authenticated headers.
3. Add `scripts/capacity-report.mjs` and `tests/load/seed.mjs` for disposable local Postgres only. Refuse remote or populated targets for seeding. Add per-feature defaults in `lib/features.mjs`. Keep sender, gateway, branch and new automations disabled for existing tenants.
4. Run the encrypted restore drill on synthetic records and compare counts, payment totals, role grants and document sequences. Plan separate recovery for private storage objects and secrets. A database dump alone cannot restore uploaded files.

**Acceptance tests.** Re-run the existing suites below. Simulate invalid scheduler credentials, stale backups, exhausted capacity and disabled flags. Verify there is no external send or billing call. Preserve baseline timings for phase 11. If no safe hosted restore target exists, use isolated local verification and leave the managed restore gate open.

## Phase 1 · Optional staff and equal institute admins

**Data and authorization**

- Migration `staff_access` adds accountant and receptionist to the existing role constraint, invitation records, revocation state, expiry, inviter and audit trail. Preserve existing profile roles. Reserve a tenant membership abstraction for phase 10. Staff onboarding stays separate from guardian email linking.
- Replace broad role fallthrough in `lib/accessPolicy.mjs` with explicit method, route and capability rules. Extend `lib/auth.js`, `lib/directorRoute.js`, `lib/academicAccess.mjs`, `middleware.js`, `app/api/auth/profile`, login and setup redirects. Unlisted new roles and endpoints default to denied. Apply field-level projections to search, exports, message history and analytics too.
- Add `app/api/staff`, `staff/[id]` and `staff/invitations` under the same API root. Add `components/dashboard/StaffDirectory.js` and capability-filtered navigation in the portal shell. Reuse verified invite-link handling. Recheck identity and current role on invite acceptance. Never overwrite an existing tenant assignment on email collision.
- Admins can invite, revoke and manage other institute admins after recent authentication. Never allow promotion to global admin. Serialize role removal on the institute row and reject attempts to remove the final active admin. Invalidate stale access immediately. Keep an audited operator recovery procedure.

| Permission | Institute admin | Accountant | Receptionist | Teacher |
|---|---|---|---|---|
| Institute configuration, staff and delegated permissions | Full | No | No | No |
| Admissions, contact details and enrolment | Full | Billing identity only | Yes | Assigned roster only |
| Attendance, marks and reports | Full | No | No by default | Assigned batches |
| Fee schedules, collections, receipts and finance exports | Full | Yes | Optional collection only, default off | No |
| Reverse payment, waive dues or change concession | Full | Request approval by default | No | No |
| Platform accounts and operating profit | No | No | No | No |

**Acceptance tests.** Add `tests/api/staff.test.mjs`, permission matrix and concurrent last-admin tests. Exercise admin-only institute from admission through reversal, two equal admins, missing optional staff, reassignment of tasks on removal, expired invitations, role changes mid-session, direct API attempts across tenants, restricted fields and hidden mobile navigation. Verify no fee data reaches teacher browser responses.

## Phase 2 · Unattended processing and recovery

- Migration `automation_runs` adds schedules, bounded task rows and checkpoints with unique (institute, kind, logical period, source, revision), available time, attempts, lease token, lease expiry, summary and sanitized failure code. Keep dispatch in the existing recipient queue. Use transactional inserts for business events. Never synchronously fan out provider calls inside a database transaction.
- Extend `lib/cronJobs.mjs`, `lib/cronHeartbeat.mjs`, `lib/dispatchWorker.js`, `app/api/cron/daily`, `app/api/cron/dispatch` and `app/api/ping`. Prefer local database scheduling for invoice and summary work. Register named jobs idempotently, check for due rows before HTTP, store a dedicated scoped credential in Vault and review queue read privileges. Enforce a single scheduler owner per task. Disable equivalent older triggers before cutover.
- Claim with row locks and SKIP LOCKED, rotate tenants, bound rows and runtime, renew only matching leases and save a cursor before yielding. Recover missed periods on the next run. Retry transient pre-send failures with capped exponential backoff and jitter. Hold ambiguous external outcomes for review. Never resend solely because a response timed out.
- Track last successful completion, oldest waiting work, held rows, heartbeat age, failed tasks and projected capacity separately. Add an exceptions panel to `components/admin/MessagingMetricsTab.js` and existing alerts. Deduplicate incidents and issue one recovery signal. A missed trigger must be detectable by the independent GitHub health workflow.
- Add daily reconciliation for payment totals, reversed receipts, invoice balances, duplicate scheduled events, quota reservations and expired leases. Auto-repair only deterministic internal counters. Require review of financial differences. Bound pruning in `lib/cronJobs.mjs` and keep durable business keys beyond operational log retention.

**Acceptance tests.** Fake clock across midnight, month end, leap day and April rollover. Kill workers before commit, after commit and during delivery. Run competing workers and duplicate schedules. Simulate disabled extensions, rate limits, missed days, poison records and one noisy tenant. Verify eventual catch-up, bounded retries, one logical effect and visible holds. Roll back by pausing affected schedules, retaining cursors and reconciling claims.

## Phase 3 · Recurring fees, instalments and collection

**Schema and billing engine**

1. Migration `fee_schedules` adds versioned schedule definitions, student assignments, dated instalments, concession rules, pauses, ledger adjustments and credit allocations. Extend invoices with schedule assignment, period, instalment number and rule snapshot. Enforce one invoice per assignment, period and instalment, independent of retry or schedule edits. Keep legacy invoices unchanged.
2. Extend `lib/feePackages.mjs` and add `lib/billingSchedule.mjs`. Support one-time admission fees, monthly, quarterly, half-yearly, yearly, subject-based and custom dated schedules. Split paise deterministically and put any remainder in the final instalment. Clamp dates to the last valid day without changing the original anchor.
3. Add preview and commit under `app/api/fees/schedules`, including assign, pause, resume, stop and future revision. Preview shows the next 12 months, affected students, total amount, first due date and conflicts with existing invoices. Admin confirms initial activation. Never infer a paid student's historical debt from a package.
4. Add a transactional issue RPC called by phase 2. Recheck active enrolment, effective dates, pause windows and prior invoices inside the transaction. Create invoice, number and notice intent atomically. A student leaving stops future generation. Transfers preserve existing debt and prevent overlapping schedules. Future changes take effect prospectively. Issue explicit adjustment records for posted invoices.
5. Support fixed and percentage concessions, sibling discounts and scholarships with date ranges and reasons. Default to one approved concession, zero late fee and no automatic proration. Offer explicit daily proration, grace period, capped late fee and freeze rules after approval. Avoid negative invoices and retroactive penalties.
6. Extend `app/api/fees/payments`, `fees/invoices`, `fees/export`, `fees/gst-summary`, `components/dashboard/FeeLedger.js` and `PaymentModal.js`. Preserve payment attempt keys. Add outstanding ageing, advance credit and allocation, partial collection, credit notes, refunds, reversals with reasons, batch revenue, payment-mode totals, printable statements and daily cash closing. Keep student money separate from platform subscriptions.
7. Add `components/fees/ScheduleEditor.js` and a collection summary with expected, paid, due soon, overdue and collection percentage. Define cohort by invoice due dates and show cash received in the selected period separately. Export reconciled rows. An accountant may submit an adjustment request. An admin can perform every step directly.
8. **No-fee payment path** uses existing cash, bank and manually verified UPI entries. A parent may submit a reference for review. A screenshot, redirect or reference never marks an invoice paid. Online payment links, provider webhooks, settlements and automated refunds are conditional future work only if an existing arrangement satisfies the budget. Require verified callback, unique transaction ID, amount/currency/tenant checks and out-of-order replay tests before enabling.

**Acceptance tests.** Add `tests/billingSchedule.test.mjs`, `tests/api/billing.test.mjs` and PostgreSQL races. Verify ₹36,000 split into 12 × ₹3,000, uneven splits, January 31, leap years, partial months, duplicate workers, mid-cycle edits, holidays, pauses, archive, sibling discount removal, overpayment, reversal, refund and cash-close reconciliation. Preview and generated totals must match. Disable generation on discrepancies without deleting issued invoices.

## Phase 4 · Admissions CRM, daily actions and usability

- Migration `admissions_pipeline` extends existing admissions with lead source, referral, owner, stage, demo time, next action, last contact and loss reason. Add append-only activity and follow-up rows. Keep application decision separate from sales stage. Map pending to new, converted to enrolled and rejected to closed without deleting notes.
- Extend the existing public `app/api/admit` handler and `app/admit/[instituteSlug]` page. Use the same validated service for website, walk-in and referral entries. Rate-limit public input. Suggest matches on normalized phone plus student identity. Shared sibling numbers must never cause automatic merges.
- Extend `app/api/admissions`, `app/api/admissions/[id]/convert`, `components/dashboard/AdmissionsTab.js`. Add list and pipeline views, stage history, phone log, demo scheduling, reminders, lost/reopened leads, search and filters. Default owner to institute admin with optional reassignment to reception. Conversion reuses the capacity-checked transaction, accepts an optional fee assignment and can issue one first invoice. Preserve explicit guardian verification.
- Add `app/api/analytics/admissions`. Count unique leads by enquiry cohort and enrolled leads by conversion time separately. Display source, counsellor, stage funnel, demo attendance, overdue follow-ups, conversion percentage and estimated enrolment value. Keep estimates outside actual collections.
- Extend `components/dashboard/DashboardOverview.js` and add `app/api/dashboard/actions`. Show today's collections, upcoming dues, attendance completion, unentered marks, risk flags, failed sends and follow-ups. Each count opens its filtered list. Generate one daily in-app director summary per tenant and date. Exclude financial cards and fields for unauthorised users.
- Add `app/api/search` and a mobile search button plus Ctrl+K in `components/portal/PortalShell.js`. Search names, roll numbers, permitted phone numbers, receipts, invoices, batches, staff and leads. Limit results per type. Persist non-sensitive filters by user and tenant, clear on logout and never expose search terms in analytics.
- Extend `app/api/students/imports`, `students/export` and `components/dashboard/StudentDirectory.js`. Add dry-run mapping, row errors, duplicates, bulk actions with count confirmation, reversible archive, safe spreadsheet export, copy controls and saved filters. Protect unsaved changes. Add empty-state guidance for initial import, first batch and first collection.

**Acceptance tests.** Concurrent conversion creates one student and first invoice. Test duplicate enquiries, siblings, lost and reopened leads, counsellor removal, permission-filtered search, cross-tenant cache clearing, duplicate import replay, spreadsheet formula escaping, keyboard navigation and dashboard totals matching filtered lists.

## Phase 5 · Student 360°, performance and support

1. Migration `academic_insights` adds optional subject, chapter, assessment series, grading version, publication state, explicit test participation and teacher remarks. Map existing published results conservatively. Never create fictional historic absences or scores. Keep tenant and batch indexes for date range queries.
2. Add `app/api/analytics/marks`, extend `app/api/analytics/attendance` and reuse `lib/academicAccess.mjs`, `lib/academicYear.mjs` and membership history. Add `lib/marksStats.mjs`. Use one server-side contract for portal, export and PDF. Query students, batch, class, subject, topic, test series and date range. Add a class grouping table where a batch has no reliable class label. Deduplicate students in combined cohorts.
3. Default to earned marks divided by possible marks for attempted eligible tests. Show test percentages, weighted totals, comparable previous period, median, average, highest, lowest, distribution, improvement and cohort size. Count a valid zero. Show absent, exempt, missing and no-data separately. Handle ties deterministically. Keep ranking optional and private. Expose peer aggregates only to authorised audiences.
4. Add charts and a shared student detail view under `components/charts/` and `components/dashboard/`. Link from `components/teacher/BatchRoster.js`, `Assessments.js` and student directory. Include admission and transfer history, attendance calendar, month/year/custom ranges, subject trends, test history, notes, parent meetings, interventions, documents and scoped communication history. Retrieve billing separately for authorised staff. Guardians see their own published records only.
5. Add rules for consecutive absences, low attendance, declining comparable scores and missed tests. Suggested starting thresholds are three absences, below 75% after ten sessions, a 15-point drop and two missed tests. Exclude holidays, cancelled sessions, missing registers and dates outside membership. Create one open case per rule and student with owner, deadline, notes, snooze and resolution. Keep fee cases separate. No automatic adverse decision or parent send.
6. Extend teacher tools with last batch, explicit mark-all-present confirmation, exceptions, previous roll call, pending marks, pasted spreadsheet previews and quick keyboard entry. Later exam mode supports configurable negative marking, attempted questions, accuracy and mock series without changing ordinary test constraints.

**Acceptance tests.** Compare 0/10, absent, missing, 40/50 and 75/100, unequal maxima, empty groups, ties, negative-marking mode, transfers, reassessments, two memberships, class filters and March/April boundaries. Verify Excel zero, teacher-only roster limits, hidden finance, intervention suppression and chart/PDF/export agreement.

## Phase 6 · Automated monthly report cards and parent portal

- Migration `report_periods` adds institute report settings, period state, student publication revision, compact snapshot, source digest and publication audit. Unique key is institute, student, period and revision. Store a compact snapshot or versioned references sufficient to reproduce a published report. Avoid retaining a PDF per child per month. Measure snapshot growth.
- Add `app/api/reports/periods`, `reports/publish`, `reports/download` and extend `app/api/student/profile`, `components/ReportCardModal.js`, `lib/reportCardPdf.mjs`, `lib/reportCardLink.mjs` and `app/api/report-card/[token]`. Bind any expiring link to tenant, student, report revision and expiry. Check revocation and current access. Continue using authenticated downloads by default.
- On the first local day of each month close the previous calendar month. Require a preview and initial admin opt-in. Thereafter auto-publish complete reports, hold missing registers or unfinalised marks for review and retry after corrections. Distinguish a valid attendance-only month from incomplete data. Support quarterly and annual periods. Reissue as a new revision with a reason. Do not silently alter a published report.
- Add institute branding, optional remarks, attendance summary, subject trends, configured grade bands, optional rank and authorised signatory block. Test English and Hindi fonts. Generate on demand. Offer bounded batch downloads with progress and retry. Reuse each student’s summary across authorised views. Keep each child's payload and file separate.
- Extend `app/student/page.js` with child selection, month/year calendar, upcoming tests, homework, due dates, receipts, notification preferences, meeting requests and leave requests. Persist only the last authorised selection. Clear stale preferences on revocation. Add staff review queues. Show portal notice first. One optional approved delivery event per published revision.
- Add a language switch and translated interface strings for high-use parent screens. Retain the original spelling of names. A missing translation falls back to English.

**Acceptance tests.** Two concurrent month close jobs, missed month catch-up, repeated publication, amended scores, consent withdrawn, shared guardian, wrong tenant, revoked grant, expired token, cancelled report, Hindi shaping, long names, multi-page print and batch download memory. Ensure zero outbound API calls under default settings.

## Phase 7 · WhatsApp assistant and message management

### Work that can proceed before approval

1. Extend `lib/replyHandler.mjs`, `lib/inboundRouting.mjs`, `lib/whatsappSignature.mjs` and `app/api/whatsapp/webhook` with a deterministic English/Hindi menu. Support numbered text fallback, home, back, cancel, help, staff escalation and STOP/START from every state. No LLM or separate chatbot service.
2. Migration `parent_conversations` stores minimal, short-lived state scoped to sender, verified guardian, institute and selected child. Expire inactive selections after 10 minutes. Deduplicate inbound provider event IDs. Verify the webhook before processing, acknowledge persisted events promptly and avoid logging raw bodies. Never identify a family from a phone suffix alone. For unknown, shared or ambiguous contact details use a generic portal sign-in prompt. Recheck explicit guardian grants on every private action.
3. Offer today's and monthly attendance, published marks, latest report, authorised outstanding fees, existing payment instructions, receipts, homework, timetable and contact request. Use authenticated portal links for private details. Record staff escalations in phase 4 with an admin fallback. No changes to enrolment, marks or money through chat.
4. Extend `lib/templateRegistry.mjs`, `lib/templates.js`, `lib/whatsapp.js` and `docs/WHATSAPP_TEMPLATES.md`. Keep internal keys independent of brand, provider names and locale. Preserve existing approved parameter order. Record approval status, category, language, version, sample, expected credits and whether external cost is known. Proposed templates remain inactive until approved.
5. Support event preferences for enrolment, absence, test reminders, published marks, homework summary, upcoming fees, overdue follow-up, receipts, period reports, holidays, batch changes and course feedback. Keep general broadcasts disabled. Defaults preserve current rules where already authorised. New events start portal-only.
6. Extend `components/dashboard/DashboardMessagesTab.js`, `components/admin/MessagingMetricsTab.js`, `app/api/messages/`, `lib/whatsappDispatch.js` and `lib/dispatchWorker.js`. Add template and recipient preview, excluded reasons, duplicate warnings, scheduled time, quiet hours, language, per-child preferences, cost/credit estimate, credit forecast, cancellation, filters, delivery timeline, error explanations and failed-recipient retry. Show accepted, delivered, read, skipped, failed and held separately. Reconcile late callbacks without regressing a read status.
7. Enforce global, institute, sender and event controls at both submission and delivery. Check consent, STOP, tenant status, source freshness, current guardian, allowed window, duplicate keys, remaining credits and actual monetary ceiling. Unknown charge means blocked. An internal credit allowance cannot override zero external spend. Never accumulate disabled historical events for mass delivery after approval.
8. Add operator review for held messages showing source, time, provider ID when available, reserved credits and last known state. Resolve only with evidence. Record a reason, actor and immutable adjustment key. Separate a deliberate new send from recovery of a previous attempt.

### Activation after Meta review, naming and domain

- Confirm final name and approved display name. Centralise `NEXT_PUBLIC_PRODUCT_NAME` via `lib/content.js`. Inventory hard-coded names, PDF footers, metadata, support contacts, manifest, sender previews and legal pages. Keep customer invoice branding separate. Do not rename historical document IDs or provider template keys.
- Configure the chosen domain on the existing eligible deployment. Verify TLS, canonical redirects, Supabase site URL and allowed setup/recovery callbacks, report link origin, webhook verification, privacy and deletion links, environment-specific secrets and health check origin. Honour old signed links until expiration where possible. Keep secrets out of query strings and client bundles.
- Confirm sender ownership, approved templates and locales, recipient consent, actual charges and an enforceable spend policy. Verify test events in a fixture or eligible no-charge environment first. Only send live messages with explicit permission. Keep prohibited categories off even if Meta approves the account.

**Acceptance tests.** Signed fixture replay, invalid signature, unknown sender, two institutes sharing one phone, sibling switch, selection expiry, STOP midway, number reassignment, Hindi input, opt-out after queueing, quiet hours, duplicate webhook, delayed failure, provider timeout, partial batch retry, missing price, budget exhaustion, revoked report and closed browser. Inspect the fake provider log for forbidden calls. Reconcile every reservation once. Roll back with delivery pause and continue portal service.

## Phase 8 · Global admin expenses, profitability and operations

**Scope** — This is the owner's platform ledger. Student fee collections belong to the coaching institute and must never increase platform revenue.

- Migration `platform_finance` adds platform expense categories, dated expenses, recurring rules, adjustments and allocations. Include vendor, description, paise, currency, paid date, service period, optional institute attribution, tax fields, reference, status and creator. Use reversal entries for posted corrections. Deduplicate recurring costs by rule and period. Store references instead of uploading documents by default.
- Extend `app/api/admin/payments` using actual subscription collection records. Add `app/api/admin/expenses`, `admin/profitability`, `lib/platformFinance.mjs` and `components/admin/PlatformFinance.js`. Enforce explicit global-admin authorization on every read, write, aggregate and export. Default-deny browser table grants. Do not inherit the institute audit exception.
- Track domains, hosting, provider fees, refunds, sales, support and miscellaneous costs. Record zero-cost months explicitly. Separate paid costs from projected future commitments and estimates. Support manual statement import with preview and duplicate reference checks. Never connect a bank account or initiate payment.
- Show monthly/yearly collections, refunds, net cash receipts, paid expenses and cash surplus. For management profit allocate subscription revenue over actual service periods and expenses over their service dates. Display unallocated amounts and tax separately. Mark incomplete periods as estimates. Define margin as operating profit divided by recognised net revenue, undefined at zero. Never count a provider invoice and its usage estimate twice.
- Add institute contribution after direct costs, optional shared-cost allocation, actual cost per delivered message, annual recurring revenue for active recurring plans only, trial conversion, renewals, churn, usage and inactive tenants. Avoid counting one-time credits as recurring revenue. Reconcile tenant contributions plus unallocated totals to platform figures.
- Extend `components/admin/PlatformPayments.js`, `AdminAnalyticsTab.js`, `TenantDirectory.js` and `app/api/admin/institutes/`. Add plan changes, renewal reminders, subscription statements, pending manual payment verification, credit top-ups, plan override history and individual feature flags. No automatic charges. Make processing a verified renewal replay-safe.
- Add self-service configuration checks, onboarding checklist, contextual help, support tickets, diagnostics and audited time-limited support access with explicit tenant consent. No default impersonation. Publish a daily operator summary only for exceptions via existing channels. Include database capacity, failed backups, stale work, unusual login failures, message reconciliation and approaching expiry.

**Acceptance tests.** ₹12,000 net subscription for 12 equal monthly periods shows ₹12,000 cash on receipt and ₹1,000 recognised per month under that policy. With ₹300 monthly operating cost, monthly contribution is ₹700. Test refunds, partial months, annual rollover, taxes, zero income, recurring duplicate, old plan overrides and tenant isolation. Add a large student payment and prove platform figures stay unchanged. Verify no unauthorised platform data appears in APIs or downloads.

## Phase 9 · Timetable, homework, PWA and low-friction teaching

- Migration `class_operations` adds weekly time slots, rooms, teacher assignments, dated exceptions, homework, completion, parent meeting slots and leave requests. Implement `app/api/timetable`, `app/api/homework` and `app/api/meetings`. Add teacher, dashboard and student panels. Check teacher, room and batch overlap transactionally. Support cancellations, reschedules and holiday overrides. Never infer absence from a cancelled or unrecorded class.
- Reconcile timetable with `app/api/attendance/sessions`. If more than one class can occur per batch/day, introduce a session occurrence ID before allowing this. Migrate old daily rows to a default occurrence and preserve historical analytics.
- Homework supports text, approved links, due dates and completion. Keep file uploads off initially. If measured storage allows, use the existing private bucket with tenant paths, file type and size caps, access checks and expiring downloads. No public student documents. Add document references and printable completion certificates.
- Introduce an installable manifest, static-only service worker and explicit update handling. Never cache authenticated API responses or personal documents. Opt-in offline attendance and marks drafts on trusted devices only, keyed by user, tenant, batch and version. Expire and clear drafts on logout or role change. Revalidate on reconnect, show conflicts and require explicit confirmation. Never queue offline money or messaging operations.
- Add tab state, contextual shortcuts, loading and retry states, restored drafts, assisted onboarding and accessibility checks across all portals. Keep small institutes free from empty branch, staff or enterprise setup prompts.
- Optional QR attendance uses `lib/qrSvg.mjs`, short-lived session codes, authenticated roster checks, duplicate prevention and teacher correction. Require a staff pilot before general release. Keep standard roll call available.

**Acceptance tests.** Conflicting slots, concurrent booking, teacher substitution, cancelled class, repeated QR, unrelated guardian, assignment after batch transfer, private file denial, offline restart, stale version, shared-device logout and new service worker version. Test keyboard-only desktop, narrow phone, reduced motion and print.

## Phase 10 · Optional multi-branch mode

- Migration `organizations` adds organizations, nullable organization reference on institutes and scoped membership grants. Keep each branch as an existing institute with its own roster, invoices, receipt sequences, sender configuration, quota and policies. Existing independent tenants have no organization, no default grouping and no extra setup.
- Add global-admin-assisted branch linking with verified ownership and an audited preview. Never join by similar names, email or phone. Add `app/api/organizations`, `organizations/branches` and `organizations/summary`. Add the switcher only for users with multiple active grants. Organization ownership is separate from global admin and local institute admin.
- Update `lib/auth.js` and staff membership resolution to accept an explicit active branch only after server verification. Recheck grants per request. Preserve the legacy single-tenant path until migration parity. Partition cache keys, exports, searches, scheduled jobs and drafts. Invalidate stale selections immediately after revocation.
- Add read-only consolidated revenue, active enrolments, admissions, attendance and performance with drill-down. Label summed enrolments separately from unique learners. Count distinct people only with verified identity links. Use weighted totals, never average branch percentages without denominators.
- Cross-branch transfer requires approval at both ends, a documented effective date, destination capacity check and explicit guardian relinking. Retain historic fees and results with the originating branch. No automatic balance moves, shared access or shared quota. Deactivation removes group access while keeping each branch independently usable.

**Acceptance tests.** Standalone regression, one owner across three branches, local staff denied sibling branch, replayed transfer, duplicate phone, concurrent final seat, grant revocation mid-session, overlapping student identity, export scope and group total reconciliation. Roll back by disabling group views and revoking group grants, preserving tenant records.

## Phase 11 · Prove ten-institute capacity and release

### Workload contract

The confirmed planning target is ten institutes with about 100 active students each. Larger cases are stress scenarios. The activity rates below are synthetic. Assume 22 attendance days, four tests, one invoice and one report per learner per month with one attendance occurrence per day. Multiply attendance by actual subject and session frequency. Model additional memberships, inactive history, partial payments and sibling views separately.

| Ten-institute scenario | Active students | Attendance rows/month | Result rows/month | Invoices/month | Reports/month |
|---|---:|---:|---:|---:|---:|
| 100 each | 1,000 | 22,000 | 4,000 | 1,000 | 1,000 |
| 350 each | 3,500 | 77,000 | 14,000 | 3,500 | 3,500 |
| 1,000 each | 10,000 | 220,000 | 40,000 | 10,000 | 10,000 |

1. Seed 12 months locally, measure fresh and populated schema sizes after each month, then simulate the next billing cycle. Even the first case creates 264,000 attendance rows per year. Record heap, index, audit, message, auth, snapshot, attachment and backup sizes. Include cleanup overhead and retained history. Use actual growth, not a guessed bytes-per-student figure.
2. Run three synthetic loads with 10 simultaneous directors, 20 teacher saves and 50 guardian reads, then a burst at twice the observed pilot peak. Simulate month close, 24 hours of missed work and a busy branch while others remain active. Use fake provider responses, no real messages, no unapproved hosted load.
3. Measure p50/p95 response time, errors, lock waits, connection pressure, rows scanned, response bytes, CPU, queue lag and task completion. Capture query plans locally for rosters, ageing, analytics, search and dispatch. Fix scans with indexes, batched reads and bounded summaries. Estimate uncached egress from measured reads × frequencies plus exports, backup transfers and worker traffic. Check function execution, build minutes, runner storage and auth allowances separately.
4. The current worker processes at most 20 recipients per invocation, bounded by time. At one invocation per minute 1,000 recipients require at least 50 minutes even before retries. Spread report work across allowed windows. Prioritise time-sensitive events, avoid empty polling and test real throughput before promising delivery times. Portal publication must finish independently.
5. Add `npm run test:capacity` as a proposed local command. Emit a dated report of workload, assumptions, free allowances, usage, projected exhaustion dates and largest passing cohort. Verify small, medium, large and mixed tenants. A pass for 1,000 learners says nothing definitive about 10,000.

### Proposed operating thresholds

| Signal | Target or response |
|---|---|
| Integrity | Zero cross-tenant disclosures, duplicate charges, duplicate invoice periods or duplicate eligible delivery effects. Stop rollout on any violation. |
| Interactive speed | Pilot target p95 under 2 seconds for lists and 3 seconds for saves, excluding first cold start. Record cold starts separately. No unexplained server errors. |
| Daily processing | Complete ordinary billing and summary jobs within two hours of the intended run. Catch up a missed day within one further cycle. Set dispatch latency only after observing actual eligibility and throughput. |
| Resource use | Require projected next 12 months within 70% of each relevant allowance before expanding. Warn at 70%, block new high-volume activations at 80%, pause onboarding and nonessential work at 90%. Use the lower of actual and forecast headroom. |
| Recovery | Target one verified daily backup, maximum 24 hours of data loss and a four-hour restore drill. Treat recovery targets as unproven until timed. Keep an independent recovery-key holder. |
| Zero spend | No chargeable requests or automatic upgrades. Disable optional delivery, attachments and heavy exports before capacity exhaustion. Preserve access to core records. Never purge academic or financial history just to fit a tier. |

If the requested workload fails, profile the bottleneck, reduce duplicate storage and payloads, compact replaceable operational history within agreed retention, retest and report the safe ceiling. If ten institutes still cannot fit, pause expansion. Do not purchase a service, bypass a plan restriction or promise an unsupported scale.

### Verification sequence for every release

Run from the application root after implementation. These are future checks, not results from this planning task.

```sh
npm run db:bundle
npm run db:check
npm test
npm run test:db
npm run test:concurrent
npm run lint
npm run test:e2e
npm run build
npm run test:api
git diff --check
```

- Inspect generated SQL diff before merging. CI checks the committed bundle before any regeneration. Run browser tests separately from a production build. Extend `tests/db/fixtures.sql`, `tests/concurrent/races.test.mjs`, `tests/api/` and `tests/e2e/` for each feature. Use intercepted network calls, fake dates, independent connections and real transaction locks.
- Add automated accessibility checks using a local test dependency if compatible. Test desktop and mobile, keyboard focus return, tab order, reduced motion, print, expired accounts, suspended tenants, empty and failed states, duplicate clicks and interrupted saves.
- Keep PR checks within included CI minutes. Run long capacity suites locally and on demand only within available allowance. Add dependency update review and lockfile validation. Never auto-deploy unreviewed migrations. Use an existing eligible preview environment only with isolated data. Otherwise rely on local builds and fixtures until an isolated target is available.
- Inspect auth redirects, RLS and service-role boundaries on the actual deployment. Verify old links, existing invoice counts, tenant balances, historical attendance and a sample printed report. Verify access revocation and backup restoration. Rehearse rollback before enabling automation.

### Rollout and rollback

| Stage | Advance only after |
|---|---|
| Local | Fresh and populated upgrades, concurrency, browser, capacity and no-spend checks pass. |
| Existing eligible staging | Restore works, identities and roles match, shadow billing and report previews reconcile. No billable sends. |
| One pilot | Director-only operation succeeds. Add staff only if requested. Observe a complete maintenance cycle, simulate month close and compare one live billing period before automatic issue at scale. |
| Three institutes | Demonstrate distinct tenant roles, quotas and independent progress. Review actual weekly usage and incidents. |
| Ten institutes | Recompute projected sizes and expenses from pilot usage. Require hosting eligibility, sufficient headroom, restore evidence and no unresolved financial or isolation issues. |
| Optional branches | Pilot one linked pair after standalone operation is stable. Reconcile every consolidated total before broader release. |

On failure stop the affected flag and scheduler, preserve claims, store incident evidence without sensitive payloads, return to the previous compatible reader and reconcile before resuming. Use forward corrections for financial records. Restore physical backups only with explicit approval. Never repeat a job blindly after a provider timeout.

## Additional roadmap items and budget boundaries

| Extension | Implementation boundary and test |
|---|---|
| White-labelled institute pages | Use existing institute name, logo, slug, portal and print tokens. Verify brand isolation and neutral fallback. No domain per institute required. |
| Study material and certificates | Reuse phase 9 permissions and private downloads. Enforce quotas and revoked-link tests. Defer video hosting and large libraries. |
| Academic suggestions | Generate explainable text from phase 5 comparisons with teacher approval. Verify missing-data suppression. No paid AI inference. |
| Optional payroll | After demand is confirmed, isolate staff pay periods, adjustments and approved payslip export from platform expenses. Test payroll privacy, duplicate period and correction. No bank transfers or statutory filing without separate requirements. |
| Institute expense books | Outside requested platform profitability. If requested later, use separate tenant-scoped books, role checks and exports. Prove no mixing with platform accounts. |
| Online collection, subscription checkout and auto-renewal | Keep manual collection, reminders and reconciliation as the complete working path. Gate any external checkout on budget, provider eligibility and explicit approval. Test duplicate and disputed settlements before any activation. |
| Native apps, unrestricted chatbots, biometric equipment, live classes, full LMS, ERP and new infrastructure | Deferred. No dependency of the ten-institute goal. Reassess only after pilot demand and a separate cost decision. |

## Owner inputs and timing

No name, domain, Meta credentials or production student export are needed to plan or develop local fixtures. Do not send credentials in chat.

| When | Input needed | Proposed default if undecided |
|---|---|---|
| Before sizing | About 100 learners per institute confirmed. Check sessions per day, tests per month, staff count, retention and usage of existing accounts | Benchmark all three sizes. Use 12 months for measurement, never as an automatic deletion rule. |
| Before hosted work | Commercial eligibility remains blocked on Hobby. Check Supabase usage and extension availability, existing SMTP, GitHub allowance, disposable restore target, backup key holder and maintenance window | Local-only until eligibility and safe isolation are verified. |
| Before staff pilot | Who may collect, reverse, export and manage accounts | Institute admin does everything. Additional equal admins allowed. Accountant and receptionist optional with phase 1 limits. |
| Before automatic billing | Example anonymised fee structures, instalment dates, concession priority, refunds, tax display, mid-month entry, reminder timing and approval rules | Preview only, no automatic penalty or historic charges. Use current notices only where permitted. |
| Before academic pilot | Year, grading rules, absent handling, reporting language, logo, remarks, rank visibility and publication schedule | April–March IST, attempted marks weighted by maxima, English and Hindi, private ranks off, first-day monthly close after opt-in. |
| Before CRM and timetable | Enquiry sources, stage names, working days, room and class structure, who follows up | Admin owns unassigned work. Standard pipeline and dated exceptions. |
| After Meta review, expected in about ten days | Actual outcome, final product name, domain after purchase, sender, approved templates, locale, consent, pricing and explicit permission for any live test | Keep placeholders internally. No purchase, external messages or queued backlog. |
| Before platform profit launch | Expense categories, anonymised subscription examples, tax treatment, refund policy, allocation method and fiscal period | INR, separate cash and management views, unassigned shared expenses visible, no automated tax claims. |
| Before branch pilot | Confirm ownership, branch roles, quotas, shared students, transfers and consolidated reports | Independent institutes with no cross-branch access. |

At setup time configure only the names documented in `.env.example` and the release checklist through existing secrets settings. Confirm APP_URL, CRON_SECRET, SUPABASE_BACKUP_URL and BACKUP_ENCRYPTION_KEY. Introduce any new scoped scheduler credential through the same secure configuration process. Require a separate decision if the cost constraint changes.

**Definition of done** — A single admin can onboard, enrol, schedule fees, record payments, track progress and publish reports without optional staff or paid external delivery. The operator can see real resource headroom, unresolved work and platform profitability. Ten-institute readiness is backed by recorded measurements and an eligible deployment. No recurring manual job kick, ongoing developer intervention or new paid dependency is required for routine operations.
