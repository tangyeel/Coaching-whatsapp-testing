# Maintenance notes

Short runbook for the things that are easy to get wrong. Anything a route or a
screen relies on is listed under "Where the logic lives" so a fix happens in one
place instead of five.

## Applying migrations

Nothing in `supabase/migrations/` has been applied to a live database yet. Run
them in filename order, once, against the project database:

```
2026_11_28_phase_a_alerts.sql
20261129_strict_quota_rpc.sql
20261129_gupshup_ops_suite.sql
20261129_manual_trial_message.sql
20261129_onboarding_rollover.sql
20261129_ops_round2.sql
20261129_superadmin_billing_contacts.sql
20261130_cron_heartbeat.sql
20261201_fee_packages_gst_multi_batch.sql
20261202_document_numbers.sql
```

Every file is written to be re-runnable (`CREATE ... IF NOT EXISTS`,
`DROP POLICY IF EXISTS`, and a `DROP TRIGGER IF EXISTS` before each trigger), so a
failed run can be repeated instead of hand-repaired.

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

**When the deployment itself is down, nothing inside it can report.** Point a
free external monitor (UptimeRobot, BetterStack, any provider) at
`https://<your-domain>/api/ping?key=<CRON_SECRET>` on a one minute interval and
give that monitor its own Telegram or email alert. That is the only check that
survives a dead host, a bad deploy or an expired domain.

## Checks

```
npm test          # node --test, unit tests for the shared modules
npm run lint      # next lint; existing img and exhaustive-deps warnings are known
npm run build     # must exit 0
```

The build prints `Dynamic server usage` lines from `guardRoute` for every
authenticated API route. That is expected: those routes are dynamic, and the log
line is the guard reporting the static render attempt.
