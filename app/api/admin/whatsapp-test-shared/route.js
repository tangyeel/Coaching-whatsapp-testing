import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import {
  dispatchWithRetry,
  formatTemplateParameters,
  getSharedSenderConfig,
} from "@/lib/whatsapp";
import { normalizePhone } from "@/lib/utils";
import { BRAND_FACTS } from "@/lib/content";
import { logAudit } from "@/lib/audit";
import { guardRoute, reportFailure } from "@/lib/monitor.mjs";

const ALLOWED_TEMPLATES = new Set([
  "attendance_absent",
  "attendance_present",
  "fee_reminder",
  "marks_update",
]);

async function handlePOST(request) {
  try {
    const auth = await getAuthContext(request);
    if (auth.error) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }
    if (!auth.isGlobalAdmin) {
      return NextResponse.json(
        { success: false, error: "Forbidden: Global Admin privileges required" },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const rawPhone = String(body.test_to_phone || "").trim();
    const recipient = normalizePhone(rawPhone);
    if (!recipient || recipient.length < 10) {
      return NextResponse.json(
        { success: false, error: "Enter a valid mobile number (e.g. 9876543210 or 919876543210)" },
        { status: 400 }
      );
    }

    const shared = getSharedSenderConfig();
    if (!shared.configured) {
      const missing = [];
      if (!shared.accessToken) missing.push("META_WHATSAPP_TOKEN");
      if (!shared.phoneNumberId) missing.push("META_PHONE_NUMBER_ID");
      return NextResponse.json(
        {
          success: false,
          error: `Shared sender is not configured on the server. Missing env var(s): ${missing.join(", ")}`,
        },
        { status: 400 }
      );
    }

    const requestedTemplate = String(body.template_name || "attendance_absent").trim();
    const templateName = ALLOWED_TEMPLATES.has(requestedTemplate)
      ? requestedTemplate
      : "attendance_absent";

    const todayStr = new Date().toISOString().slice(0, 10);
    const sampleData =
      templateName === "marks_update"
        ? {
            student_name: "Test Student",
            test_name: "Connectivity Check",
            max_marks: "100",
            marks_obtained: "95",
            test_date: todayStr,
          }
        : templateName === "fee_reminder"
          ? {
              student_name: "Test Student",
              amount_due: "1,000",
              due_date: todayStr,
            }
          : {
              student_name: "Test Student",
              batch_name: "Shared Sender Check",
              attendance_date: todayStr,
            };

    const parameters = formatTemplateParameters(
      templateName,
      sampleData,
      BRAND_FACTS.legalEntity || "Helion Labs"
    );

    const result = await dispatchWithRetry(
      {
        provider: "meta",
        accessToken: shared.accessToken,
        phoneNumberId: shared.phoneNumberId,
        recipientPhone: recipient,
        templateName,
        parameters,
      },
      2
    );

    await logAudit({
      institute_id: null,
      actor_id: auth.user.id,
      actor_email: auth.user.email,
      action: "whatsapp.shared_test",
      entity_type: "platform",
      entity_id: "shared_sender",
      entity_name: shared.label,
      metadata: {
        recipient_tail: recipient.slice(-4),
        template: templateName,
        message_id: result.messageId || null,
      },
    });

    return NextResponse.json({
      success: true,
      provider: "meta",
      messageId: result.messageId || null,
      recipient,
      template: templateName,
      senderLabel: shared.label,
    });
  } catch (err) {
    reportFailure("admin.whatsapp_test_shared", err);
    return NextResponse.json(
      {
        success: false,
        provider: "meta",
        error: err.message || "Meta Cloud API rejected the test message",
        metaCode: err.metaCode || null,
      },
      { status: err.status && err.status >= 400 && err.status < 600 ? err.status : 502 }
    );
  }
}

export const POST = guardRoute("POST /api/admin/whatsapp-test-shared", handlePOST);
