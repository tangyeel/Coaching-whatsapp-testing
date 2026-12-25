import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveProviderConfig, META_API_VERSION } from "@/lib/whatsapp";
import { guardRoute, reportFailure } from "@/lib/monitor.mjs";

export const dynamic = "force-dynamic";

async function handleGET(request) {
  try {
    const authContext = await getAuthContext(request);
    if (!authContext.user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    if (!authContext.isInstituteAdmin && !authContext.isGlobalAdmin) {
      return NextResponse.json({ success: false, error: "Forbidden: Admin access required" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const targetInstituteId = authContext.isGlobalAdmin && searchParams.get("institute_id")
      ? searchParams.get("institute_id")
      : authContext.profile?.institute_id;

    const admin = createAdminClient();
    const { data: inst, error: instErr } = await admin
      .from("institutes")
      .select("*")
      .eq("id", targetInstituteId)
      .single();

    if (instErr || !inst) {
      return NextResponse.json({ success: false, error: "Institute record not found" }, { status: 404 });
    }

    const config = resolveProviderConfig(inst);
    if (!config.configured) {
      return NextResponse.json({
        success: true,
        configured: false,
        message: "WhatsApp service is not yet configured for this institute.",
        templates: [],
      });
    }

    // Standard portal templates (shown cleanly when using Gupshup or without direct Meta WABA lookup)
    const defaultPortalTemplates = [
      { name: "attendance_absent", status: "APPROVED", category: "UTILITY", language: "en" },
      { name: "attendance_present", status: "APPROVED", category: "UTILITY", language: "en" },
      { name: "attendance_summary", status: "APPROVED", category: "UTILITY", language: "en" },
      { name: "marks_update", status: "APPROVED", category: "UTILITY", language: "en" },
      { name: "fee_reminder", status: "APPROVED", category: "UTILITY", language: "en" },
      { name: "fee_paid", status: "APPROVED", category: "UTILITY", language: "en" },
    ];

    if (config.provider === "gupshup") {
      if (config.appId && config.apiKey) {
        try {
          const gsRes = await fetch(
            `https://api.gupshup.io/wa/app/${config.appId}/template`,
            { headers: { apikey: config.apiKey }, next: { revalidate: 60 } }
          );
          if (gsRes.ok) {
            const gsJson = await gsRes.json();
            const list = gsJson.templates || [];
            return NextResponse.json({
              success: true,
              configured: true,
              provider: "gupshup",
              count: list.length,
              templates: list.map((t) => ({
                id: t.id,
                name: t.elementName || t.name,
                status: String(t.status || "APPROVED").toUpperCase(),
                category: t.category || "UTILITY",
                language: t.languageCode || "en",
              })),
            });
          }
        } catch (gsErr) {
          console.warn("[WhatsApp Templates] Gupshup template fetch fallback:", gsErr.message);
        }
      }

      return NextResponse.json({
        success: true,
        configured: true,
        provider: "gupshup",
        count: defaultPortalTemplates.length,
        templates: defaultPortalTemplates,
      });
    }

    // Legacy Meta Cloud API path
    // A shared institute has no token of its own, so discovery uses the
    // resolved config. The shared WABA belongs to the platform, so it is never
    // cached onto a tenant row; a custom number owns its WABA and can cache it.
    let wabaId = config.senderMode === "shared" ? null : inst.waba_id;
    if (!wabaId) {
      try {
        const phoneRes = await fetch(
          `https://graph.facebook.com/${META_API_VERSION}/${config.phoneNumberId}?fields=whatsapp_business_account`,
          {
            headers: { Authorization: `Bearer ${config.accessToken}` },
            signal: AbortSignal.timeout(5000),
          }
        );
        if (phoneRes.ok) {
          const phoneData = await phoneRes.json();
          wabaId = phoneData?.whatsapp_business_account?.id;
          if (wabaId && config.senderMode !== "shared") {
            await admin.from("institutes").update({ waba_id: wabaId }).eq("id", inst.id);
          }
        }
      } catch (discErr) {
        console.warn("[WhatsApp Templates] WABA auto-discovery failed:", discErr);
      }
    }

    if (!wabaId) {
      return NextResponse.json({
        success: true,
        configured: true,
        provider: "meta",
        templates: defaultPortalTemplates,
      });
    }

    const metaRes = await fetch(
      `https://graph.facebook.com/${META_API_VERSION}/${wabaId}/message_templates?fields=name,status,category,language,components&limit=50`,
      {
        headers: { Authorization: `Bearer ${config.accessToken}` },
        next: { revalidate: 60 },
        signal: AbortSignal.timeout(5000),
      }
    );
    const metaData = await metaRes.json();

    if (!metaRes.ok) {
      return NextResponse.json({
        success: false,
        error: metaData?.error?.message || "Failed to query message templates",
      }, { status: metaRes.status || 500 });
    }

    return NextResponse.json({
      success: true,
      configured: true,
      provider: "meta",
      waba_id: wabaId,
      count: metaData.data?.length || 0,
      templates: (metaData.data || []).map((t) => ({
        name: t.name,
        status: t.status,
        category: t.category,
        language: t.language,
        id: t.id,
      })),
    });
  } catch (err) {
    await reportFailure("WhatsApp templates failed", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export const GET = guardRoute("WhatsApp templates (GET) failed", handleGET);
