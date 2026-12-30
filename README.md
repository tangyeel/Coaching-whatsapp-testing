# CoachingPulse — School and Coaching Portal

A multi-tenant web portal for coaching institutes and schools: attendance, marks, report cards, fees, and WhatsApp messages to parents.

**Deployment:** Netlify setup in progress.

## The problem

Small coaching institutes often run attendance, fee records and parent updates on paper or spreadsheets. Parents then call the office for simple updates such as "was my child in class today?" or "how much fee is due?". CoachingPulse puts these records in one place and sends the routine updates to parents on WhatsApp.

## Demo

- Production address will be published after Netlify verification.
- Pages: marketing site (`/`), pricing (`/pricing`), onboarding request (`/signup`), login (`/login`), role portals (`/dashboard`, `/teacher`, `/student`, `/admin`)

## Tech Stack

- **Framework:** Next.js 14.2 (App Router), React 18
- **Styling:** Tailwind CSS 3.4, lucide-react icons
- **Database and auth:** Supabase (PostgreSQL, Auth, Row Level Security)
- **Messaging:** Meta WhatsApp Cloud API (shared sender) and Gupshup (custom sender per institute)
- **Excel:** SheetJS (`xlsx`) for roster and marks import
- **Jobs:** Vercel Cron (`vercel.json`)
- **Email and alerts:** Resend for transactional email, Telegram Bot API for operator alerts
- **Tests:** Node's built-in test runner (`node --test`)

## Features

- **Multiple institutes in one app.** Every row is scoped by `institute_id`, and Row Level Security policies enforce the boundary in PostgreSQL.
- **Roles:** platform admin, institute admin, teacher, and student/parent.
- **Attendance:** one-click present/absent marking, "mark all present", holiday sessions that are left out of the attendance percentage, and absent alerts to parents.
- **Marks and report cards:** bulk marks entry with grade calculation, Excel score-sheet import, WhatsApp marks updates, and printable report cards. Report card links are signed and valid for 7 days.
- **Student roster:** Excel import, multi-batch membership, and batch transfers with a confirmation step and an audit record.
- **Fees:** fee packages, GST invoices when a GSTIN is set, payment recording (cash, UPI, bank transfer, cheque), branded receipts, and a daily fee-reminder job.
- **WhatsApp sending:** a shared platform number by default, or an institute's own Meta/Gupshup credentials in custom mode. Outbound messages go through a queue with idempotency keys so a retry does not send the same message twice. Webhook signatures are verified.
- **Platform admin:** institute onboarding, plans and quotas, opt-outs, audit log, messaging metrics, and demo requests.
- **Tests:** 20 test files cover calculations, webhook signatures, rate limits, quotas, fee receipts, report cards, cron, and onboarding.

## How It Works

- Next.js App Router pages call API route handlers under `app/api/`.
- Supabase Auth handles sign-in. `middleware.js` keeps the session cookie fresh and guards role routes.
- PostgreSQL tables hold tenants, batches, students, attendance, assessments, invoices and payments. RLS policies limit each query to the signed-in user's institute and role.
- WhatsApp sends are written to `message_jobs` and `message_recipients` first. Server-side helpers (`lib/whatsappSend.js`, `lib/whatsappDispatch.js`) send them through Meta or Gupshup and record delivery status.
- Two cron routes run on Vercel: `/api/cron/fee-reminders` (06:30 UTC) and `/api/cron/daily` (07:00 UTC) for quota rollover, pruning and heartbeat checks. Both require `CRON_SECRET`.
- Database schema and migrations are plain SQL in `supabase/`. `supabase/setup_all.sql` is the bundled setup file.

## Getting Started

### 1. Database

1. Create a Supabase project.
2. Open **SQL Editor** and run `supabase/setup_all.sql`.
3. Create your user in Supabase Auth, then promote it in SQL:

```sql
UPDATE public.profiles
SET role = 'global_admin', institute_id = NULL
WHERE email = 'you@example.com';
```

### 2. Environment

Copy `.env.example` to `.env.local` and fill the values you need. The core ones are the Supabase URL, anon key and service role key, plus `CRON_SECRET`. See the comments in `.env.example` for each variable.

### 3. Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000.

### 4. Tests and production build

```bash
npm test
npm run build
npm start
```

## Project Structure

```text
app/                 Next.js pages and API routes (admin, dashboard, teacher, student, cron)
components/          UI components
lib/                 Attendance, fees, WhatsApp send/reply, plans, report cards, cron helpers
supabase/            Schema, migrations, seed and bundled setup SQL
tests/               Node test files
scripts/             SQL bundling and backup scripts
middleware.js        Session refresh and route guards
vercel.json          Cron schedules
```

## Environment Variables

Names only. See `.env.example` for descriptions.

`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_URL`, `CRON_SECRET`, `GLOBAL_ADMIN_EMAIL`, `REPORT_CARD_SECRET`, `NEXT_PUBLIC_LEGAL_ENTITY`, `NEXT_PUBLIC_PRODUCT_NAME`, `NEXT_PUBLIC_DOMAIN`, `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_SUPPORT_PHONE`, `NEXT_PUBLIC_BUSINESS_ADDRESS`, `NEXT_PUBLIC_UDYAM_NO`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SITE_URL`, `SUPPORT_EMAIL`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `OPERATOR_WHATSAPP_PHONE`, `META_WHATSAPP_TOKEN`, `META_PHONE_NUMBER_ID`, `WHATSAPP_SHARED_SENDER_NAME`, `META_TEMPLATE_LANGUAGE`, `SHARED_DAILY_INSTITUTE_CAP`, `WHATSAPP_VERIFY_TOKEN`, `META_APP_SECRET`, `GUPSHUP_WEBHOOK_SECRET`, `NEXT_PUBLIC_PLAUSIBLE_DOMAIN`, `NEXT_PUBLIC_GA_MEASUREMENT_ID`

## Highlights

- Designed the database with RLS so multiple institutes can share one Supabase project without seeing each other's data.
- Built the WhatsApp send path as a queue with idempotency keys and signed webhook checks.
- Wrote unit tests for the money, attendance and quota rules, including webhook signature checks and rate limits.

## Status

Active. Deployed on Vercel and under ongoing development.

## Current implementation

See the [project map](PROJECT_MAP.md), [local validation](docs/LOCAL_PROGRESS.md), and [release checklist](docs/RELEASE_CHECKLIST.md). Follow the migration steps before enabling the production app.
