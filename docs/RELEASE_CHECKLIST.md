# CoachingPulse release checklist

This is a local migration candidate. Live checks require a disposable Supabase project, a verified backup and an institute selected for the pilot. Do not apply the fresh bundle to a populated project.

## Access and data boundaries

| Caller | Allowed access | Where to check |
|---|---|---|
| Public applicant | Submit a lead for an active institute and valid batch | `app/api/admit` |
| Guardian | Own profile, password and explicitly linked children. Choose a child when several are active. | `app/api/student/profile`, `guardian_students` |
| Teacher | Assigned roster, attendance, assessments, reports and own academic sends. No fee queries. | `lib/accessPolicy.mjs`, `lib/academicAccess.mjs`, `lib/auth.js` |
| Director | Institute administration, admissions, guardian access and billing. Expired directors can read and request renewal. | `lib/directorRoute.js`, `app/api/admissions`, `app/api/students/guardian` |
| Global operator | Platform administration and recovery, including messaging pause | `app/api/admin` |
| Scheduler | Authenticated maintenance and dispatch | `lib/cronJobs.mjs`, `app/api/cron` |
| WhatsApp and PDF | Provider verification and scoped expiring report tokens | `app/api/whatsapp/webhook`, `app/api/report-card/[token]` |

Service access handles cross-table mutations, guardian lookup, appointment of staff, invitations, private credentials, and messaging. Browser roles have limited read grants. Guardian records are returned by server routes only. Review live grants including existing column grants, inherited roles and functions before rollout.

## Upgrade order

1. Check deployed migrations against `scripts/bundle-sql.mjs`. Restore an encrypted backup to a disposable database. Verify record counts, invoice balances and authorization there.
2. Apply the missing migrations in order. For a database up to date through the previous hardening release the new files start at `20261226_workspace_access.sql` and end at `20270104_organizations.sql`. The intermediate migrations cover grants, payments, dispatch and enrolment. Run the app and SQL together in staging before scheduling the production change.
3. Confirm no previously authenticated account loses its intended role. Review student auth links manually where the institute or profile role disagrees. Grant access from Admissions only after checking the email. The first authorized child read records acceptance. Unaccepted grants expire after seven days. Auth email links may expire earlier. Revocation blocks portal reads. Existing signed report links have their own seven-day expiry.
4. Test the pilot with fake data. Reconcile balances, pending receipts, reversible payments, batch transfers, duplicate applications and missing attendance. A primary roster change and its history are written in the same transaction. Older enrolments start with an observed membership date, so historical holidays may be incomplete. Existing recorded attendance remains visible.
5. Keep the previous release available. Roll back the app only to a version compatible with the new payment and membership contracts. Pause sends first, retain claim and payment keys and avoid restoring broad grants.

## Scheduling and recovery

- Delivery is disabled unless WHATSAPP_DELIVERY_ENABLED is explicitly true. Keep it disabled during the zero-spend pilot. The other defaults are `DISPATCH_QUEUE=false` and `DISPATCH_PAUSED=false`. Configure a scheduler to GET `/api/cron/dispatch` every minute using the Authorization Bearer header with `CRON_SECRET`. Enable queue mode in staging after confirming scheduler availability. Validate that the heartbeat advances and run one opted-in test before production. A heartbeat older than five minutes is stale in queue mode. Existing daily jobs remain in `vercel.json`.
- The worker scans fee notices in pages of 50. It rotates institutes and reads the latest payment, invoice, absence or assessment before attempting delivery. Check completion time in operator messaging metrics. A notice and the single nudge at seven days overdue use separate event keys.
- Stop all new template sends with `DISPATCH_PAUSED=true`. Pause one institute in operator messaging controls. An already accepted provider call cannot be recalled. Leave paused work intact. Recover expired pre-send leases automatically. Review held records against the provider and reserved credits before any manual action. Never clear a claim to force a retry.
- In the director Messages tab, watch processing jobs, cancel queued recipients and retry only verified failures. Cancellation skips pending and leased recipients. It cannot recall in-flight sends. In queue mode a manual overdue selection is submitted in one request with up to 1,000 invoice and student references. The server reloads ledger details. Only an explicit queue-disabled response permits the old browser chunk loop. Legacy rows without source identifiers require a fresh preview. When queue mode is disabled the immediate path still uses the same opt-out and claim checks. Keep queue mode on until outstanding work is reconciled.
- Set GitHub Actions `APP_URL`, `SUPABASE_BACKUP_URL`, `BACKUP_ENCRYPTION_KEY` and `CRON_SECRET` in the appropriate settings. Confirm successful encrypted backup, restore, health check, freshness check and a full maintenance cycle. See [maintenance](MAINTENANCE.md).

## Earlier local verification

See [current roadmap evidence](LOCAL_PROGRESS.md) for the newer staff, billing, reporting and operations work.

Run the browser checks separately before building. The local fixture server binds to 127.0.0.1 on port 3210. It handles synthetic Auth requests and Playwright intercepts browser API calls. Use installed Chrome on Windows or install Playwright Chromium on Linux. No external database URL is required for either database suite.

| Command | Latest local result |
|---|---|
| npm test | 145 unit tests passed |
| npm run db:check | SQL inventory and generated bundle passed |
| npm run test:db | Fresh install and populated upgrade passed in PGlite |
| npm run test:concurrent | Seven scenarios passed in an isolated PostgreSQL 17 cluster with three clients. Node also counts the parent test |
| npm run test:e2e | 12 journeys at 1366 × 850 and 390 × 844 passed in Chrome |
| npm run lint | Passed with ten existing image element warnings |
| npm run build | Production build passed |
| npm run test:api | 18 compiled handler tests with intercepted network calls passed |
| git diff --check | Passed |

Browser checks cover sibling switching, report print styles and focus return, admissions, attendance, payment retry, operator onboarding, password setup and recovery with existing sessions, spreadsheet zero scores, retry after reload, receipt reversal and queued cancellation.

Concurrent checks cover replay, partial collections, overpayment, cancellation, reversal, the final admission seat, worker claims, cancellation against a leased worker, charging and refunds. The two-institute scan includes 501 extra invoices, verifies progress under contention and repeats the scan to check deduplication.

## Evidence still needed before rollout

- Run hosted CI including the Linux encrypted restore drill. Test an actual managed restore separately. Verify live grants, migration history, account roles, balances and outstanding provider outcomes before cutover.
- Check real invitation and recovery emails, redirects, revocation, printed report samples and historical membership data with the pilot.
- Confirm scheduler frequency and observe a complete maintenance cycle. Review live provider credentials, templates, callback ordering, credit totals and ambiguous deliveries with the operator. Obtain explicit permission before any real message.
