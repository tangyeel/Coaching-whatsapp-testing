# WhatsApp Menu Status

Status: outbound messaging is shipped. The full bank-style parent menu is not built.
Old plan text is in git history. Cost figures in the old plan were estimates and must not be quoted.

## What is shipped

- **Utility templates only.** Allowed template keys: `attendance_absent`,
  `attendance_present`, `attendance_summary`, `marks_update`, `fee_reminder`, `fee_paid`.
  The guard lives in `lib/whatsappDispatch.js`.
- **Announcements are paused.** They stay off unless `ENABLE_ANNOUNCEMENTS=true`.
- **Credits.** 1 credit per utility message, 8 per announcement. Credit counts live in
  the legacy `messages_sent_this_month` column; plan quotas are yearly.
- **Opt-out.** `whatsapp_opt_outs` holds STOP numbers. Outbound sends skip them.
- **Shared daily cap.** `SHARED_DAILY_INSTITUTE_CAP` (default 500) per institute per day.
- **Inbound replies** in `app/api/whatsapp/webhook/route.js`:
  - text, button and interactive (button or list) taps are read;
  - intents: fees or balance, attendance, report, receipt, help, stop, start;
  - `REPORT` sends a signed 7-day PDF report card link (`/api/report-card/[token]`);
  - shared-number replies are matched to an institute with `lib/inboundRouting.mjs`.
- **Webhook security.** Meta signatures use `META_APP_SECRET`; Gupshup uses
  `GUPSHUP_WEBHOOK_SECRET`; both fail closed when unset.
- **Template names.** The `message_templates` table is empty, so sends fall back to the
  template key as the Meta template name. Wire param order is in `docs/WHATSAPP_TEMPLATES.md`.

## Not built

- No numbered parent menu, no child picker, no "talk to the office" queue.
- No per-institute prepaid wallet. Billing is a manual yearly invoice.
- No Meta-approved catalog of templates in the database.

## Open items

- Approve the templates in the Meta WABA before live sends. The WABA is restricted now.
- Store real Meta template names if they differ from the keys.
