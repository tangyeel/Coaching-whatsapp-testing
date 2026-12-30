import {fields} from "./templateRegistry.mjs";
// Default template definitions with placeholder variables
export const DEFAULT_TEMPLATES = {
  attendance_absent: {
    key: "attendance_absent",
    label: "Student Absent Alert",
    category: "attendance",
    variables: fields.attendance_absent,
    defaultBody:
      "Dear parent, {{student_name}} was marked absent on {{attendance_date}} for {{batch_name}} at {{school_name}}.",
  },
  attendance_present: {
    key: "attendance_present",
    label: "Student Present Notification",
    category: "attendance",
    variables: fields.attendance_present,
    defaultBody:
      "Dear parent, {{student_name}} attended {{batch_name}} on {{attendance_date}} at {{school_name}}.",
  },
  attendance_summary: {
    key:"attendance_summary",label:"Attendance summary",category:"attendance",
    variables:fields.attendance_summary,
    defaultBody:"{{student_name}} · {{period_label}} · {{present_count}} present, {{absent_count}} absent ({{attendance_percentage}}) at {{school_name}}.",
  },
  marks_update: {
    key: "marks_update",
    label: "Assessment Scorecard",
    category: "academic",
    variables: fields.marks_update,
    defaultBody:
      "Exam Result: {{student_name}} scored {{marks_obtained}}/{{max_marks}} in {{test_name}} on {{test_date}} at {{school_name}}.",
  },
  fee_reminder: {
    key: "fee_reminder",
    label: "Fee Due Reminder",
    category: "fees",
    variables: fields.fee_reminder,
    defaultBody:
      "Dear {{guardian_name}}, invoice {{invoice_no}} for {{amount_due}} is due on {{due_date}} for {{student_name}} at {{school_name}}.",
  },
  fee_paid: {
    key: "fee_paid",
    label: "Payment Acknowledgment",
    category: "fees",
    variables: fields.fee_paid,
    defaultBody:
      "Payment Received: Received {{amount}} via {{payment_mode}} for {{student_name}} on {{payment_date}}. Receipt No: {{receipt_no}}. Thank you, {{school_name}}.",
  },
};

// Announcements are paused for now. Only premade utility templates are offered.

/**
 * Resolve template text for an institute and interpolate variables.
 */
export async function getInterpolatedTemplate(admin, instituteId, templateKey, variables = {}) {
  const fallback = DEFAULT_TEMPLATES[templateKey]?.defaultBody || "{{message}}";

  let body = fallback;

  if (admin && instituteId) {
    try {
      const { data } = await admin
        .from("message_templates")
        .select("body, is_active")
        .eq("institute_id", instituteId)
        .eq("template_key", templateKey)
        .eq("is_active", true)
        .maybeSingle();

      if (data?.body) {
        body = data.body;
      }
    } catch (err) {
      console.warn(`[Template Resolver] Fallback used for ${templateKey}:`, err.message);
    }
  }

  // Replace {{var_name}} with supplied variables
  let interpolated = body;
  for (const [key, val] of Object.entries(variables)) {
    const regex = new RegExp(`{{\\s*${key}\\s*}}`, "g");
    interpolated = interpolated.replace(regex, val ?? "");
  }

  return interpolated;
}
