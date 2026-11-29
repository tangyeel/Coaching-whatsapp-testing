import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { dispatchWithRetry, formatTemplateParameters } from "@/lib/whatsapp";
import { logAudit } from "@/lib/audit";
import { normalizePhone } from "@/lib/utils";
import { checkRateLimit, getClientIp, tooManyRequests } from "@/lib/rateLimit.mjs";
import { reserveMessageQuota, releaseMessageQuota } from "@/lib/quota.mjs";

const FIELD_LIMITS = { short: 120, long: 500 };

function clipped(value, max) {
  return String(value || "").trim().slice(0, max);
}

export const dynamic = "force-dynamic";

export async function POST(request) {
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

    // 1. Fetch institute
    const { data: institute, error: instErr } = await admin
      .from("institutes")
      .select("id, name, whatsapp_token, phone_number_id, contact_phone, is_active")
      .eq("id", institute_id)
      .single();

    if (instErr || !institute) {
      return NextResponse.json({ success: false, error: "Institute not found" }, { status: 404 });
    }

    // 2. Insert admission lead (always saved even if WhatsApp quota is exhausted)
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
      console.warn("[Admissions API] Table insert error (table may be pending migration):", insertErr.message);
    }

    // 3. Dispatch automated WhatsApp acknowledgment ONLY within strict monthly quota
    if (institute.is_active !== false && institute.whatsapp_token && institute.phone_number_id) {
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
            phoneNumberId: institute.phone_number_id,
            accessToken: institute.whatsapp_token,
            recipientPhone: parent_phone.trim(),
            templateName: "test_message",
            parameters: params,
          });
        } catch (waErr) {
          await releaseMessageQuota(admin, institute.id, 1);
          console.warn("[Admission WhatsApp] Notification skipped:", waErr.message);
        }
      } else {
        console.info(
          `[Admission WhatsApp] Skipped ack for institute ${institute.id}: ${reservation.code}`
        );
      }
    }

    // 4. Audit Log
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
    console.error("[Admissions API] Error:", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
