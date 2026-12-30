# Maintenance notes

## Recovery and monitoring

1. In GitHub Actions settings, set the repository variable or secret `APP_URL` to the verified HTTPS production origin. A secret overrides a variable. Keep `CRON_SECRET` synchronized with the deployment. The probe sends the bearer header, rejects redirects and requires healthy JSON including an empty stale-cron list. Test the workflow manually after deployment.
2. Set the Actions secret `SUPABASE_BACKUP_URL` to the project's reachable TLS session connection. Use the session pooler on port 5432 when the runner cannot route to the direct IPv6 address. Keep the application transaction pooler separate. The workflow falls back to `SUPABASE_DB_URL` only when the backup URL is absent. Keep `BACKUP_ENCRYPTION_KEY` recoverable outside Actions and retain old keys for the corresponding archives.
3. The backup streams a matching-major PostgreSQL dump into GPG and reads the decrypted archive with pg_restore before uploading it for 30 days. CI restores synthetic data on a disposable PostgreSQL service. Neither establishes recoverability of deployed Supabase Auth, storage assets or role grants.
4. After the first successful production upload and regularly thereafter, restore a copy into an isolated compatible target with external integrations disabled. Verify decryption, archive contents, extension versions and managed schemas before restoring. Use pg_restore with exit-on-error, no-owner and no-privileges against the empty disposable target only. Reapply reviewed grants, check RLS, compare tenant counts, payment sums, active rosters, sample reports and linked accounts against the backup snapshot. Verify logos from a separate storage copy. Record artifact ID, key version, elapsed time, discrepancies and operator. Keep decrypted data off shared disks.
5. The freshness workflow checks successful health runs within 12 hours and encrypted artifacts within 30 hours every three hours. It depends on Actions itself. Keep an independent external monitor for Actions outages. Never put credentials in monitor URLs.

## Local release checks

Run `npm run db:check`, `npm test`, `npm run test:db`, `npm run lint`, `npm run build`, then `npm run test:api`. The last command uses the compiled routes. Database tests run embedded PostgreSQL with synthetic Auth and Storage objects. Validate against managed staging separately. Check for legacy accounts relying on email matching and explicitly link them before deploying the student access change.

Short runbook for the things that are easy to get wrong. Anything a route or a
screen relies on is listed under "Where the logic lives" so a fix happens in one
place instead of five.

## Applying migrations

Use `supabase/setup_all.sql` only for an empty installation. For existing projects,
compare applied migrations to the explicit order in `scripts/bundle-sql.mjs`.
Apply only pending files in that order. Check the function hardening migration
before `20261226_workspace_access.sql`. The latter adds restrictive authenticated
policies and requires active profiles and institutes, except for active global
operators. Register new migrations in the script, then run `npm run db:bundle`.

`20261202_document_numbers.sql` adds two unique indexes:

* `fee_invoices (institute_id, invoice_no)`
* `fee_payments (institute_id, receipt_no)`

If either fails, the database already holds duplicate numbers from the old random
generator. Find them first, renumber, then re-run the file.

The only gap that cannot be fixed by re-running is a table whose shape changed
after a partial run. Those are additive in every file here, so it has not
happened.

## Where the logic lives

| Concern | Module |
| --- | --- |
| GST and package arithmetic | `lib/feePackages.mjs` |
| Invoice and receipt numbering | `lib/documentNumbers.mjs` |
| Batch membership reads and writes | `lib/studentBatches.mjs` |
| Input and select classes | `lib/uiClasses.mjs` |
| Academic year boundaries | `lib/academicYear.mjs` |
| Plan limits and capacity | `lib/planLimits.mjs` |
| WhatsApp dispatch and alerts | `lib/whatsappSend.js`, `lib/whatsappAlerts.mjs` |
| Quota and billing month | `lib/quota.mjs` |
| Cron jobs | `lib/cronJobs.mjs` |
| Failure alerts (Telegram) | `lib/telegram.mjs`, `lib/monitor.mjs` |

A screen never owns a money calculation. If a total looks wrong, read
`lib/feePackages.mjs` first; the invoice route, the receipt modal and the settings
preview all delegate to it.

## Batch membership rules

`student_batches` is the roster. `students.batch_id` is only the primary pointer
used by messages, exports and older screens, and it must always be one of the
student's live batches or `null`.

* Adding the student to a batch never removes them from another one.
* Removing the student from a batch deletes that one membership row. It does not
  archive the student and it does not touch attendance, marks or invoices.
* Archiving a student deletes their memberships, so a batch headcount never
  counts leavers.
* A rollover deletes the membership of anyone unticked from that batch. Only
  `deactivate_left: true` also marks them as having left the institute.
* A batch that is soft deleted (`deleted_at` set) never appears as a membership
  chip, even if old rows still reference it.

## Document numbers

Numbers come from `next_document_number(institute_id, kind, year, step)`, a
`SECURITY DEFINER` function over `document_counters`. Format is
`PREFIX-YYYY-00001`. A bulk invoice run reserves one block, so a run of 200 is
`00001`..`00200` with no gaps inside the block.

If the RPC is missing the helper falls back to a timestamp suffix. That keeps an
install usable but produces long numbers, so treat the fallback appearing as a
signal that the migration has not run.

## Monitoring and alerting

Three layers, all optional: without `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`
every call is a quiet no-op, and a failed alert never breaks the request.

| Layer | Covers | Where |
| --- | --- | --- |
| API route failures | Handlers wrapped by `guardRoute`, plus the crons and the WhatsApp test route, which call `reportFailure` themselves | `lib/monitor.mjs` |
| Render errors | The per-route error boundary and the root `global-error` boundary, both posting to `/api/monitor/client-error` | `app/error.js`, `app/global-error.js` |
| Background failures | Unhandled promise rejections, failed dispatches, quota exhaustion, missed crons, database unreachable on `/api/ping` | `instrumentation.js`, `lib/alerts.mjs`, `lib/cronHeartbeat.mjs` |

Alerts with the same title and first line are folded for one minute, so a retry
loop cannot flood the chat.

The existing GitHub health workflow checks the deployment every six hours using an Authorization bearer header. A simultaneous deployment and Actions outage remains a blind spot. Never put credentials in a monitoring URL.

## Checks

```
npm test          # node --test, unit tests for the shared modules
npm run lint      # next lint; existing img and exhaustive-deps warnings are known
npm run build     # must exit 0
```

The build prints `Dynamic server usage` lines from `guardRoute` for every
authenticated API route. That is expected: those routes are dynamic, and the log
line is the guard reporting the static render attempt.

## Queue and portal rollout

See [release checklist](RELEASE_CHECKLIST.md) for the migration sequence, dispatch pause, lease recovery, browser fixtures and production gates.
