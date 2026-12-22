# WhatsApp setup: Gupshup or Meta, one number or many

The portal sends every message through one of two providers, chosen per
institute by the `whatsapp_provider` column:

| Provider | What it needs | Where it bills |
| --- | --- | --- |
| `gupshup` | API key, app name, source number | Gupshup wallet, prepaid in USD at $0.001 per message plus Meta's fee |
| `meta` | access token, phone number ID | Meta directly, per delivered message |

Both paths live in `lib/whatsapp.js`. Switching an institute from one to the
other is a settings change, not a deploy.

## The accounts, in plain terms

People use four words for what is really three layers:

- **Meta app.** One app you create at developers.facebook.com. It holds the
  integration, not any number. **You need exactly one, forever.**
- **WhatsApp account (WAAC, formerly WABA).** Holds one business phone number
  and the display name parents see. Accounts are grouped into a hierarchy, and a
  business portfolio holds several of them. A school that wants its own name on
  the message needs its own number, not its own app.
- **Messaging account (PMA).** Holds templates and billing for one integration.
  Since the September 2026 change, a number can be shared across integrations,
  and each integration keeps its own templates and billing.
- **Gupshup app.** Gupshup's wrapper around one WABA. The portal sends
  `src.name = <Gupshup app name>`, so **one Gupshup app per number**.

So: never one Meta app per institute. Separate Gupshup apps only when a school
gets its own number.

## One app, many numbers: the real limits

Yes, one Meta app can serve many numbers. What you cannot do is treat those
numbers as independent, because these behave differently:

| Thing | Scope |
| --- | --- |
| Display name | Per number, approved by Meta |
| Quality rating | Per number |
| Throughput | Per number, 80 messages per second by default |
| Free service replies | Per number, 1,000 a month |
| Message templates | Per messaging account, shared by the numbers on it |
| Payment method | Per messaging account, or per business portfolio |
| Messaging limit, unique parents per 24 hours | **Portfolio wide, shared by every number in it** |
| Registered numbers | 2 per portfolio at signup, up to 20 after business verification |

Two structures, and the choice is mostly about billing and blast radius.

**One portfolio, many numbers.** Each number keeps its own display name, so
parents see the school's name. One card pays for everything, the five templates
are created once, and every number shares the portfolio messaging limit, which
starts at 250 unique parents per day, rises to 2,000 by completing a scaling
path, then scales automatically. One institute that blasts announcements can
consume the whole day's limit for every school. If the portfolio is restricted,
every school stops sending at once.

**One portfolio per institute** (the Tech Provider model). Each school owns its
account, its templates, its payment method and its own limit. Meta bills the
school directly, and a Tech Provider cannot move that onto its own card; only a
Solution Partner can extend a credit line and invoice clients. This is the model
that scales past 20 numbers.

What registration actually unlocks:

- Business verification of the legal entity (HelionLabs) raises the portfolio
  from 2 to 20 numbers and unlocks the 2,000 messaging tier.
- App Review with Advanced access to `whatsapp_business_messaging` and
  `whatsapp_business_management` lets your app act on accounts you do not own,
  which Embedded Signup requires.
- Tech Provider status raises onboarding from 10 to 200 new customers in a
  rolling 7 days.
- Nothing raises messaging limits because a product has a name. They rise with
  volume and quality, per portfolio, on Meta's schedule.
- CoachingPulse is the app name shown during sign-in and onboarding. HelionLabs is
  the entity that gets verified. They do not need to match.

For the portal this changes nothing in code: `phone_number_id` per institute
already handles many numbers, and one system user token works for every number
in your own portfolio, so the same token is pasted for each institute with a
different phone number ID.

## Recommended shape

**Start with one number, one Gupshup app, every institute pointing at it. Add
per-institute numbers when a school pays for its own identity.**

| Stage | Numbers | What changes |
| --- | --- | --- |
| Pilot, up to about 10 institutes | One CoachingPulse number | Same three Gupshup fields on every institute row |
| Growth | One number per paying school | New Gupshup app per number, paste three fields into that institute |
| Scale | Institutes self-onboard | Gupshup partner account with embedded signup |

Why not one number for everyone, permanently:

- Parents see **CoachingPulse**, not their school. The message body names the
  school, but the chat header does not, and parents report or block unknown
  senders.
- Quality rating is per number. One school blasting announcements drags the
  rating down and throttles every other school on that number.
- Inbound replies land with you, not the school.

Why the staged approach is safe: the quota that actually limits a school is in
**your database**, per institute, not in the provider. One number cannot let one
school overspend, because `reserveMessageQuota` rejects the send first.

## What it costs (India, checked November 2026)

Meta's INR rate card, effective 1 October 2026, per delivered message:

| Category | Meta | With 18% GST | Used by |
| --- | --- | --- | --- |
| Utility | ₹0.115 | ₹0.1357 | Attendance, marks, fee reminders |
| Marketing | ₹0.8631 | ₹1.0185 | Announcements |
| Service, after 1,000 free per number per month | ₹0.115 | ₹0.1357 | Replies |

Announcements cost **7.5x** a utility message. That is the number to watch.

Gupshup self-serve adds **$0.001 (about ₹0.088) on every message in both
directions**, plus 6% on marketing sent outside MM Lite:

| Path | Utility all-in | Marketing all-in |
| --- | --- | --- |
| Gupshup | about ₹0.203 | about ₹1.00 |
| Meta direct | ₹0.115 | ₹0.8631 |

At 4,000 utility messages a month the Gupshup fee is about ₹350. That is fine
while proving the product. Past roughly 20 active institutes it is worth moving
to Meta direct, which the portal already supports.

### About the USD wallet

The $10 minimum is **funding, not pricing**. One credit is one dollar, the
minimum recharge is $10, the maximum is $10,000, and credits are
non-refundable. At about ₹88 a dollar, $10 is roughly ₹880, or about 4,300
utility messages all-in. Charges are still deducted per message at India rates.

Two things worth knowing:

- Gupshup's own India rate card lists ₹1.15 marketing and ₹0.145 utility
  all-in, so the wallet converts for you. You are not paying US prices.
- India has a billing deadline: Indian businesses and providers must move their
  WhatsApp accounts to **INR billing by 31 December 2026**. Meta stops
  delivering for accounts still billed in another currency from 1 January 2027.
  Ask Gupshup to move the wallet to INR under your GSTIN or PAN before then.

## If you do not want Gupshup

The portal ships two provider adapters: `gupshup` and `meta`. Anything else is a
new adapter, not a setting. Prices below are list prices seen in November 2026,
excluding 18% GST; verify before paying.

| Provider | Platform fee | Marketing | Utility | API |
| --- | --- | --- | --- | --- |
| Meta direct | none | ₹0.8631 | ₹0.115 | Cloud API |
| MSG91 | ₹500 per number per month | Meta rate, 0% markup | Meta rate | yes |
| AiSensy | ₹1,500/mo (free tier cannot broadcast) | ₹1.09 | ₹0.145 | Template Message API |
| Interakt | ₹2,799/mo | ₹0.949 to ₹0.970 | about ₹0.14 to 0.16 | yes |
| Wati | ₹2,999/mo | about ₹0.99 to 1.04 | about ₹0.15 | yes |
| Fast2SMS | none | ₹0.95 | ₹0.25 | yes |

The pilot sends mostly utility messages, so compare at ₹0.203 all-in on Gupshup
(₹0.115 Meta plus ₹0.088 fee). A fixed monthly fee only wins past these volumes:

| Provider | Monthly volume where it beats Gupshup |
| --- | --- |
| MSG91, one number | about 5,700 utility messages |
| AiSensy Basic | about 25,900 |
| Interakt Growth | about 48,000 |
| Wati Growth | about 56,000 |

A pilot institute sends 300 to 800 messages a month, so every fixed-fee plan is
more expensive than Gupshup until you have dozens of active institutes. Meta
direct has no fee at any volume; its cost is setup effort and running templates
yourself.

To add any provider other than these two:

1. Add a branch in `resolveProviderConfig` and `dispatchWhatsAppMessage` in
   `lib/whatsapp.js`. Each vendor differs in endpoint, auth header, payload and
   error codes; the Gupshup branch is the model to copy.
2. Accept the new value in `app/api/admin/institutes/route.js`; today it coerces
   anything that is not `meta` to `gupshup`.
3. Add the option and its credential fields to the provider dropdown in
   `app/admin/page.js`, around the existing `whatsapp_provider` select.
4. Add a unit test for the payload shape, next to the existing dispatch tests.

Budget a couple of hours per provider, most of it reading their error codes.

## Option A: Gupshup, step by step

1. Create the account at gupshup.io with your business email. Verify email and
   phone.
2. Recharge the wallet. $10 is enough for a pilot. Ask support to switch the
   wallet to INR with your GSTIN or PAN so invoices carry GST credit.
3. WhatsApp, then **Create app**. Name it `coachingpulse`. This name becomes
   `src.name` in every API call.
4. On the app, click **Go Live** and finish the embedded signup: log in with the
   Facebook account that owns your Business Manager, confirm business details,
   create or pick the WABA, then verify the phone number by SMS or call. The
   number cannot be on WhatsApp or WhatsApp Business already, or it must be
   migrated and 2FA disabled at the old provider.
5. Set the display name to `CoachingPulse`. Meta reviews it; it must read like a
   business, not a generic word.
6. Complete **Meta Business Verification** in Business Manager. Without it the
   number stays on the low messaging tier.
7. Copy three values from the app: **API key**, **App name**, and the **source
   number** in `91XXXXXXXXXX` form.
8. Create the templates in the next section, all five, and wait for approval.
   Utility templates usually clear in minutes; marketing can take longer.
9. Optional, for delivery receipts and replies only: set the callback URL
   `https://your-domain.com/api/whatsapp/webhook?token=<GUPSHUP_WEBHOOK_SECRET>`
   with a verify token equal to `WHATSAPP_VERIFY_TOKEN`. Gupshup does not sign
   webhooks, so the route rejects calls that lack the matching token, and it
   rejects every call while `GUPSHUP_WEBHOOK_SECRET` is unset.

## Option B: Meta direct, step by step

Use this when the Gupshup fee starts to matter, or when you want no middleman.

1. developers.facebook.com, **Create app**, type Business.
2. Add the **WhatsApp** product. A test number appears immediately.
3. Business Settings, **Payment method**: add a card. Indian accounts are billed
   in INR.
4. Register your real number (WhatsApp Manager, Phone numbers, Add). Verify by
   SMS or call.
5. Get a **permanent** token: Business Settings, Users, System users, create one,
   assign the app, generate a token with `whatsapp_business_messaging`. The
   temporary token in the dashboard expires in 24 hours and will silently kill
   sending.
6. Copy the **phone number ID** from the WhatsApp, API setup page. This is not
   the phone number itself.
7. Create the same five templates in WhatsApp Manager.
8. In the portal set the institute to `meta`, then paste the token and phone
   number ID.

Templates approved for Gupshup do not carry over to Meta direct, or the other
way. Same names, same parameters, approved again.

## Templates to create

Names must match exactly. Parameter order matters; the count must match or the
provider rejects the send.

| Name in provider | Category | Parameters, in order |
| --- | --- | --- |
| `attendance_absent` | Utility | 1 student name, 2 batch name, 3 date, 4 institute name |
| `attendance_summary` | Utility | 1 student, 2 period, 3 present count, 4 absent count, 5 percentage, 6 institute |
| `marks_update` | Utility | 1 student, 2 test name, 3 max marks, 4 marks obtained, 5 test date, 6 institute |
| `fee_reminder` | Utility | 1 guardian, 2 student, 3 invoice number, 4 amount due, 5 due date, 6 institute |
| `test_message` | Marketing | 1 message body, 2 institute name |

`test_message` is used both for the connectivity test and for announcements.
Keep it in Marketing, because announcements are promotional to Meta's classifier
and mis-declaring them is how numbers get restricted.

Suggested body for `test_message`:

```
{{1}}

- {{2}}
```

Suggested body for `attendance_absent`:

```
Dear parent, {{1}} was marked absent on {{3}} for {{2}} at {{4}}.
```

## Wiring an institute

As the global admin, open the institute in `/admin` and fill the WhatsApp
section:

| Field | Gupshup | Meta direct |
| --- | --- | --- |
| Provider | `gupshup` | `meta` |
| API key | Gupshup API key | leave blank |
| App name | `coachingpulse` | leave blank |
| Source number | `91XXXXXXXXXX` | leave blank |
| Phone number ID | leave blank | from Meta, API setup |
| Access token | leave blank | the permanent token |

Then use **Send test message** in the institute settings. A success stamps
`whatsapp_verified_at`, which the onboarding checklist reads, and it consumes
one message of that institute's quota.

For the pilot, put the same API key, app name and source number on every
institute. Quota, templates and logs stay separate per institute because they
are separate rows, not separate accounts.

## How the limits actually work

- Each institute has a monthly message allowance from its plan.
- Every send reserves quota before dispatch and releases it if the provider
  rejects the message, so a failed send never eats an allowance.
- A send over the allowance returns 403 with a code the UI turns into an upgrade
  prompt.
- Cron jobs and broadcasts go through the same reservation.

Two consequences:

- Sharing one number does not let one institute spend another's quota.
- Your plan tiers should charge announcements more than attendance alerts,
  because one marketing message costs 7.5 utility messages. The current quota is
  a single pool, so a school can spend its whole month on announcements at 7.5x
  the cost. Worth splitting into two counters before you sell annual plans.

## Troubleshooting

| Symptom | Cause |
| --- | --- |
| `Gupshup API Error (401)` | Wrong API key, or the key belongs to a different Gupshup account |
| `Invalid src name` | App name does not match the Gupshup app exactly, including case |
| `Template not found` | Template name differs, or it is still in review, or it is approved on another app |
| `132000` from Meta | Parameter count does not match the approved template |
| `131047` from Meta | Outside the 24 hour window with a non-template message; the portal always sends templates, so check the template key |
| Message accepted but never delivered | Number not registered for Cloud API, or billing not set up on that WABA |
| Test passes, bulk fails | Quota exhausted mid-run, or the template is paused for quality |
| Links in emails point at localhost | `NEXT_PUBLIC_APP_URL` not set on the host |

## Moving an institute to its own number later

1. Create a second Gupshup app, or a second WABA, on the school's number.
2. Create the five templates on it. This is the slow part; each number needs its
   own approvals.
3. In `/admin`, change that institute's app name and source number. Nothing else
   changes.
4. Send a test message, then verify one real attendance alert.

The global admin page already takes these fields per institute, so no code
change is needed for stage two.

## Two sender modes, one per institute

`institutes.whatsapp_sender_mode` decides which name a parent sees. It is set
when the institute is onboarded and can be changed later in
Admin, Tenants, WhatsApp gateway.

| Mode | What sends | Credentials | Parent sees |
| --- | --- | --- | --- |
| `shared` (default) | One CoachingPulse number and Meta app for everybody | Server env: `META_WHATSAPP_TOKEN`, `META_PHONE_NUMBER_ID` | CoachingPulse |
| `custom` | The institute's own number | Its own Gupshup fields on the institute row, or its own Meta token | The institute's display name |

Rules the code enforces:

- A `shared` institute never borrows a per-institute credential, and a `custom`
  institute never silently falls back to the shared number. If the mode's
  credentials are missing the send fails with `NO_CREDENTIALS` instead of
  arriving from the wrong name.
- Rows created before the column existed are inferred: a dedicated Gupshup app
  or its own token means `custom`, everything else `shared`.
- Inbound on the shared number cannot use `phone_number_id` to pick a tenant,
  because every row shares it. `lib/inboundRouting.mjs` resolves the institute
  from the parent's phone instead, and answers nothing when the number matches
  zero or several institutes rather than guessing.
- The same split applies to the reply bot: a shared institute replies from
  CoachingPulse, a custom institute replies from its own number.

To switch an institute later, change only the mode. Existing credentials stay on
the row, so switching back costs nothing and needs no re-entry.
