import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { guardRoute } from "@/lib/monitor.mjs";
import { normalizeAdminPhone } from "@/lib/adminWhatsApp.mjs";

export const dynamic = "force-dynamic";

async function requireGlobalAdmin(request) {
  const auth = await getAuthContext(request);
  if (auth.error) {
    return {
      response: NextResponse.json({ success: false, error: auth.error }, { status: auth.status }),
    };
  }
  if (!auth.isGlobalAdmin) {
    return {
      response: NextResponse.json(
        { success: false, error: "Forbidden: Global Admin only" },
        { status: 403 }
      ),
    };
  }
  return { auth };
}

async function handleGET(request) {
  try {
    const check = await requireGlobalAdmin(request);
    if (check.response) return check.response;

    const admin = createAdminClient();
    const { data, error } = await admin
      .from("admin_whatsapp_numbers")
      .select("id, phone, label, is_active, created_at")
      .order("created_at", { ascending: false });

    if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    return NextResponse.json({ success: true, numbers: data || [] });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

async function handlePOST(request) {
  try {
    const check = await requireGlobalAdmin(request);
    if (check.response) return check.response;

    const body = await request.json().catch(() => ({}));
    const phone = normalizeAdminPhone(body.phone);
    if (!phone) {
      return NextResponse.json(
        { success: false, error: "Enter a valid phone number with at least 10 digits." },
        { status: 400 }
      );
    }

    const label = String(body.label || "").trim().slice(0, 80) || null;
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("admin_whatsapp_numbers")
      .insert({
        phone,
        label,
        is_active: true,
        created_by: check.auth.user?.id || null,
      })
      .select("id, phone, label, is_active, created_at")
      .single();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json(
          { success: false, error: "This number is already on the verified list." },
          { status: 409 }
        );
      }
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, number: data }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

async function handleDELETE(request) {
  try {
    const check = await requireGlobalAdmin(request);
    if (check.response) return check.response;

    const { searchParams } = new URL(request.url);
    let id = searchParams.get("id");
    if (!id) {
      const body = await request.json().catch(() => ({}));
      id = body.id || null;
    }
    if (!id) {
      return NextResponse.json({ success: false, error: "Missing number id." }, { status: 400 });
    }

    const admin = createAdminClient();
    const { error } = await admin.from("admin_whatsapp_numbers").delete().eq("id", id);
    if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export const GET = guardRoute("Admin WhatsApp numbers (GET) failed", handleGET);
export const POST = guardRoute("Admin WhatsApp numbers (POST) failed", handlePOST);
export const DELETE = guardRoute("Admin WhatsApp numbers (DELETE) failed", handleDELETE);
