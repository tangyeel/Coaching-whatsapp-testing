import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  dispatchWithRetry,
  formatTemplateParameters,
  resolveProviderConfig,
} from "@/lib/whatsapp";
import { reserveMessageQuota, releaseMessageQuota } from "@/lib/quota.mjs";
import { recordProviderAlert, evaluateAndTriggerQuotaAlerts } from "@/lib/alerts.mjs";
import { reportFailure } from "@/lib/monitor.mjs";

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

    const overrides = authContext.isGlobalAdmin
      ? {
          senderMode: body.whatsapp_sender_mode,
          phoneNumberId: body.phone_number_id,
          accessToken: body.whatsapp_token,
          gupshupApiKey: body.gupshup_api_key,
          gupshupAppName: body.gupshup_app_name,
          gupshupSource: body.gupshup_source_number,
        }
      : {};

    const providerConfig = resolveProviderConfig(targetInstitute, overrides);
    if (!providerConfig.configured) {
      return NextResponse.json({
        success: false,
        error: "WhatsApp messaging gateway is not configured for this institute yet. Please contact your account manager.",
      }, { status: 400 });
    }

    const testToPhone = body.test_to_phone || targetInstitute.contact_whatsapp || targetInstitute.contact_phone;
    if (!testToPhone) {
      return NextResponse.json({
        success: false,
        error: "Please provide a valid test phone number or configure an Institute contact phone.",
      }, { status: 400 });
    }

    let reservation = null;
    if (!authContext.isGlobalAdmin) {
      reservation = await reserveMessageQuota(admin, targetInstitute.id, 1, {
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
    }

    const testParams = formatTemplateParameters(
      "attendance_absent",
      {
        student_name: "Test Recipient",
        batch_name: "Connectivity Check",
        attendance_date: new Date().toISOString().split("T")[0],
      },
      targetInstitute.name || "School Portal"
    );

    try {
      const result = await dispatchWithRetry({
        ...providerConfig,
        recipientPhone: testToPhone,
        templateName: "attendance_absent",
        parameters: testParams,
      });

      if (reservation) {
        await evaluateAndTriggerQuotaAlerts(admin, targetInstitute.id, {
          usedAfter: reservation.usedAfter,
          limit: reservation.limit,
        });
      }

      // A real accepted dispatch is what marks the onboarding step complete.
      const verifiedAt = new Date().toISOString();
      const { error: stampErr } = await admin
        .from("institutes")
        .update({ whatsapp_verified_at: verifiedAt })
        .eq("id", targetInstitute.id);
      if (stampErr) {
        console.warn("[WhatsApp Test] Could not stamp verification:", stampErr.message);
      }

      return NextResponse.json({
        success: true,
        provider: result.provider,
        message: `Test WhatsApp message successfully dispatched to ${testToPhone}`,
        messageId: result.messageId,
        whatsapp_verified_at: stampErr ? null : verifiedAt,
        usedThisMonth: reservation?.usedAfter,
        quotaRemaining: reservation ? Math.max(0, reservation.limit - reservation.usedAfter) : undefined,
      });
    } catch (dispatchErr) {
      if (reservation) {
        await releaseMessageQuota(admin, targetInstitute.id, 1);
      }
      await recordProviderAlert(admin, {
        instituteId: targetInstitute.id,
        provider: providerConfig.provider,
        alertType: "api_error",
        severity: "critical",
        recipientPhone: testToPhone,
        templateName: "attendance_absent",
        errorCode: dispatchErr.metaCode || dispatchErr.status,
        message: `${targetInstitute.name}: Connection test failed — ${dispatchErr.message}`,
      });
      throw dispatchErr;
    }
  } catch (err) {
    await reportFailure("WhatsApp test dispatch failed", err, { severity: "warning" });
    return NextResponse.json({
      success: false,
      error: err.message || "Failed to dispatch test message",
      metaCode: err.metaCode,
      status: err.status,
    }, { status: 500 });
  }
}
