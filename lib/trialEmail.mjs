import { sendEmail } from "@/lib/email";
import { escapeHtml } from "@/lib/sanitize";
import { formatDate } from "@/lib/utils";

/**
 * Trial emails go to the institute's billing contact, falling back to the
 * first admin profile so a trial is never assigned silently.
 */
export async function resolveInstituteRecipient(admin, institute) {
  if (institute?.contact_email) return institute.contact_email;
  const { data } = await admin
    .from("profiles")
    .select("email")
    .eq("institute_id", institute.id)
    .eq("role", "institute_admin")
    .order("created_at", { ascending: true })
    .limit(1);
  return data?.[0]?.email || null;
}

function trialEmailHtml({ instituteName, heading, body, endDate, supportEmail }) {
  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
      <h2 style="color: #0f172a; margin-top: 0;">${escapeHtml(heading)}</h2>
      <p style="color: #334155; font-size: 15px; line-height: 1.6;">${escapeHtml(body)}</p>
      <div style="background: #f8fafc; border-left: 4px solid #21CF44; padding: 12px 16px; margin: 20px 0; border-radius: 4px;">
        <p style="margin: 0; color: #1e293b; font-weight: 600;">Trial ends: ${escapeHtml(endDate)}</p>
        <p style="margin: 4px 0 0; color: #64748b; font-size: 13px;">${escapeHtml(instituteName)}</p>
      </div>
      <p style="color: #64748b; font-size: 13px; margin-top: 24px; border-top: 1px solid #f1f5f9; padding-top: 16px;">
        Questions? Reply to ${escapeHtml(supportEmail)}.
      </p>
    </div>
  `;
}

export async function sendTrialAssignedEmail({ admin, institute, trialEndsAt, supportEmail }) {
  const to = await resolveInstituteRecipient(admin, institute);
  if (!to) return { success: false, skipped: true, error: "No contact email on file" };
  const endDate = formatDate(String(trialEndsAt).slice(0, 10));
  return sendEmail({
    to,
    subject: `${institute.name} trial access is active until ${endDate}`,
    html: trialEmailHtml({
      instituteName: institute.name,
      heading: "Your trial is ready",
      body: `A trial of ${process.env.NEXT_PUBLIC_PRODUCT_NAME || "CoachingPulse"} has been assigned to ${institute.name}. Rosters, fee invoices and WhatsApp notices are unlocked until the date below.`,
      endDate,
      supportEmail,
    }),
  });
}

export async function sendTrialEndingEmail({ admin, institute, trialEndsAt, supportEmail }) {
  const to = await resolveInstituteRecipient(admin, institute);
  if (!to) return { success: false, skipped: true, error: "No contact email on file" };
  const endDate = formatDate(String(trialEndsAt).slice(0, 10));
  return sendEmail({
    to,
    subject: `Your ${institute.name} trial ends on ${endDate}`,
    html: trialEmailHtml({
      instituteName: institute.name,
      heading: "Two days left in your trial",
      body: `The trial for ${institute.name} ends soon. When it does, adding students and sending WhatsApp notices pause until a paid plan is active.`,
      endDate,
      supportEmail,
    }),
  });
}
