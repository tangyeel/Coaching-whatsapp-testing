import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { dispatchWithRetry, formatTemplateParameters } from "@/lib/whatsapp";
import { reserveMessageQuota, releaseMessageQuota } from "@/lib/quota.mjs";

export async function POST(request) {
  try {
    const authContext = await getAuthContext(request);
    if (!authContext.user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    if (!authContext.isInstituteAdmin && !authContext.isGlobalAdmin) {
      return NextResponse.json({ success: false, error: "Forbidden: Admin access required" }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const admin = createAdminClient();

    let targetInstitute = authContext.institute;
    if (authContext.isGlobalAdmin && body.institute_id) {
      const { data: inst } = await admin
        .from("institutes")
        .select("*")
        .eq("id", body.institute_id)
        .single();
      if (inst) targetInstitute = inst;
    }

    if (!targetInstitute) {
      return NextResponse.json({ success: false, error: "Institute not found" }, { status: 404 });
    }

    const phoneNumberId = authContext.isGlobalAdmin && body.phone_number_id
      ? body.phone_number_id
      : targetInstitute.phone_number_id;

    const accessToken = authContext.isGlobalAdmin && body.whatsapp_token
      ? body.whatsapp_token
      : targetInstitute.whatsapp_token;

    if (!phoneNumberId || !accessToken) {
      return NextResponse.json({
        success: false,
        error: "WhatsApp API credentials are not configured for this institute. Contact Platform Admin.",
      }, { status: 400 });
    }

    const testToPhone = body.test_to_phone || targetInstitute.contact_phone;
    if (!testToPhone) {
      return NextResponse.json({
        success: false,
        error: "Please provide a valid test phone number or configure an Institute contact phone.",
      }, { status: 400 });
    }

    // Reserve 1 message slot against the target institute's plan limit so test dispatches
    // cannot be abused to bypass monthly quota. (Global Admin override tests still respect
    // strict per-institute quota when linked to an institute.)
    let reserved = false;
    if (!authContext.isGlobalAdmin) {
      const reservation = await reserveMessageQuota(admin, targetInstitute.id, 1, {
        totalRequired: 1,
      });
      if (!reservation.allowed) {
        return NextResponse.json(
          {
            success: false,
            code: reservation.code,
            error: reservation.error,
          },
          { status: reservation.status || 403 }
        );
      }
      reserved = true;
    }

    const testParams = formatTemplateParameters("attendance_absent", {
      student_name: "Test Recipient",
      batch_name: "Connectivity Check",
      attendance_date: new Date().toISOString().split("T")[0],
    }, targetInstitute.name || "School Portal");

    try {
      const result = await dispatchWithRetry({
        phoneNumberId,
        accessToken,
        recipientPhone: testToPhone,
        templateName: "attendance_absent",
        parameters: testParams,
      });

      return NextResponse.json({
        success: true,
        message: `Test WhatsApp message successfully dispatched to ${testToPhone}`,
        messageId: result.messageId,
      });
    } catch (dispatchErr) {
      if (reserved) {
        await releaseMessageQuota(admin, targetInstitute.id, 1);
      }
      throw dispatchErr;
    }
  } catch (err) {
    console.error("[WhatsApp Test] Error:", err);
    return NextResponse.json({
      success: false,
      error: err.message || "Failed to dispatch test message",
      metaCode: err.metaCode,
      status: err.status,
    }, { status: 500 });
  }
}
