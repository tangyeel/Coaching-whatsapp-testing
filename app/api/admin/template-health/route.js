import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  dispatchWithRetry,
  formatTemplateParameters,
  getSharedSenderConfig,
  META_API_VERSION,
  sleep,
} from "@/lib/whatsapp";
import { normalizePhone } from "@/lib/utils";
import { BRAND_FACTS } from "@/lib/content";
import { logAudit } from "@/lib/audit";
import { guardRoute, reportFailure } from "@/lib/monitor.mjs";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const TEMPLATE_SPECS = [
  { name: "attendance_absent", category: "UTILITY", optional: false, label: "Absent Alert" },
  { name: "attendance_present", category: "UTILITY", optional: false, label: "Present Alert" },
  { name: "attendance_summary", category: "UTILITY", optional: false, label: "Attendance Summary" },
  { name: "marks_update", category: "UTILITY", optional: false, label: "Marks Update" },
  { name: "fee_reminder", category: "UTILITY", optional: false, label: "Fee Reminder" },
  { name: "fee_paid", category: "UTILITY", optional: false, label: "Fee Receipt" },
  { name: "test_message", category: "MARKETING", optional: true, label: "Broadcast Notice" },
];

function buildSamplePayload(templateName, todayStr) {
  switch (templateName) {
    case "attendance_absent":
    case "attendance_present":
      return {
        student_name: "Test Student",
        batch_name: "Template Check Batch",
        attendance_date: todayStr,
      };
    case "attendance_summary":
      return {
        student_name: "Test Student",
        period_label: "Health Check",
        present_count: "20",
        absent_count: "2",
        attendance_percentage: "91%",
      };
    case "marks_update":
      return {
        student_name: "Test Student",
        test_name: "Template Check Test",
        max_marks: "100",
        marks_obtained: "92",
        test_date: todayStr,
      };
    case "fee_reminder":
      return {
        guardian_name: "Admin Check",
        student_name: "Test Student",
        invoice_no: "INV-CHECK-001",
        amount_due: "1,500",
        due_date: todayStr,
      };
    case "fee_paid":
      return {
        student_name: "Test Student",
        amount: "1,500",
        payment_mode: "upi",
        payment_date: todayStr,
        receipt_no: "REC-CHECK-001",
      };
    case "test_message":
      return {
        message_body: "Template health check from Global Admin.",
      };
    default:
      return {};
  }
}

async function handleGET(request) {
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

    const admin = createAdminClient();
    const shared = getSharedSenderConfig();
    const configuredLanguage = (process.env.META_TEMPLATE_LANGUAGE || "en").trim();

    const { data: verifiedNumbers, error: numErr } = await admin
      .from("admin_whatsapp_numbers")
      .select("id, phone, label, is_active, created_at")
      .eq("is_active", true)
      .order("created_at", { ascending: false });

    if (numErr) {
      return NextResponse.json({ success: false, error: numErr.message }, { status: 500 });
    }

    let wabaId = null;
    let metaError = null;
    let metaTemplates = [];

    if (shared.configured) {
      try {
        const phoneRes = await fetch(
          `https://graph.facebook.com/${META_API_VERSION}/${shared.phoneNumberId}?fields=whatsapp_business_account`,
          {
            headers: { Authorization: `Bearer ${shared.accessToken}` },
            signal: AbortSignal.timeout(5000),
          }
        );
        const phoneJson = await phoneRes.json().catch(() => ({}));
        if (!phoneRes.ok) {
          metaError =
            phoneJson.error?.message || `Meta phone lookup failed (HTTP ${phoneRes.status})`;
        } else {
          wabaId = phoneJson?.whatsapp_business_account?.id || null;
          if (!wabaId) {
            metaError = "Could not resolve WABA ID from META_PHONE_NUMBER_ID.";
          }
        }

        if (wabaId) {
          const tplRes = await fetch(
            `https://graph.facebook.com/${META_API_VERSION}/${wabaId}/message_templates?fields=name,status,language,category&limit=100`,
            {
              headers: { Authorization: `Bearer ${shared.accessToken}` },
              signal: AbortSignal.timeout(5000),
            }
          );
          const tplJson = await tplRes.json().catch(() => ({}));
          if (!tplRes.ok) {
            metaError =
              tplJson.error?.message || `Meta templates lookup failed (HTTP ${tplRes.status})`;
          } else {
            metaTemplates = Array.isArray(tplJson.data) ? tplJson.data : [];
          }
        }
      } catch (err) {
        metaError = err.name === "TimeoutError" ? "Meta Graph API timed out (5s)." : err.message;
      }
    }

    const byName = new Map();
    for (const t of metaTemplates) {
      const key = String(t.name || "").trim();
      if (!key) continue;
      if (!byName.has(key)) byName.set(key, []);
      byName.get(key).push({
        status: String(t.status || "").toUpperCase(),
        language: String(t.language || "").trim(),
        category: String(t.category || "").toUpperCase(),
      });
    }

    const templates = TEMPLATE_SPECS.map((spec) => {
      const matches = byName.get(spec.name) || [];
      if (!shared.configured || metaError) {
        return {
          ...spec,
          health: "unknown",
          metaStatus: null,
          metaLanguage: null,
          fixHint: null,
        };
      }

      if (matches.length === 0) {
        return {
          ...spec,
          health: "missing",
          metaStatus: null,
          metaLanguage: null,
          fixHint: `Create '${spec.name}' in Meta WABA under language '${configuredLanguage}'.`,
        };
      }

      const exactApproved = matches.find(
        (m) => m.status === "APPROVED" && m.language === configuredLanguage
      );
      if (exactApproved) {
        return {
          ...spec,
          health: "healthy",
          metaStatus: exactApproved.status,
          metaLanguage: exactApproved.language,
          fixHint: null,
        };
      }

      const approvedOtherLang = matches.find((m) => m.status === "APPROVED");
      if (approvedOtherLang) {
        return {
          ...spec,
          health: "language_mismatch",
          metaStatus: approvedOtherLang.status,
          metaLanguage: approvedOtherLang.language,
          fixHint: `Approved as '${approvedOtherLang.language}', server sends '${configuredLanguage}'. Set META_TEMPLATE_LANGUAGE=${approvedOtherLang.language} or recreate under '${configuredLanguage}'.`,
        };
      }

      const first = matches[0];
      return {
        ...spec,
        health: "pending_or_rejected",
        metaStatus: first.status,
        metaLanguage: first.language,
        fixHint: `Meta status is ${first.status} (${first.language}).`,
      };
    });

    const core = templates.filter((t) => !t.optional);
    const summary = {
      total: core.length,
      healthy: core.filter((t) => t.health === "healthy").length,
      mismatches: core.filter((t) => t.health === "language_mismatch").length,
      pendingOrRejected: core.filter((t) => t.health === "pending_or_rejected").length,
      missing: core.filter((t) => t.health === "missing").length,
    };

    return NextResponse.json({
      success: true,
      configured: shared.configured,
      configuredLanguage,
      wabaId,
      metaError,
      summary,
      templates,
      verifiedAdminNumbers: verifiedNumbers || [],
    });
  } catch (err) {
    reportFailure("admin.template_health.get", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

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

    const body = await request.json().catch(() => ({}));
    const includeBroadcast = Boolean(body.include_broadcast);
    const adminNumberId = body.admin_number_id ? String(body.admin_number_id).trim() : "";

    const admin = createAdminClient();
    const { data: verifiedNumbers, error: numErr } = await admin
      .from("admin_whatsapp_numbers")
      .select("id, phone, label, is_active")
      .eq("is_active", true)
      .order("created_at", { ascending: false });

    if (numErr) {
      return NextResponse.json({ success: false, error: numErr.message }, { status: 500 });
    }

    if (!verifiedNumbers || verifiedNumbers.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: "No verified Global Admin number found. Add one in the Operator Bot tab first.",
        },
        { status: 400 }
      );
    }

    const target = adminNumberId
      ? verifiedNumbers.find((n) => n.id === adminNumberId)
      : verifiedNumbers[0];

    if (!target) {
      return NextResponse.json(
        { success: false, error: "Selected verified Global Admin number was not found." },
        { status: 400 }
      );
    }

    const recipient = normalizePhone(target.phone);
    if (!recipient) {
      return NextResponse.json(
        { success: false, error: "Stored verified admin phone number is invalid." },
        { status: 400 }
      );
    }

    const configuredLanguage = (process.env.META_TEMPLATE_LANGUAGE || "en").trim();
    const todayStr = new Date().toISOString().slice(0, 10);
    const schoolName = BRAND_FACTS.legalEntity || "Helion Labs";
    const specsToSend = TEMPLATE_SPECS.filter((s) => includeBroadcast || !s.optional);

    const results = [];
    let sentCount = 0;
    let failedCount = 0;

    for (let i = 0; i < specsToSend.length; i++) {
      const spec = specsToSend[i];
      try {
        const parameters = formatTemplateParameters(
          spec.name,
          buildSamplePayload(spec.name, todayStr),
          schoolName
        );
        const res = await dispatchWithRetry(
          {
            provider: "meta",
            accessToken: shared.accessToken,
            phoneNumberId: shared.phoneNumberId,
            recipientPhone: recipient,
            templateName: spec.name,
            parameters,
            languageCode: configuredLanguage,
          },
          1
        );
        sentCount += 1;
        results.push({
          name: spec.name,
          label: spec.label,
          status: "sent",
          messageId: res.messageId || null,
          error: null,
          metaCode: null,
        });
      } catch (err) {
        failedCount += 1;
        results.push({
          name: spec.name,
          label: spec.label,
          status: "failed",
          messageId: null,
          error: err.message || "Rejected by Meta",
          metaCode: err.metaCode || null,
        });
      }
      if (i < specsToSend.length - 1) {
        await sleep(200);
      }
    }

    await logAudit({
      institute_id: null,
      actor_id: auth.user.id,
      actor_email: auth.user.email,
      action: "whatsapp.template_health_send",
      entity_type: "platform",
      entity_id: "shared_sender",
      entity_name: target.label || `***${recipient.slice(-4)}`,
      metadata: {
        recipient_tail: recipient.slice(-4),
        language: configuredLanguage,
        include_broadcast: includeBroadcast,
        sent_count: sentCount,
        failed_count: failedCount,
      },
    });

    return NextResponse.json({
      success: true,
      recipient,
      recipientLabel: target.label || null,
      configuredLanguage,
      sentCount,
      failedCount,
      results,
    });
  } catch (err) {
    reportFailure("admin.template_health.post", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export const GET = guardRoute("GET /api/admin/template-health", handleGET);
export const POST = guardRoute("POST /api/admin/template-health", handlePOST);
