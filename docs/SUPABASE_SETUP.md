# Supabase setup, first time

One project holds every institute. The app talks to it with the public anon key
and, on the server only, the service role key.

There is no migration runner in this repo. The database is created by one
generated file, `supabase/setup_all.sql`, which is the base schema plus every
migration in date order plus the seed. It is safe to run more than once.

## 1. Create the project

1. supabase.com, New project.
2. Region: Mumbai (`ap-south-1`) if your institutes are in India. It cannot be
   changed later without moving the project.
3. Save the database password somewhere real. It is only used for `pg_dump`
   backups through `SUPABASE_DB_URL`.

## 2. Create the tables

1. Regenerate the bundle so it matches the code: `npm run db:bundle`.
2. Open SQL Editor, New query, paste all of `supabase/setup_all.sql`, Run.
3. Expect success in one pass. Then check:

```sql
select count(*) from information_schema.tables
where table_schema = 'public' and table_type = 'BASE TABLE';
-- 26
```

If a statement fails, stop and read the first error. The common ones are listed
under Troubleshooting; nothing after a failure should be trusted.

## 3. Environment

Project Settings, API. Copy into `.env.local` (never commit it):

```
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
```

`.env.example` lists every other variable and what it does. The service role key
bypasses row level security, so it must never reach the browser or a
`NEXT_PUBLIC_` name.

For backups, Settings, Database, Connection string, Transaction pooler (port
6543), and put it in `SUPABASE_DB_URL` with the password filled in.

## 4. Auth URLs

Authentication, URL Configuration:

- Site URL: `http://localhost:3000` while developing.
- Redirect URLs: add `http://localhost:3000/**` and the Vercel preview wildcard
  (`https://*-your-team.vercel.app/**`). Add the custom domain here when you buy
  it, otherwise invite and password links bounce to localhost.

Self-serve signup is closed (`/api/auth/signup` returns 410). The `/signup` page
is an onboarding enquiry form. The operator creates accounts from Supabase Auth
or from `/admin` and sends an activation link.

## 5. First admin and first institute

1. In Supabase Auth, create the account you want to own the portal.
2. Promote it in the SQL Editor (the old `make_global_admin` function is removed):

```sql
UPDATE public.profiles SET role = 'global_admin', institute_id = NULL WHERE email = 'you@example.com';
```

3. Sign in at `/login`. You land on `/admin`.
4. Create the first institute there. Everything else, batches, students, fees,
   teachers, happens inside `/dashboard` for that institute.

Migration order for an existing project is the file list in `supabase/migrations/`
sorted by name (newest files include yearly credit plans and production hardening).
Regenerate `supabase/setup_all.sql` with `npm run db:bundle` after any migration change.

## 6. Prove it works

In this order, because each step depends on the one before:

1. Sign in as the institute admin. The dashboard must load with no red toast.
2. Create a batch.
3. Enroll a student with a real guardian phone, then open the student row and
   assign a second batch. Both batches should show the student.
4. Mark attendance and save.
5. Create a fee invoice for one student, then record a payment. The receipt
   number should be `RCPT-...00001` style and the balance should drop.
6. Open the GST summary from the fees tab. It reads from the invoices you just
   made, so an empty file there means the query, not the export.
7. Send a WhatsApp test message from settings. This needs the provider fields
   filled on the institute, otherwise it answers "gateway is not configured".

If step 5 fails on a unique index, you are on an old project that already has
duplicate invoice numbers. Renumber the duplicates first, then rerun the file.

## 7. WhatsApp provider

By default an institute sends from the shared CoachingPulse number, using
`META_WHATSAPP_TOKEN` and `META_PHONE_NUMBER_ID` in the server environment. An
institute switched to custom mode uses its own Gupshup app or its own Meta token
from the institute record. Use the test button after saving.

The webhook route is only needed for delivery receipts and inbound replies. Set
`WHATSAPP_VERIFY_TOKEN` to any random string and paste the same string into the
Meta webhook form. Set `META_APP_SECRET` so unsigned Meta calls are rejected.
For Gupshup, set `GUPSHUP_WEBHOOK_SECRET` and use the callback URL
`https://your-domain.com/api/whatsapp/webhook?token=<secret>`. Both checks fail
closed while their secret is unset.

## 8. Cron

`vercel.json` schedules two jobs: fee reminders at 06:30 and daily maintenance at
07:00. Both require `CRON_SECRET` in Vercel, and both reject calls without it.
On any other host, call them yourself with
`Authorization: Bearer $CRON_SECRET`.

## 9. When the domain arrives

Four places, all of them easy to forget:

1. Vercel, add the domain.
2. Supabase Auth, Site URL and Redirect URLs.
3. `NEXT_PUBLIC_APP_URL` and `NEXT_PUBLIC_SITE_URL` in the host environment.
4. Meta webhook URL, if you use receipts.

Resend also needs the domain verified before `RESEND_FROM_EMAIL` can use it.

## Troubleshooting

| Error | Cause |
| --- | --- |
| `relation "public.students" does not exist` | Base schema skipped; run the whole bundle from the top |
| `function public.get_auth_role() does not exist` | `supabase/schema.sql` did not run, policies need it |
| duplicate key on `fee_invoices_institute_id_invoice_no_key` | Old data has repeated invoice numbers; renumber, rerun |
| `permission denied for table ...` as an admin | Signed in with the anon key but no profile row; check step 5 |
| Invite links point at localhost | `NEXT_PUBLIC_APP_URL` not set on the host |

## Free tier limits worth knowing

- A project **pauses after 7 days without activity**. A pre-launch project goes
  dark and every request fails until you resume it from the dashboard. Ping it
  weekly, or upgrade before you sell.
- 500 MB database, 1 GB storage, 5 GB egress a month. A few thousand students
  sit far below that; uploaded documents are the thing that grows.
- Two free projects per account.
- **No automated backups on the free tier.** Pro adds daily backups. Until then,
  `npm run backup` with `SUPABASE_DB_URL` is the only copy you have, and it needs
  `pg_dump` from the Postgres client tools installed on the machine that runs it.

## Keeping the bundle current

`supabase/setup_all.sql` is generated. After adding a migration:

1. Add its path to `ORDER` in `scripts/bundle-sql.mjs`.
2. Run `npm run db:bundle`.

The script refuses to finish if a statement touches a table created later, or if
the code selects a table or calls an RPC that the bundle never creates.
