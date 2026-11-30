import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  dispatchWithRetry,
  formatTemplateParameters,
  resolveProviderConfig,
} from "@/lib/whatsapp";
import { logAudit } from "@/lib/audit";
import { normalizePhone } from "@/lib/utils";
import { checkRateLimit, getClientIp, tooManyRequests } from "@/lib/rateLimit.mjs";
import { reserveMessageQuota, releaseMessageQuota } from "@/lib/quota.mjs";
import { recordProviderAlert, evaluateAndTriggerQuotaAlerts } from "@/lib/alerts.mjs";
import { guardRoute, reportFailure } from "@/lib/monitor.mjs";

const FIELD_LIMITS = { short: 120, long: 500 };

function clipped(value, max) {
  return String(value || "").trim().slice(0, max);
}

export const dynamic = "force-dynamic";

async function handlePOST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const {
      institute_id,
      student_name,
      student_dob,
      parent_name,
      parent_phone,
      parent_email,
      address,
      batch_id,
      notes,
    } = body;

    if (!institute_id || !student_name?.trim() || !parent_name?.trim() || !parent_phone?.trim()) {
      return NextResponse.json(
        { success: false, error: "Please fill in all mandatory applicant details." },
        { status: 400 }
      );
    }

    const ip = getClientIp(request);
    const ipLimit = checkRateLimit(`admit:ip:${ip}`, 12, 10 * 60 * 1000);
    if (!ipLimit.allowed) {
      return tooManyRequests(
        ipLimit.resetInMs,
        "Several admission forms were just submitted from this connection. Please wait a few minutes or call the institute desk directly."
      );
    }

    const phoneDigits = normalizePhone(parent_phone);
    if (phoneDigits) {
      const phoneLimit = checkRateLimit(`admit:phone:${phoneDigits}`, 3, 60 * 60 * 1000);
      if (!phoneLimit.allowed) {
        return tooManyRequests(
          phoneLimit.resetInMs,
          "This phone number has already submitted admission forms recently. The institute desk will call you soon."
        );
      }
    }

    const admin = createAdminClient();

    const { data: institute, error: instErr } = await admin
      .from("institutes")
      .select("*")
      .eq("id", institute_id)
      .single();

    if (instErr || !institute) {
      return NextResponse.json({ success: false, error: "Institute not found" }, { status: 404 });
    }

    const { data: lead, error: insertErr } = await admin
      .from("admissions")
      .insert({
        institute_id: institute.id,
        student_name: clipped(student_name, FIELD_LIMITS.short),
        student_dob: student_dob || null,
        parent_name: clipped(parent_name, FIELD_LIMITS.short),
        parent_phone: clipped(parent_phone, 20),
        parent_email: clipped(parent_email, FIELD_LIMITS.short),
        address: clipped(address, FIELD_LIMITS.long),
        batch_id: batch_id || null,
        notes: clipped(notes, FIELD_LIMITS.long),
        status: "pending",
      })
      .select()
      .single();

    if (insertErr) {
      console.warn("[Admissions API] Table insert error:", insertErr.message);
    }

    const providerConfig = resolveProviderConfig(institute);
    if (institute.is_active !== false && providerConfig.configured) {
      const reservation = await reserveMessageQuota(admin, institute.id, 1, {
        totalRequired: 1,
      });

      if (reservation.allowed) {
        try {
          const params = formatTemplateParameters(
            "test_message",
            {
              institute_name: institute.name,
              message_body: `Thank you for your admission request for ${student_name.trim()}! Our desk will contact you within 24 hours.`,
              student_name: student_name.trim(),
            },
            institute.name
          );

          await dispatchWithRetry({
            ...providerConfig,
            recipientPhone: parent_phone.trim(),
            templateName: "test_message",
            parameters: params,
          });

          await evaluateAndTriggerQuotaAlerts(admin, institute.id, {
            usedAfter: reservation.usedAfter,
            limit: reservation.limit,
          });
        } catch (waErr) {
          await releaseMessageQuota(admin, institute.id, 1);
          await recordProviderAlert(admin, {
            instituteId: institute.id,
            provider: providerConfig.provider,
            alertType: "api_error",
            severity: "warning",
            recipientPhone: parent_phone.trim(),
            templateName: "test_message",
            errorCode: waErr.metaCode || waErr.status,
            message: `${institute.name}: Admission ack failed — ${waErr.message}`,
          });
        }
      }
    }

    await logAudit({
      institute_id: institute.id,
      actor_email: "parent_applicant",
      action: "admission.submitted",
      entity_type: "admission",
      entity_id: lead?.id || null,
      entity_name: student_name.trim(),
      metadata: { parent_phone, batch_id },
    });

    return NextResponse.json({
      success: true,
      message: `Admission application received! ${institute.name} administration will contact you shortly.`,
      lead_id: lead?.id || null,
    });
  } catch (err) {
    await reportFailure("Admit failed", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export const POST = guardRoute("Admit (POST) failed", handlePOST);
