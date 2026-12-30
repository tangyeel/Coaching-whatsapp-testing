# Local implementation and release evidence

Read this before [the detailed roadmap](PRODUCT_ROADMAP.md). This is a working tree checkpoint. No hosted database changes, paid services, external messages or deployment were required.

## What works locally and where to continue

| Phase | Implemented paths and behavior | Still open |
| --- | --- | --- |
| 0 · Baseline | Local fixture tests, isolated PostgreSQL and capacity measurements. See tests/load/capacity.test.mjs and scripts/capacity-report.mjs. | Hosted usage, restore rehearsal, latency and operational budget. |
| 1 · Staff | app/api/staff, lib/accessPolicy.mjs, components/dashboard/StaffDirectory.js and StaffWorkspace.js. A director can work alone, add equal admins or invite optional employees. Manual invite link after password recheck. Acceptance requires setup and a pending invitation. Removal protects the last active admin. Receptionists handle admissions. Accountants collect and export payments. | Exercise live Supabase Auth on an isolated tenant. Test expiry, failed setup and mail settings. Reissue, role changes and recovery of an Auth identity created before a failed database write need work. Restrict reversals and schedule edits to directors for now. |
| 2 · Automation | lib/cronJobs.mjs invokes bounded billing and monthly publication with persistent progress. PostgreSQL skips busy rows. Provider sends default off. | Verify deployed daily trigger, failure notifications and backlog after a missed run. Add operator recovery and storage limits for retained delivery identifiers. |
| 3 · Billing | components/fees/ScheduleEditor.js, lib/billingSchedule.mjs and app/api/fees/schedules. Director previews one learner's dated instalments, regular cycles or one charge, with concessions and tax snapshots. Activation checks the preview. The daily job issues due invoices. Pausing holds issuance and resuming catches up. | Batch assignment, revisions, proration, advance credits, refunds, late charges and school-specific rules. Confirm dates with a sample before enabling real schedules. |
| 4 · Admissions | components/dashboard/AdmissionsTab.js and app/api/admissions track source, stage, demo, contact and loss reasons. Conversion uses the existing transactional enrolment path. | Follow-up queue, counsellor assignment, funnel analysis and daily action centre. |
| 5 · Analytics | lib/marksStats.mjs and components/charts/AttendanceAnalyticsView.js show batch and subject results with learner history, weighted scores and distribution alongside attendance. | Intervention tracking, full learner timeline and cohort comparisons. |
| 6 · Reports | app/api/reports/periods, app/api/student/profile and publish_monthly_reports. Director opts in. Closed periods use recorded non-holiday attendance and assessments. A linked guardian can read the latest 12 summaries for the selected child. Missing evidence stays distinct from zero. | Completeness review, corrections, revised editions, bulk PDF generation and delivery. Incomplete registers can currently produce partial summaries. |
| 7 · WhatsApp | lib/features.mjs, lib/parentMenu.mjs and app/api/whatsapp/webhook. English and Hindi menu directs parents to authenticated views. Consent events deduplicate STOP and START. No private records are sent based on a phone match alone. | Provider review, approved templates, live sender, cost verification, richer delivery controls and monitored pilot. Keep WHATSAPP_DELIVERY_ENABLED unset or false. DISPATCH_PAUSED=true is an additional stop. |
| 8 · Platform ledger | app/api/admin/expenses and components/admin/PlatformFinance.js separate subscription receipts and operating costs from student collections. lib/platformFinance.mjs spreads prepaid revenue by covered days, with an exclusive end date. | Profit is an estimate. Historical receipts may fall back to creation dates. Expenses count when paid. Tax adjustments, reversals and reconciliation remain open. |
| 9 · Class operations | Existing attendance and assessment workflows remain available. | Timetable and conflict checks, homework, meetings, leave, trusted-device drafts, PWA and QR pilot remain planned. |
| 10 · Branches | app/api/organizations and components/admin/BranchGroups.js. Platform admin manually verifies ownership, selects active independent institutes and grants one active director read-only totals. See the director Attendance tab. Combined attendance uses total recorded sessions. Enrolments count each branch separately. Removing a group preserves local records. | No shared roster, switching, transfers, multi-owner grants, admissions or performance rollups yet. Verification of ownership is a human responsibility. The database audits changes, not the preview. |
| 11 · Capacity | See evidence below. | Full peak concurrency, month-close recovery, retention, provider checks and staged launch gates in the roadmap. |

## Capacity evidence

The owner confirmed ten institutes with approximately 100 active students each. On isolated PostgreSQL, 12 synthetic months at that size used **99.45 MB**, including **49.40 MB of indexes**. The final month contained cumulative totals of 264,000 attendance rows, 48,000 marks, 12,000 invoices, 12,000 payments and 12,000 monthly reports. Each learner had 22 recorded sessions and four tests per month. The test directly inserts synthetic payments. It does not simulate all audit or receipt side effects.

Earlier core-only runs without payments and published reports measured approximately 84 MB, 271 MB and 751 MB for ten institutes at 100, 350 and 1,000 learners each. The current script includes payments and reports only for the 100 case. Data distribution and index layout affect measured size.

This is a storage measurement. It excludes production Auth, dispatch history, files, backups, actual audit growth, network transfer and hosted request limits. Check current organization usage and growth against [Supabase allowances](https://supabase.com/pricing) before a pilot. Never delete financial or academic history automatically to fit a limit.

## Local verification

- npm test and npm run lint cover unit checks and lint. Known image warnings remain.
- npm run db:check validates the SQL inventory. npm run test:db exercises fresh installation and populated upgrade.
- npm run test:concurrent uses independent temporary PostgreSQL connections for 11 scenarios, including conflicting branch links, owner isolation, staff removal, payments, billing, report publication and dispatch.
- npm run test:capacity runs all sizes. Set CAPACITY_TARGET_ONLY=true for the 100 case. These PostgreSQL tests require local server tools.
- npm run test:e2e runs 20 Chrome journeys at desktop and mobile widths using fixture responses. Stop the dev server before npm run build. Run npm run test:api against that build. Browser and API fixtures do not prove hosted authentication or provider behavior.

## Release controls

1. Follow [the release checklist](RELEASE_CHECKLIST.md). On a populated project apply only missing migrations in inventory order. After 20261231 the sequence is 20270101_staff_access.sql, 20270102_fee_schedules.sql, 20270103_portal_operations.sql and 20270104_organizations.sql. Reserve supabase/setup_all.sql for fresh installs.
2. Confirm an isolated restore, trusted HTTPS origin, access boundaries, billing previews, opt-in reports and daily job health before live use. To stop automatic billing pause schedules. Review past due periods before resuming. Revoke branch summaries by unlinking. Preserve ledgers when rolling back application changes.
3. Only Vercel Hobby and Supabase Free are available. [Vercel Hobby terms](https://vercel.com/legal/terms) block a commercial launch on this setup. Branding, a domain and Meta approval do not resolve commercial hosting rights. Continue development locally while the zero-cost constraint stands.
4. Before a real pilot obtain anonymised fee and grading examples and agree on retention and publication. After review confirm the Meta outcome, product name, domain, approved templates and explicit delivery budget. Keep live delivery off if there is any unapproved cost. Never share passwords or API keys in chat.
