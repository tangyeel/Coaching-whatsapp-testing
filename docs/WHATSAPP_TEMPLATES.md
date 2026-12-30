# WhatsApp Template Reference (Meta Cloud API & Gupshup)

Exact template names, categories, language codes, and **`{{1}}..{{n}}` wire parameter order** used by `formatTemplateParameters()` in `lib/whatsapp.js` and `buildFeeReceiptParams()` in `lib/feeReceipt.mjs`.

Use this guide whenever submitting templates to:
1. Your **platform shared Meta WABA** (default sender for Starter / Growth / Pro shared plans), or
2. An **institute's own Meta WABA / Gupshup app** (Custom / Own Number mode).

> **Important:**
> - **Language code:** `en` by default (controlled by env var `META_TEMPLATE_LANGUAGE`; make sure Meta's approved language code matches your env var exactly, e.g. `en` vs `en_US`).
> - **Exact parameter order matters:** Meta and Gupshup fill `{{1}}`, `{{2}}`, ... strictly by position.
> - **Optional footer (recommended):** `Reply STOP to opt out.`

---

## Quick Summary Table

| Template Name | Category | Language | Params | Used For |
| --- | --- | --- | --- | --- |
| `attendance_absent` | `UTILITY` | `en` | 4 | Absent alert + Shared sender connectivity test |
| `attendance_present` | `UTILITY` | `en` | 4 | Present notification (optional) |
| `attendance_summary` | `UTILITY` | `en` | 6 | Periodic attendance summary |
| `marks_update` | `UTILITY` | `en` | 6 | Assessment / test marks alert |
| `fee_reminder` | `UTILITY` | `en` | 6 | Due date / overdue fee reminder |
| `fee_paid` | `UTILITY` | `en` | 6 | Payment received / fee receipt |
| `test_message` | `MARKETING` / `UTILITY` | `en` | 2 | Broadcast / general announcement |

---

## 1. `attendance_absent`
* **Category:** `UTILITY`
* **Language:** `en`
* **Body (copy-paste into Meta/Gupshup):**
  ```text
  Dear parent, {{1}} was marked absent for {{2}} on {{3}} at {{4}}.
  ```
* **Footer (optional):** `Reply STOP to opt out.`
* **Parameters & Meta Review Samples:**
  1. `{{1}}` = `student_name` (sample: `Aarav Sharma`)
  2. `{{2}}` = `batch_name` (sample: `JEE Morning Batch`)
  3. `{{3}}` = `attendance_date` (sample: `2026-12-25`)
  4. `{{4}}` = `school_name` (sample: `Helion Labs Academy`)

---

## 2. `attendance_present`
* **Category:** `UTILITY`
* **Language:** `en`
* **Body:**
  ```text
  Dear parent, {{1}} attended {{2}} on {{3}} at {{4}}.
  ```
* **Footer (optional):** `Reply STOP to opt out.`
* **Parameters & Meta Review Samples:**
  1. `{{1}}` = `student_name` (sample: `Aarav Sharma`)
  2. `{{2}}` = `batch_name` (sample: `JEE Morning Batch`)
  3. `{{3}}` = `attendance_date` (sample: `2026-12-25`)
  4. `{{4}}` = `school_name` (sample: `Helion Labs Academy`)

---

## 3. `attendance_summary`
* **Category:** `UTILITY`
* **Language:** `en`
* **Body:**
  ```text
  Attendance summary for {{1}} ({{2}}): Present {{3}} days, Absent {{4}} days ({{5}} attendance) at {{6}}.
  ```
* **Footer (optional):** `Reply STOP to opt out.`
* **Parameters & Meta Review Samples:**
  1. `{{1}}` = `student_name` (sample: `Aarav Sharma`)
  2. `{{2}}` = `period_label` (sample: `December 2026`)
  3. `{{3}}` = `present_count` (sample: `20`)
  4. `{{4}}` = `absent_count` (sample: `2`)
  5. `{{5}}` = `attendance_percentage` (sample: `91%`)
  6. `{{6}}` = `school_name` (sample: `Helion Labs Academy`)

---

## 4. `marks_update`
* **Category:** `UTILITY`
* **Language:** `en`
* **Body:**
  ```text
  Test result for {{1}}: In {{2}} (Max Marks: {{3}}), scored {{4}} on {{5}} at {{6}}.
  ```
* **Footer (optional):** `Reply STOP to opt out.`
* **Parameters & Meta Review Samples:**
  1. `{{1}}` = `student_name` (sample: `Aarav Sharma`)
  2. `{{2}}` = `test_name` (sample: `Physics Unit Test 3`)
  3. `{{3}}` = `max_marks` (sample: `100`)
  4. `{{4}}` = `marks_obtained` (sample: `86`)
  5. `{{5}}` = `test_date` (sample: `2026-12-25`)
  6. `{{6}}` = `school_name` (sample: `Helion Labs Academy`)

---

## 5. `fee_reminder`
* **Category:** `UTILITY`
* **Language:** `en`
* **Body:**
  ```text
  Dear {{1}}, fee reminder for {{2}} (Invoice {{3}}): amount due is Rs {{4}}, due date {{5}}. - {{6}}
  ```
* **Footer (optional):** `Reply STOP to opt out.`
* **Parameters & Meta Review Samples:**
  1. `{{1}}` = `guardian_name` (sample: `Rajesh Sharma`)
  2. `{{2}}` = `student_name` (sample: `Aarav Sharma`)
  3. `{{3}}` = `invoice_no` (sample: `INV-2026-0042`)
  4. `{{4}}` = `amount_due` (sample: `2,500`)
  5. `{{5}}` = `due_date` (sample: `2026-12-31`)
  6. `{{6}}` = `school_name` (sample: `Helion Labs Academy`)

---

## 6. `fee_paid`
* **Category:** `UTILITY`
* **Language:** `en`
* **Body:**
  ```text
  Payment received for {{1}}: Rs {{2}} via {{3}} on {{4}}. Receipt No: {{5}}. Thank you, {{6}}.
  ```
* **Footer (optional):** `Reply STOP to opt out.`
* **Parameters & Meta Review Samples:**
  1. `{{1}}` = `student_name` (sample: `Aarav Sharma`)
  2. `{{2}}` = `amount` (sample: `2,500`)
  3. `{{3}}` = `payment_mode` (sample: `UPI`)
  4. `{{4}}` = `payment_date` (sample: `2026-12-25`)
  5. `{{5}}` = `receipt_no` (sample: `REC-2026-0018`)
  6. `{{6}}` = `school_name` (sample: `Helion Labs Academy`)

---

## 7. `test_message` (Broadcast / Announcement)
* **Category:** `UTILITY` or `MARKETING` (Meta typically approves open-ended announcements as `MARKETING`)
* **Language:** `en`
* **Body:**
  ```text
  Important update: {{1}} - {{2}}
  ```
* **Footer (optional):** `Reply STOP to opt out.`
* **Parameters & Meta Review Samples:**
  1. `{{1}}` = `message_body` (sample: `Tomorrow's evening batch is rescheduled to 6 PM.`)
  2. `{{2}}` = `school_name` (sample: `Helion Labs Academy`)

---

## Notes for Meta / Gupshup Setup
* **Custom WABA onboarding:** Any institute bringing its own Meta WABA or Gupshup app must approve the exact template names above inside *their* WABA/Gupshup dashboard.
* **Webhook URL (inbound replies):** Point Meta/Gupshup webhooks to `https://<your-domain>/api/whatsapp/webhook`.
* **Cost tracking defaults (`TEMPLATE_COST_PAISE` in `lib/whatsapp.js`):**
  * Utility templates (`attendance_*`, `marks_update`, `fee_*`): `20` paise
  * `test_message` / `broadcast`: `100` paise
* **In-app preview templates (`lib/templates.js`):** Note that `DEFAULT_TEMPLATES` in `lib/templates.js` is only for in-app preview/interpolation; always use the `{{1}}..{{n}}` wire order in this file when registering templates with Meta or Gupshup.

## Runtime contract

The six ordered parameter lists live in `lib/templateRegistry.mjs`. The invoice notice and one nudge at seven days overdue share `fee_reminder`. Confirm provider approval and locale before enabling a sender. Announcements remain paused.
