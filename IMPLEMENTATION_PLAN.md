# CoachingPulse implementation plan

**Baseline 85cd5c2 · Implementation in progress**

Local work now spans phases 0–7. See the [release checklist](docs/RELEASE_CHECKLIST.md) for migration order, controls, verification and outstanding live checks. The release gates below are acceptance criteria. Local checks alone cannot close them.

| Phase | Implemented locally | Remaining verification or work |
|---|---|---|
| 0 | Backup validation, restore drill workflow, health monitoring and database CI | Hosted run and managed restore |
| 1 | Role policy, roster checks, restrictive grants, scoped reads and teacher report isolation | Compare deployed grants and verify cookie and bearer sessions against staging |
| 2 | Payment attempt recovery, atomic recording, reversal and queued receipt intent | Production reconciliation after local payment races passed |
| 3 | Recipient claims, opt-out failure handling, current-source retries, held outcomes | Live callback order, legacy exceptions and controlled resend review |
| 4 | Optional worker, leases, transactional quota, fee scans, dispatch controls and polling | Hosted scheduler, provider reconciliation and pilot load. Queue mode now submits manual reminders in one request and supports cancellation |
| 5 | Director admissions, explicit matching, guardian grants, acceptance and sibling switching | Real email setup, revocation and pilot |
| 6 | Membership history, transactional roll calls, date filters, group marks and attendance, Latin and Hindi PDFs | Historical evidence, print proof and any additional scripts |
| 7 | Shared plan and template rules, extracted portal screens, browser checks and release guide | Hosted release drill and real inbox checks. The three portals now use separate tab components and 12 browser journeys run at both widths |

The first release protects records, payments and family communications. The second finishes existing customer workflows. Product expansion follows separately. Finding numbers match the senior engineering review. Paths are relative to `school-portal/`. Proposed files and commands do not exist yet unless stated otherwise.

## Delivery order

| Phase | Scope | Review IDs | Rough effort |
|---|---|---|---|
| 0 | Restore backup and health monitoring, establish database CI | 1, 7, test infrastructure | 2–4 days |
| 1 | Enforce institute, staff and roster boundaries | 4, 5, 18 | 4–7 days |
| 2 | Protect payments and invoice balances | 3 | 2–4 days |
| 3 | Prevent duplicate or inappropriate messages | 2, 8, 9, 10 | 4–7 days |
| 4 | Move sending into durable background processing | 11, 15 | 5–10 days |
| 5 | Complete guardian access and admissions | 6, 12 | 6–12 days |
| 6 | Preserve academic history and correct reports | 13, 14, 16, 20 | 5–10 days |
| 7 | Consolidate rules, simplify portals and finish release checks | 17, 19, remaining test gaps | 4–8 days |

Estimates assume one engineer, include targeted tests, and exclude waiting for accounts, third-party approvals or unknown production data repairs. Start phases 1–3 locally while restoring operational coverage. Establish a recoverable backup before production data changes. Phase 4 builds on phase 3. Phase 5 requires phase 1. Move the empty-attendance display fix from phase 6 into the first patch release if convenient.

## What I need from the owner

| When | Input or access | What I can do without it |
|---|---|---|
| Before restoring production checks | Confirm canonical production origin if Vercel has multiple domains. Provide access to manage the repository's Actions secrets and see the Supabase connection options, or enter the values in GitHub yourself. | Prepare workflow changes, diagnostics and local checks. |
| Before production migration | Access to deployed schema, migration history, policies, grants and a disposable restore target. Identify who holds the backup decryption key and the acceptable maintenance window. | Build migrations and fixtures from checked-in SQL. No student export is needed for development. |
| Before enforcing subscription policy | Confirm which actions expired subscribers can perform and whether suspended directors retain export access. | Default to blocking suspended tenants, permitting expired directors read/export and renewal only, and preserving operator recovery. Keep these as proposed rules until confirmed. |
| Before live messaging | Confirm the active Meta or Gupshup sender, approved template names and locale, a consenting test number, and access to configure webhook and worker scheduling. Confirm any budget for scheduled infrastructure. | Use a fake provider, simulate delivery callbacks and keep real dispatch disabled in staging. |
| Before guardian and academic pilot | Choose a pilot institute, confirm whether guardians have individual email addresses, required print languages, and whether historical attendance registers exist. | Assume existing email/password auth, explicit child links, April–March IST academic years and English/Hindi samples. Flag unknown history. |
| Before expanded billing | Confirm reminder timing, fee instalment rules, GST settings, discounts, reversal authority and any payment provider. | Preserve existing ledger amounts and current notice plus seven-day overdue logic. Defer new billing policies to the optional roadmap. |

Keep credentials in the relevant secret manager. No passwords, tokens, backup keys or identifiable student records are needed in chat. Existing GitHub log access does not establish permission to edit production settings.

## Phase 0 · Restore operational coverage

### 0.1 · Backup and health checks (#1, #7)

- [Backup run](https://github.com/tangyeel/Coaching-whatsapp-testing/actions/runs/52263213374) failed during `pg_dump` because the runner could not reach the IPv6 database endpoint. Artifact upload was skipped. In `.github/workflows/backup.yml`, use a runner-reachable connection supported for dumps, such as the project's IPv4 session pooler if available. Verify TLS and server/client major versions. Install the matching dump client explicitly. Keep encryption before upload and clean temporary plaintext on failure.
- Validate the encrypted artifact by decrypting in an isolated job and checking its archive contents. Schedule a periodic restore into a disposable compatible database with outbound integrations disabled. Compare table counts, invoice/payment sums, foreign keys, policies and representative reads. Record time to restore, latest successful artifact, retention, key recovery and storage dependencies in `docs/MAINTENANCE.md`. Inventory logo storage and Auth recovery separately. A database dump alone does not prove both can be recovered.
- [Health run](https://github.com/tangyeel/Coaching-whatsapp-testing/actions/runs/52426652839) and [previous run](https://github.com/tangyeel/Coaching-whatsapp-testing/actions/runs/52331461004) exited before HTTP. Set missing Actions secret `APP_URL` to the verified production origin. Keep `CRON_SECRET` aligned with the deployment. In `.github/workflows/health-monitor.yml`, distinguish configuration, DNS/timeout, authorization, database and stale-cron failures. Validate HTTP 200 and healthy JSON from `app/api/ping/route.js`. Redact response details in alerts.
- Add an independent freshness check for missing backups and missed monitor runs. Proposed thresholds are 30 hours for daily backups and 12 hours for six-hour checks.

**Exit evidence** — A successful encrypted upload and isolated restore, one successful authenticated ping, a simulated stale heartbeat that alerts, and evidence of the next scheduled runs. A failing monitor alone does not establish a production outage.

### 0.2 · Database and test foundation

- [Main CI](https://github.com/tangyeel/Coaching-whatsapp-testing/actions/runs/52233455002) passed lint, 130 tests and build. Preserve those checks in `.github/workflows/ci.yml`. Add separate database, API and browser jobs with synthetic data. Proposed scripts in `package.json` are `test:db`, `test:api` and `test:e2e`. Keep existing `npm test` for fast unit checks.
- Fix a discrepancy identified while planning. The explicit list in `scripts/bundle-sql.mjs` omits `supabase/migrations/20261225_function_search_path_hardening.sql`. Include it before the seed, check function signatures against fresh installs and fail CI when migration files are unlisted or duplicated. Regenerate with `npm run db:bundle` and compare `supabase/setup_all.sql` with the committed bundle. Preserve the historical dependency order.
- In proposed `tests/db/`, apply the bundle to a fresh local Supabase instance with Auth roles available. Separately upgrade a prior schema with populated fixtures. Check function permissions, RLS, constraints and seed behavior. Test any claimed rerun safety, including unguarded triggers. Document the verified installation and upgrade paths.
- Create two institutes, two batches each, assigned and unassigned teachers, two siblings sharing a phone, a multi-batch student, a suspended tenant, an expired trial and partial invoices. Use real scoped sessions for permission tests. Stub Meta, Gupshup, email and Telegram. Reject production URLs in test setup.

**Exit evidence** — Both installation paths succeed and produce equivalent expected policies and functions. A deliberately broken policy or omitted migration fails the appropriate CI job.

## Phase 1 · Authorization and tenant boundaries (#4, #5, #18)

1. In `lib/auth.js`, separate identity resolution from action authorization. Reject inactive profiles and missing or suspended institutes for tenant actions. Define explicit permissions for global operator, director, assigned teacher and linked guardian. Preserve operator recovery without requiring an institute. Reuse `lib/trial.mjs` and quota state for time-based decisions. Return consistent 401, 403 and subscription errors.
2. Inventory handlers in `app/api/` by allowed roles, read/write action, institute scope and privileged database calls. Start with `students`, `analytics/attendance`, `messages/history`, `attendance/sessions`, `assessments`, `fees` and exports. Replace checks that implicitly admit every non-teacher with explicit allowed roles before enabling guardian accounts. Check admission, PDF and webhook access separately because they use different credentials.
3. In `lib/auth.js` and `lib/studentBatches.mjs`, implement a shared roster check. Resolve the saved session or assessment first, derive its institute and batch, reject conflicting client identifiers and verify assignment. Validate every submitted student against that batch in one query before writing. Reject missing, duplicate, archived or ineligible IDs. For historical corrections use phase 6 membership dates or require director review when uncertain.
4. Apply the check to `app/api/attendance/sessions/route.js`, `app/api/assessments/[id]/results/route.js`, `app/api/messages/send/route.js` and `lib/whatsappSend.js`. Apply assignment filters to individual student history in `app/api/student/profile/route.js`. Select explicit safe fields and omit financial information for teachers.
5. Review existing grants and policies in `supabase/schema.sql` and subsequent migrations. Add forward migrations for scoped reads/writes and active membership checks. Use a user-scoped client in `lib/supabase/server.js` matching the validated bearer or cookie identity. Migrate ordinary routes incrementally. Keep `lib/supabase/admin.js` limited to documented privileged paths with explicit checks. Verify actual table and column grants for provider credentials.

**Tests** — In proposed `tests/api/access.test.mjs` and `tests/db/permissions.sql`, cover each role, both tenants, missing sessions, revoked accounts, suspended institutes, restored access, conflicting session/batch IDs, mixed rosters and multi-batch histories. Exercise both route handlers and direct RLS-scoped queries. Confirm denials leave records, credits and provider calls unchanged.

**Release gate** — Every route has an explicit access decision. Teachers receive no fee data, guardians cannot access staff lists, and suspending an institute affects existing sessions. Roll back individual client conversions without relaxing database policies.

## Phase 2 · Financial integrity (#3)

1. In `app/dashboard/page.js`, create one payment attempt ID when the user starts a payment. Include `idempotency_key` in the POST and reuse it after timeout or retry. Retain a pending reference through refresh, reconcile before offering a second attempt, and generate a new ID only for a distinct payment.
2. In `app/api/fees/payments/route.js`, validate integer paise, mode, date and attempt ID. Remove the manual insert fallback after verifying the RPC migration. On ambiguous database errors, return a recoverable status and resolve the same attempt. Never insert a second row as error recovery.
3. Extend `record_fee_payment` from `supabase/migrations/20261223_production_hardening.sql` in a new migration. Lock the invoice, verify tenant and remaining balance, and handle duplicate keys under concurrency. Return the existing receipt for an identical replay and 409 for changed financial inputs. Reuse the existing unique index. Keep receipt allocation, payment and audit consistent. Serialize cancellation and reversal with payment writes in `app/api/fees/invoices/route.js` and the payment route.
4. Record one receipt notification intent per committed payment. A replay must not issue another receipt, audit event or WhatsApp send. Connect to phase 3 event keys.

**Tests** — Proposed `tests/api/payments.test.mjs` covers two simultaneous identical submissions, a lost response, different amounts on the same key, independent partial payments, overpayment, wrong tenant, cancellation during payment, reversal, database timeout and a missing RPC. Assert final ledger sum, invoice status, receipt count and notification count.

**Release gate** — Reconcile before/after invoice totals on staging. Install RPC updates before the new client, then enforce required IDs after older clients refresh. Pause new payment entry on an integrity failure while preserving receipt lookup and existing balances.

## Phase 3 · Safe dispatch and retries (#2, #8, #9, #10)

### 3.1 · Make a database claim a condition of sending

- In a new `supabase/migrations/` file, extend `message_recipients` with institute, event key, source type and ID, reminder stage, original recipient ID, attempt count and claim state. Add a unique claim per institute and logical event. Keep existing job IDs for display and grouping. Preserve historical rows without inventing missing source IDs.
- Define a logical event by source record, intended guardian, message purpose and explicit revision. Examples include an absence record, a result, an invoice notice, an overdue nudge or a payment receipt. Include invoice ID for siblings and multiple bills. A normal retry keeps the key. An intentional resend creates a new authorized revision with actor and reason.
- In `lib/whatsappDispatch.js`, replace the ignored recipient upsert result with an atomic claim returning only work owned by the caller. Dispatch only claimed rows. A failed insert blocks the provider call. A duplicate returns the existing outcome. Tie quota reservation to claimed records using `lib/quota.mjs`, and release unused credits once. Audit counters against stored outcomes.
- In `loadOptedOutTails`, return an explicit lookup failure when the database is unavailable. Pause and retry later without charging credits. Check shared and institute scopes before dispatch, including retry paths. Retain STOP and START handling in `app/api/whatsapp/webhook/route.js`.

### 3.2 · Rebuild each retry from current records

- In `app/api/messages/retry/route.js`, claim failures atomically and carry original recipient IDs through every result. Replace phone-number matching with ID-based reconciliation. For old snapshots lacking trustworthy references, require a fresh preview instead of automatic replay.
- In `lib/whatsappSend.js` and `lib/whatsappAlerts.mjs`, reload the tenant-scoped invoice, balance, status, current authorized contact and reminder stage. Skip settled, cancelled, opted-out or superseded notices. Recalculate partial balances. If the destination changed, require a new authorized send. Recheck corrected attendance, current marks and reversed receipts similarly.
- Stamp the correct source field after provider acceptance, including `notice_sent_at` versus `overdue_nudge_sent_at`. Persist provider ID and outcome. Separate acceptance, delivery, read, permanent failure and unknown outcome. On timeout after submission, hold for webhook reconciliation or operator review. A local claim cannot guarantee exactly-once delivery across an external network.
- Update `components/dashboard/DashboardMessagesTab.js` and `app/api/messages/history/route.js` to distinguish skipped, retryable and uncertain outcomes. Prevent blanket retry of uncertain sends.

**Tests** — Proposed `tests/api/dispatch.test.mjs` uses a recording fake provider and the real test database. Run concurrent submissions from separate jobs, failed insert, STOP lookup failure, STOP after queueing, sibling results with one failure, two invoices for one student, payment before retry, amended score, nudge retry, duplicate webhook and timeout after acceptance. Assert provider calls, remaining credits, recipient IDs, stamps and history.

**Release gate** — Introduce keys and claims before switching callers. Disable affected sends if reconciliation diverges. Preserve unknown outcomes for inspection and never replay the full backlog automatically.

## Phase 4 · Reliable background work (#11, #15)

1. Extend the phase 3 recipient rows with `available_at`, `lease_until`, lease owner, attempt limit and last error category. Index due work by state, time and institute. Add service-only claim/finalize RPCs using row locks and bounded batches. Use the same job tables instead of adding a separate queue product initially.
2. Change `app/api/messages/send/route.js`, retry, assessment save, invoice and payment routes to persist complete recipient intent before responding. Return a job ID and queued counts. Record business events transactionally with the source write where appropriate. Replace browser-driven continuation in `lib/chunkedSend.mjs`, `app/teacher/page.js` and `app/dashboard/page.js` with job polling and refresh recovery. Preserve old response fields during rollout without displaying queued work as sent.
3. Add a protected `app/api/cron/dispatch/route.js` and shared worker logic. Proposed default is a managed scheduler calling it every minute, subject to the deployed plan. Verify available cadence and credentials first. Reuse cron authentication and heartbeat handling. Cap per-institute work, rotate tenants, respect daily caps, back off on transient errors and pause invalid sender configurations. Recover expired pre-send leases. Treat interrupted in-flight calls as uncertain.
4. Convert `app/api/cron/fee-reminders/route.js` to enqueue eligible invoices in pages. Persist the scan position and completion state, resume across invocations, and ensure every institute receives a turn. Use separate keys for each reminder stage. Keep `vercel.json`, `lib/cronJobs.mjs`, `lib/cronHeartbeat.mjs` and monitoring aligned. Track oldest pending work and time since a completed scan separately from a successful cron invocation.
5. Expose backlog age, failed counts, held sends, credit discrepancies and worker heartbeat through `app/api/admin/messaging-metrics/route.js` and `components/admin/MessagingMetricsTab.js`. Provide a per-institute pause and a global dispatch stop.

**Tests** — Proposed `tests/api/worker.test.mjs` covers closing the browser, concurrent workers, worker termination before and after submission, expired leases, provider throttling, quota exhaustion, late callbacks and interrupted scans. Seed several institutes including one with over 500 invoices. Confirm later institutes make progress and all remaining eligible rows are revisited. Test the scheduler with a fake clock.

**Release gate** — Run the selector in preview mode and compare recipients to the old path. Enable one pilot institute with exactly one sending path. During rollback pause workers, reconcile claimed and unknown rows, then resume only untouched events. Keep history readable throughout.

## Phase 5 · Guardian access and admissions (#6, #12)

### 5.1 · Complete the existing student portal

- Compare deployed profile constraints and existing `students.auth_user_id` links to `supabase/schema.sql`. Use the existing `student` route role for linked family accounts and a new `guardian_students` relationship for multiple children. Default to one institute per account for the first release. Queue cross-institute or ambiguous links for review. Do not infer access from a shared email or phone alone.
- Add an institute-admin invitation and revocation path under `app/api/students/`. Reuse the existing Auth invitation/password setup flow. Store invitation expiry and audit acceptance, resend and revocation. Backfill only confirmed account links. Enable the role after phase 1 permission tests pass.
- Update `app/login/page.js`, `app/api/auth/profile/route.js`, `app/api/student/profile/route.js` and `app/student/page.js`. Resolve linked children using authenticated user ID, require explicit selection for siblings, and check the link on every read including receipts and downloads. Remove the unrestricted email fallback. Show a useful unlinked-account state.
- Add RLS policies for the minimum family data and verify no access to institute rosters, messaging history or staff actions. Keep WhatsApp PDF links separately scoped and expiring. Decide whether revocation should invalidate outstanding links and implement a link version if needed.

**Tests** — Invite, accept, log in, recover password, switch siblings, expire or revoke access, archive a student, reuse an invite, request an unrelated student and attempt staff-only routes. Verify a director and teacher still reach their own portals.

### 5.2 · Close the admission loop

- In `app/api/admit/route.js`, validate a selected batch against the active institute. Preserve rate limits and the honeypot. Distinguish family applications from platform demo requests.
- Add director-only `app/api/admissions/route.js` and `app/api/admissions/[id]/convert/route.js`. Provide paginated pending, approved and rejected views, notes and follow-up date. Add conversion references, decision actor and timestamps to `admissions`.
- In proposed `components/dashboard/AdmissionsTab.js` and `app/dashboard/page.js`, support review, duplicate suggestions, placement and rejection. Convert in one transaction with capacity enforcement, roster membership and audit. Link to an existing student only after explicit selection. Preserve sibling applications using the same phone. Repeated conversion returns the original student.

**Tests** — Submit through the public page, see the application only in the correct institute, reject an invalid batch, convert concurrently, reach plan capacity, simulate failed membership insertion and reject an application. Confirm no partial enrolment and no duplicate students.

**Release gate** — Demonstrate a new applicant becoming an enrolled student with a working guardian sign-in. Disable invitations or conversions separately if needed. Keep applications and existing links intact.

## Phase 6 · Accurate history and reports (#13, #14, #16, #20)

1. **Effective membership.** Keep `student_batches` for current rosters and add a history table with institute, student, batch, inclusive start, exclusive end, change source and actor. Prevent overlapping intervals for the same student and batch. Update `lib/studentBatches.mjs`, `app/api/students/transfer/route.js`, archive, import and `app/api/batches/rollover/route.js` to change active membership and history atomically. Preserve the primary batch pointer. Backfill from reliable enrolment and transfer evidence only. Mark incomplete ranges as unknown.
2. **Holiday integrity.** Move session and record writes in `app/api/attendance/sessions/route.js` into a transaction. Save holidays as batch sessions, preserve correction history, check every write and handle switching back to teaching days. Query relevant holidays from sessions joined to membership intervals. Count a session once per student, including multi-batch students, and exclude holidays from the denominator.
3. **Shared statistics.** Add `lib/attendanceStats.mjs` or an equivalent shared query with a single definition for eligible recorded sessions. Show present divided by recorded non-holiday sessions. Treat missing roll calls as unrecorded. With zero eligible records return null and show “No attendance recorded”. Apply to `app/api/student/profile/route.js`, `app/api/analytics/attendance/route.js`, `components/ReportCardModal.js`, `app/student/page.js`, `lib/replyHandler.mjs` and PDF output. Suppress automatic praise or warnings without evidence.
4. **Period selection.** Add validated date/batch filters with month, academic year and custom range presets to the student profile and attendance analytics APIs. Calculate aggregates before limiting recent rows. In `components/charts/AttendanceAnalyticsView.js` and `components/StudentProfileModal.js`, show the applicable period, data gaps and drill-down. Reuse the same selection for printed reports.
5. **Multilingual PDF.** In `lib/reportCardPdf.mjs`, replace lossy character substitution with a renderer supporting embedded licensed fonts and shaping for confirmed scripts. Check server deployment size and pagination. Preserve the seven-day token, no-store headers, rate limit and restricted logo handling in `app/api/report-card/[token]/route.js`. Test real glyph rendering with synthetic names.

**Tests** — No records, holidays only, failed holiday change, corrected session, multiple batches on one day, transfer mid-month, leaving and rejoining, April boundary in IST and partial legacy history. Sample calculation with eight present, two absent and two holidays must show 80% and two excluded holidays. Compare portal, print, WhatsApp and PDF figures. Render English, Hindi, long names and multi-page assessments for visual checks.

**Release gate** — Reconcile a pilot register against the calculated report. Preserve legacy records and compare old/new totals before switching reads. Never backfill missing sessions as present or absent.

## Phase 7 · Maintainability, test coverage and release (#17, #19)

- Establish one plan definition for `lib/plans.js`, `lib/planLimits.mjs` and seeded defaults. Preserve explicit institute overrides and legacy aliases. Verify yearly rollover despite legacy monthly field names. Generate reminder descriptions from the real schedule in `lib/whatsappAlerts.mjs`. Remove unsupported timing claims unless the expanded schedule is approved.
- Define a shared template registry used by `lib/templates.js`, `lib/whatsapp.js` and `lib/feeReceipt.mjs`. Preserve existing provider parameter order and locale. Verify all six utility templates with fixtures including zero marks. Update `docs/WHATSAPP_TEMPLATES.md` and keep announcements paused.
- Extract one screen at a time from `app/dashboard/page.js`, `app/teacher/page.js` and `app/admin/page.js`. Start with payment entry, then roster, attendance, assessments and tenant management. Reuse `components/dashboard/`, `components/admin/`, `components/ui/` and shared utilities. Keep API signatures, tab navigation, mobile layout, focus behavior, dark Gabarito styling and white print sheets. Separate refactoring commits from behavior changes.
- Add browser flows in proposed `tests/e2e/` for enquiry to institute provisioning, invitation and recovery, teacher roll call, Excel marks including zero, guardian access, admission conversion, invoice to reversal, interrupted job recovery and cancellation. Run desktop and mobile widths, keyboard-only dialogs, focus return, reduced motion and print checks. Verify teacher responses and UI exclude finances.
- Update `PROJECT_MAP.md`, `PRODUCT.md`, `README.md`, `docs/MAINTENANCE.md`, `docs/SUPABASE_SETUP.md` and `.env.example` as each phase ships. Document migration order, worker recovery, report definitions, backup restore, disabled features and secret names only.

**Release gate** — Require unit tests, lint, production build, fresh and upgrade migration tests, API permission tests and critical browser journeys. Use mock external providers in CI. Review any new warnings. Record staging evidence and a rollback owner before enabling the pilot.

## Rollout and recovery checklist

- [ ] Capture deployed version, applied migrations, table grants, active sender configuration and latest verified restore. Compare the live schema to the repo before writing migration assumptions into production.
- [ ] Add schema changes first, backfill in restartable batches and verify counts by institute. Report unresolved links, duplicate events and balance differences for review. Avoid destructive schema cleanup in the initial release.
- [ ] Enable one pilot institute. Verify staff access, sample register totals, invoice reconciliation, credits and message outcomes. Real test messages require an approved recipient and explicit authorization.
- [ ] Observe a complete fee-reminder and maintenance cycle plus backup and monitor results. Expand in waves only after reconciling exceptions.
- [ ] Stop rollout immediately on cross-tenant exposure, duplicate financial records, duplicate dispatch or unexplained balance changes. Pause the affected feature, retain audit evidence, reconcile in-flight work and revert application behavior to a compatible safe version. Restore databases only through a separately reviewed recovery procedure.

## Optional product roadmap after core remediation

The commercial ranking is a hypothesis. Validate demand with pilot directors before committing to larger builds. Items 2–4 build on work already included in phases 5–6. The sizes below cover incremental scope only. S means up to one day, M means 1–3 days, L means 4–7 days and XL means one to three weeks or more for integrations.

| Rank and size | Implementation and starting paths | Acceptance example and owner decision |
|---|---|---|
| 1 · L | Recurring fees. Extend `lib/feePackages.mjs`, `app/api/fees/invoices/route.js` and `lib/cronJobs.mjs` with dated fee schedules, instalments, concessions, preview and a unique schedule-period key. | Replaying a month creates one invoice. Leaving stops future invoices. Confirm proration, holidays and discounts. |
| 2 · M | Admissions CRM. Extend the phase 5 inbox with lead source, counsellor, demo, next action, lost reason and conversion reports. | One converted enquiry counts once across filters. Confirm stages and who owns follow-ups. |
| 3 · L | Academic analytics. Add `app/api/analytics/marks/route.js` and extend `components/charts/` with subject trends, comparable test percentages, batch median, distributions, student drill-down and exports. | A zero score counts, a missing test stays missing and different maxima normalize correctly. Confirm weighting and rank visibility. |
| 4 · L | Parent WhatsApp menu. Extend `lib/replyHandler.mjs`, `lib/inboundRouting.mjs` and the webhook with short-lived institute and child selection, receipts, attendance, report links and staff escalation. | Shared numbers never reveal the wrong child's record. STOP remains available throughout. Confirm language and escalation destination. |
| 5 · XL | Online collection. Extend the payment service with a provider adapter, payment link, verified webhook, unique provider transaction ID, reconciliation, refunds and exception list. | Duplicate and out-of-order callbacks produce one receipt. Redirects alone cannot mark bills paid. Confirm provider, settlement account ownership and refund policy. |
| 6 · M | Intervention tracking. Extend `app/api/analytics/attendance/route.js` and dashboard with consecutive absence and declining performance rules, assigned follow-ups and resolution notes. | Holidays and missing records do not trigger absences. Confirm thresholds and staff access. |
| 7 · L | Receptionist and accountant permissions. Extend phase 1 roles, policies, invitations and dashboard navigation. | Reception can process leads without recording payments. Accountants cannot edit marks. Confirm export and reversal rights. |
| 8 · L | Timetable. Extend `app/api/batches/` with recurring sessions, rooms, assigned teachers, exceptions and rescheduling. | Prevent overlapping room or teacher bookings. A cancelled class creates no absence. Confirm scheduling rules. |
| 9 · L | Homework. Add assigned-batch tasks, due dates, private file storage and completion status in `app/teacher/` and `app/student/`. | Unlinked families cannot download materials. Confirm file limits and submission expectations. |
| 10 · M | Director summary. Add a daily digest to `lib/cronJobs.mjs` using reconciled collections, outstanding amounts, admissions and dispatch exceptions. | One digest per institute and local day. Confirm destination, time and permitted content. |
| 11 · XL | Multi-branch. Add organization membership above institutes, explicit branch grants and consolidated reporting in `app/api/admin/institutes/`. | Branch staff remain isolated and owner totals reconcile to branch totals. Confirm branch ownership and shared students. |
| 12 · L | QR attendance. Extend `lib/qrSvg.mjs` and `app/api/attendance/sessions/route.js` with expiring session codes, roster checks, duplicate protection and manual corrections. | Reject expired codes and repeat scans. Confirm whether reception or students operate the scanner. |

## First implementation package

Begin with the backup and health workflow repairs, a migration inventory check and isolated database fixtures. Supply the first review with workflow evidence, restore results and the exact policy matrix for phase 1. Track proposed tests separately from actual passing checks. Nothing in this document records a completed fix.
