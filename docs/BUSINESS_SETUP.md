# Helion Labs + CoachingPulse: name, domain, MSME and cost plan

Status: plan only. Nothing here is bought or registered yet. Prices checked 1 Dec 2026.

**Short answer:** yes, buy `helionlabs.in`. Not because a law requires it, but because Meta business verification asks for a **legal name + address + phone + website that match**, and then confirms you own that website. A domain matching the entity name, plus an email on that same domain, is the cheapest way to pass in one attempt. `helionlabs.com` is already taken (listed for sale by a domain reseller at a premium), so the `.in` is the practical choice.

Two names, two jobs:

| Name | Role | Where it appears |
| --- | --- | --- |
| **Helion Labs** | Legal/back-office company | Udyam, GST, bank, Meta portfolio, invoices, `helionlabs.in` |
| **CoachingPulse** | Product brand | App, marketing site, `coachingpulse.in`, support |

Institutes only ever see CoachingPulse. Meta, Razorpay and the tax department only ever see Helion Labs.

---

## 1. Availability, checked live (1 Dec 2026)

Queried the registries directly (RDAP), not a "search" box.

| Domain | Status | Verdict |
| --- | --- | --- |
| `helionlabs.in` | **Available** | **Buy** |
| `helionlabs.co.in` | **Available** | Buy (cheap defence) |
| `coachingpulse.in` | **Available** | **Buy** |
| `coachingpulse.app` | Available | Optional, see below |
| `helionlabs.net` | Available | Skip for now |
| `helionlabs.com` | **Taken**, parked on HugeDomains for resale | Do not pay the premium |
| `coachingpulse.com` | **Taken** (behind a Cloudflare challenge, not a coaching product) | Skip, or buy `getcoachingpulse.com` later |
| `helionlabs.dev` | Taken (an existing open-source project) | Skip |

Nothing about `.in` blocks Meta verification. Meta wants a working HTTPS site you control, not a specific TLD. An Indian business verifying with a `.in` is normal.

---

## 2. What to buy now (₹1,700 to ₹2,000 before GST)

| Domain | Purpose | Year 1 |
| --- | --- | --- |
| `helionlabs.in` | Company site + branded email + Meta domain verification | ₹575 to ₹899 |
| `helionlabs.co.in` | Stops someone squatting the name on your invoices | ₹475 to ₹799 |
| `coachingpulse.in` | Product site, app URL, support email | ₹575 to ₹899 |

Add 18% GST. **Total year 1: about ₹2,000 to ₹2,400 including GST.**

Skip on day one:

- `coachingpulse.app` at about ₹1,850 to ₹2,030 a year. The per-institute report links can just use `reports.coachingpulse.in` with a wildcard DNS record, which costs nothing extra.
- `helionlabs.net` (₹1,438) and any premium `.com`.

Registrar notes:

- Renewal price matters more than the ₹1 first-year teaser, and the ₹1 deals are locked to a 3-year term.
- Cheapest `*.in` renewals are around **Domain India (₹625)** and **OVHcloud (₹616)**; Hostinger renews at ₹899, GoDaddy at ₹999.
- `.in` WHOIS privacy is normally free; on `.com` it is often a ₹300/year add-on.
- One registrar for all three is fine. Put DNS on Cloudflare (free) so the Meta TXT record and the report subdomain are easy later.

---

## 3. The steps, in order

### Step 1. Free name checks (today, ₹0)

1. MCA free company-name check (mca.gov.in, "Check Company Name") for `HELION LABS PRIVATE LIMITED`. This tells you whether the name is free before you pay anyone. Note: a struck-off `HELION LABS PVT LTD` exists in the records, so a similar-name objection is possible.
2. Trademark search on the IP India public search for "Helion" and "CoachingPulse" in classes **9** (software), **41** (education/training) and **42** (SaaS).
3. Confirm no active Indian competitor is trading as CoachingPulse.

### Step 2. Buy the domains (today, ~₹2,200 with GST)

Do this before the entity paperwork. Cheap, reversible, and it stops someone else taking the name while MCA and GST take a week.

### Step 3. Register the entity (1 to 7 days)

See section 5 for the two routes. For a first paid B2B product, the fast route is **sole proprietorship + Udyam**, and the durable route is **Private Limited**.

### Step 4. Udyam / MSME registration (₹0, about 30 minutes)

`udyamregistration.gov.in`. Free, Aadhaar + PAN, certificate issued instantly as a PDF.

- Type of organisation: Proprietorship (or Company, if you incorporate first, in which case CIN/GSTIN is asked).
- Enterprise name: `Helion Labs`. Owner name: your legal name exactly as on PAN.
- NIC code: **62011** (writing/developing software) or **62099**.
- Activity: Service.
- Bank details can be added later, so you can register before the current account exists.

This certificate is the document you upload to Meta. Udyam is accepted for India as "business registration or licence".

### Step 5. GST registration (₹0, about 7 working days)

Not legally required under the ₹20 lakh services threshold, but worth doing: institutes want a GST invoice, Razorpay payouts and current-account onboarding are smoother, and the GST certificate is a second accepted document for Meta.

Needs: PAN, Aadhaar, photo, rent agreement or electricity bill for the address, and a bank statement or cancelled cheque. Free on the portal; a CA charges ₹1,000 to ₹2,500 to file it.

### Step 6. Branded email on `helionlabs.in` (₹0)

Zoho Mail's free plan covers one domain, five users, web and mobile only. Create `admin@`, `support@`, `billing@`.

For `support@coachingpulse.in`, do not pay for a second mailbox: set a free email forward at the registrar or Cloudflare to `support@helionlabs.in`. The app already defaults support addresses to `support@coachingpulse.in`, so that address must exist and must reach you.

If you want IMAP/SMTP in a desktop client, Zoho Mail Lite is ₹59 per user per month (5 GB), billed annually, plus GST.

### Step 7. Put a real page on `helionlabs.in` (₹0)

One page is enough for Meta, but it must contain:

- The exact legal name, registered address and phone number you will type into Meta.
- A working contact email on the same domain (`support@helionlabs.in`).
- What the company does, and a link to `coachingpulse.in`.
- Privacy policy and terms pages. Meta reviewers click these.
- HTTPS. Vercel or Cloudflare Pages, free, certificate included.

A site that is down, or a certificate warning, is a common verification stall.

### Step 8. Verify the domain in Meta (₹0, 10 minutes)

In Business Settings → Brand Safety → Domains, add `helionlabs.in` and pick **DNS TXT**. Adding the record at Cloudflare is faster and more reliable than a meta tag on a page that may change. Do this **before** business verification; it removes one reason for a rejection.

### Step 9. Business verification

Type the legal name, address, phone and website exactly as on the Udyam certificate. Upload the Udyam PDF. Confirm ownership by email or domain (already done in step 8).

### Step 10. Trademark filing (₹4,500 per class)

File once the entity is settled, in the name that will own the brand.

- Government fee: **₹4,500 per class** for individual / startup / small enterprise (with Udyam); ₹9,000 otherwise.
- Recommended classes: **9** (software), **42** (SaaS), **41** (education and training). Three classes is ₹13,500. Two classes is ₹9,000.
- A TM attorney adds ₹3,000 to ₹6,000 per filing. Self-filing on the IP India portal is allowed.
- `CoachingPulse` is semi-descriptive, so a wordmark may draw a descriptiveness objection. Filing the **logo/composite mark** is the lower-risk option; file the plain wordmark too if budget allows.
- `Helion` is crowded (Helion Ventures, Helion ERP), so expect scrutiny; keep the earlier MCA and TM searches as evidence.

### Step 11. Later: incorporate and assign

If you start as a proprietorship, convert to a Private Limited when revenue justifies it, then assign the trademark to the company and update the Meta business details. Budget for the assignment paperwork; doing it once is cheaper than doing it twice.

---

## 4. Cost sheet

### Fast route: proprietorship + Udyam

| Item | One-time | Recurring |
| --- | --- | --- |
| 3 domains (`.in`, `.co.in`, `.in`) | ₹2,000 to ₹2,400 | ₹1,650 to ₹2,500 |
| Zoho Mail free plan | ₹0 | ₹0 |
| Hosting (Vercel/Cloudflare), DB (Supabase) | ₹0 | ₹0 on free tiers |
| Udyam / MSME | ₹0 | ₹0 |
| GST registration | ₹0 (₹1,500 if a CA files) | ₹500 to ₹1,500/month if outsourced |
| Website page | ₹0 (you build it) | ₹0 |
| Trademark, 2 classes, self-filed | ₹9,000 | not applicable |
| Trademark, 3 classes | ₹13,500 | not applicable |
| **Total year 1, without trademark** | **≈ ₹2,000 to ₹4,000** | |
| **Total year 1, with 2-class trademark** | **≈ ₹11,000 to ₹13,500** | |

### Durability route: Private Limited

| Item | Cost |
| --- | --- |
| DSC (2) + SPICe+ filing + PAN/TAN + stamp duty + CA | ₹8,000 to ₹15,000 one-time |
| Annual ROC + audit + filings | ₹8,000 to ₹15,000 per year |
| Trademark | ₹4,500 per class if the company holds Udyam (micro/small); ₹9,000 otherwise |

Both routes pay the same Meta per-message rates. The entity choice does not change WhatsApp pricing.

---

## 5. Which entity, honestly

**Proprietorship + Udyam now** if you want to be verified and selling within two weeks. Free, instant certificate, Meta accepts it, GST can follow. Downside: the legal person is you, and the Udyam certificate shows your name alongside the trade name, which is exactly where a "details don't match" rejection can come from.

**Private Limited now** if you can spend ₹10,000 and two to three weeks. The legal name on the certificate is then literally `HELION LABS PRIVATE LIMITED`, so name, website and email line up with no explanation needed. It also looks right to institute owners signing an annual contract.

Recommendation: **run the MCA name check first**. If `HELION LABS PRIVATE LIMITED` is free, incorporate; it removes the single most common verification failure. If it is rejected, take a variant and start with Udyam, because waiting on a name dispute costs more than the risk it removes.

---

## 6. If a name is taken

**Company name rejected (likely variants):** Helion Labs Technologies, Helion Software Labs, Helion Pulse Technologies, Helion Reach Technologies. Keep `helionlabs.in` anyway; the site and the certificate only need to be close, and the Udyam/trade name can carry `Helion Labs`.

**`CoachingPulse` blocked as a trademark:** file the logo mark instead, and shortlist BatchPulse, PulseBoard, ShikshaPulse. Do not fall back to **ClassReach**: `classreach.com` is a live US school MIS in the same category, and the repo still has 8 leftover references to it.

**Domain taken later:** this is why step 2 comes before everything else. Three domains for the price of one month of a CA is the cheapest insurance in the plan.

---

## 7. What Meta actually checks, so the site is not wasted work

- Legal name, address and phone **exactly** as the registration document shows them.
- A website that **loads**, on **HTTPS**, showing the same business name and contact details.
- A business email whose **domain matches the website domain**; if it does not, Meta falls back to asking for domain verification.
- Proof you own the domain: DNS TXT, meta tag, or HTML file.
- One accepted document: Udyam, GST certificate, incorporation certificate, shop licence or bank statement. Self-filed documents are not accepted.
- Only a person with **full control** of the business portfolio can start verification; if Security Center is missing, you do not have full control.

Cheapest possible order that avoids rework: domains, then entity, then email, then the page, then domain verification, then business verification, then trademark.

---

## 8. Business portfolios: one, not one per school

### The rules that decide this

- A person can personally **create up to 2 business portfolios**. There is no limit on how many portfolios you can *belong to*. Business assets (Page, app, ad account, WhatsApp Business Account) can belong to **only one** portfolio.
- A portfolio is initially limited to **2 registered business phone numbers**, and up to **20 after verification**; **20 WhatsApp account hierarchies** per portfolio.
- Verification is **per portfolio**, and it verifies that the portfolio **belongs to a legitimate business**: its legal name, an official phone or address, and control of its domain. So each portfolio needs its own legal entity document in that portfolio's name.
- A WhatsApp Business Account **cannot be migrated** to another portfolio, and its currency and time zone are fixed once a line of credit is attached. A wrong split is expensive to undo.

### Should a second portfolio be created and named "CoachingPulse"?

**No.** The portfolio is the *legal entity*, so its name has to match the document you upload. The Udyam says `Helion Labs`. A portfolio named CoachingPulse has no certificate behind it, and that name mismatch is the most common rejection reason. Branding is not carried by the portfolio:

| Layer | Name it carries |
| --- | --- |
| Business portfolio | `Helion Labs` (later `HELION LABS PRIVATE LIMITED`) |
| Meta app | `CoachingPulse` |
| WhatsApp Business Account display name | `CoachingPulse` |
| Phone number, site, templates, invoices to institutes | `CoachingPulse` |

One portfolio also preserves the second personal-creation slot, which is a one-time resource.

### Why not one portfolio per school

| Reason | Detail |
| --- | --- |
| You cannot create them | The 2-portfolio limit is per person. A third and beyond would have to be created by the school itself. |
| Verification needs the school's documents | Udyam/GST/shop licence/bank statement in the **school's** legal name, matching address, phone and website. The school does the paperwork and holds full control. |
| You stop being the owner | You would be a partner on someone else's portfolio. If the school leaves, it keeps the number and the WABA, and a WABA cannot be migrated to you. |
| Billing fragments | Prepaid balance and payment method sit per messaging account. N portfolios means N UPI top-ups, no consolidated invoice, no balance API, and GST handling per institute. Institutes would end up paying Meta themselves, which is the thing this plan exists to prevent. |
| Policy risk | Portfolios are meant to represent real businesses. Minting one per client is the pattern Meta treats as circumventing limits, and it risks the whole estate, not one account. |
| Operations get worse | Template management, quality rating monitoring, number swaps and support all become per-portfolio work. |

Numbers are not the reason to split: one verified portfolio holds up to 20 numbers, so each institute can still get its own number on the shared business without its own portfolio.

**When a split does make sense:** a large institute that wants its own number, its own billing and its own legal footprint. Then the school verifies its own portfolio and adds Helion Labs as a partner, and the school pays Meta. That is an enterprise deal, not the default.

### Verification checklist, in order

1. Create the portfolio at business.facebook.com named `Helion Labs`, matching the public/legal name. Confirm the business email Meta sends.
2. Check you have **full control**: Business Settings shows Security Center, and you are the admin. Add a second admin for safety.
3. Fill Business info: legal name, registered address, business phone, website `https://helionlabs.in`, all exactly as on the Udyam certificate.
4. Brand Safety → Domains → add `helionlabs.in` → DNS TXT at Cloudflare. Do this first; it pre-answers the ownership question.
5. Add the **CoachingPulse** app to the portfolio, then the WhatsApp Business Account and the number, then a system user and a permanent token for the API.
6. Billing and payments → WhatsApp Business Account → country India, currency INR, UPI, **prepaid**. This choice is permanent.
7. Security Center → Start verification → legal name and address as on Udyam → upload the Udyam PDF → confirm by the business email or phone.
8. After approval, the number cap goes from 2 to 20 and messaging limits step up from the 250-unique-recipient tier.

Do not click Start verification until the site is live on HTTPS, the email on that domain works, and the portfolio has full control. A rejection is not fatal, but it costs a review cycle of up to 14 business days.

---

## 9. Display name and the Gupshup portfolio

### Which name messages arrive under

The display name is assigned **per phone number**, not per portfolio and not per app. So one portfolio can carry a `CoachingPulse` number and a `Helion Labs` number at the same time, and the choice is reversible.

Meta's test is two-part:

1. A **clear relationship with the legal business name**. `Helion Labs` passes this perfectly, being an exact match to the Udyam and the portfolio.
2. **Consistency with external branding**, meaning the website and marketing show the same name. A brand name is accepted when the site shows it and shows who owns it. If the link is not obvious, Meta's own fix is the `Brand by Company` form.

So:

| Option | Approval risk | What the institute sees |
| --- | --- | --- |
| `CoachingPulse` | Low, if the sites state the ownership | The brand they signed up for |
| `CoachingPulse by Helion Labs` | Lowest | Longer, slightly corporate |
| `Helion Labs` | Lowest | A company they have never heard of |

Recommendation: **`CoachingPulse`**, with the relationship written where Meta looks. Put "CoachingPulse is a product of Helion Labs" on `helionlabs.in`, and "CoachingPulse, a Helion Labs product" in the footer of `coachingpulse.in`. That satisfies the brand-by-company rule without making every chat header read like a letterhead.

Two things that make this less urgent than it looks:

- The name is not blocked at signup. You can send immediately; Meta runs a policy check, and the full name review only happens when the number reaches a higher messaging tier. So the decision is editable before it is ever judged.
- A display name is not what gets you verified. Verification is the portfolio and its documents. Choosing `Helion Labs` does not shorten that process, it only makes one field trivially consistent.

Formatting rules that cause avoidable rejections: title case not all caps (acronyms are fine), single spaces, no emoji, no `®` or `™`, no "official" or "verified", no URL or email, and never the words Meta, Facebook or WhatsApp.

### The portfolio that Gupshup is attached to

Gupshup's embedded signup does **not** hand you a Gupshup-owned portfolio. In that flow you create a portfolio yourself or select an existing one, and Gupshup is added to it as a partner with access. So the second portfolio is **yours**, and it is probably the one holding the WhatsApp number.

That changes the plan:

- **Do not delete it.** A WhatsApp Business Account cannot be moved to another portfolio afterwards, and portfolio deletion is permanent. Deleting the portfolio that holds the number deletes work you cannot recreate without registering the number again.
- **Use it.** Whichever portfolio holds the number is the one that must be verified. There is no need for a second one at all: the plan needs exactly one portfolio, not one per brand.
- **Its display name does not matter for verification.** Verification compares the legal name, address, phone and website in Business info against the uploaded document. The portfolio label is cosmetic, so rename it to `Helion Labs` in Business info and move on.

If it turns out to be an empty test portfolio with nothing worth keeping:

1. Business Settings, Accounts, WhatsApp accounts. Remove the WhatsApp account from the portfolio. Meta requires this before a portfolio can be deleted.
2. Business Settings, Business info, Delete business portfolio. Full control is required and the action cannot be reversed.
3. Meta does not document whether deleting returns a creation slot. If you need a third portfolio later, ask Meta support rather than assuming.

### What Gupshup is worth once you go direct

Gupshup's value is convenience: it creates the WABA and number for you, gives a template editor and an inbox, and runs one USD wallet across apps. You already have the direct path in the codebase: `lib/whatsapp.js` prefers Gupshup when configured and falls back to Meta Cloud API, and each institute row has `whatsapp_provider`, so `meta` is a first-class option rather than a rewrite.

What Gupshup costs on top of Meta's fee: **$0.001 (about ₹0.088) on every message in both directions**, plus 6% on marketing. At 4,000 utility messages a month that is roughly ₹350. It is not a reason to avoid Gupshup, but it is also not a saving you get by staying.

What going direct costs you: you own the app, the WABA, the number, templates, quality rating and billing. That is the plan anyway, and it is what makes the fixed per-institute pricing work.

Keep the Gupshup adapter in the code as a fallback for a school that insists on its own BSP. Do not keep a Gupshup app as the primary path for the shared number.
