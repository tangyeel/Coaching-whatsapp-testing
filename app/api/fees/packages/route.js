import { createServerSupabase } from "@/lib/supabase/server";
import { getAuthContext, requireInstituteAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAudit } from "@/lib/audit";
import { trialWriteBlock, trialBlockResponse as trialResponse } from "@/lib/trial.mjs";
import { guardRoute } from "@/lib/monitor.mjs";
import { isPackagePeriod, packageAmountPaise } from "@/lib/feePackages.mjs";

async function handleGET(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });
  const forbidden = requireInstituteAdmin(auth, "Teachers cannot access fee packages");
  if (forbidden) return forbidden;

  const admin = createServerSupabase(request);
  const { data, error } = await admin
    .from("fee_packages")
    .select("*")
    .eq("institute_id", auth.instituteId)
    .order("is_active", { ascending: false })
    .order("amount_paise", { ascending: true });

  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ data: data || [] });
}

async function handleCreate(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });
  const forbidden = requireInstituteAdmin(auth, "Only institute admins can create fee packages");
  if (forbidden) return forbidden;
  if (!auth.isGlobalAdmin) {
    const block = trialWriteBlock(auth.institute);
    if (block) return trialResponse(block);
  }

  const body = await request.json().catch(() => ({}));
  const name = String(body.name || "").trim();
  const amount = packageAmountPaise(body.amount_paise ?? body.amount);
  const period = String(body.period || "monthly");

  if (!name) return Response.json({ error: "Package name is required" }, { status: 400 });
  if (!amount) return Response.json({ error: "Package amount must be greater than zero" }, { status: 400 });
  if (!isPackagePeriod(period)) return Response.json({ error: "Unknown package period" }, { status: 400 });

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("fee_packages")
    .insert({
      institute_id: auth.instituteId,
      name,
      amount_paise: amount,
      period,
      description: String(body.description || "").trim() || null,
      is_active: true,
    })
    .select()
    .single();

  if (error) return Response.json({ error: error.message }, { status: 500 });

  await logAudit({
    institute_id: auth.instituteId,
    actor_id: auth.user.id,
    actor_email: auth.user.email,
    action: "fee_package.created",
    entity_type: "fee_package",
    entity_id: data.id,
    entity_name: data.name,
    metadata: { amount_paise: amount, period },
  });

  return Response.json({ success: true, data });
}

async function handleUpdate(request) {
  const auth = await getAuthContext(request);
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });
  const forbidden = requireInstituteAdmin(auth, "Only institute admins can edit fee packages");
  if (forbidden) return forbidden;
  if (!auth.isGlobalAdmin) {
    const block = trialWriteBlock(auth.institute);
    if (block) return trialResponse(block);
  }

  const body = await request.json().catch(() => ({}));
  if (!body.id) return Response.json({ error: "Package id is required" }, { status: 400 });

  const updates = {};
  if (body.name !== undefined) {
    const name = String(body.name).trim();
    if (!name) return Response.json({ error: "Package name cannot be empty" }, { status: 400 });
    updates.name = name;
  }
  if (body.amount_paise !== undefined || body.amount !== undefined) {
    const amount = packageAmountPaise(body.amount_paise ?? body.amount);
    if (!amount) return Response.json({ error: "Package amount must be greater than zero" }, { status: 400 });
    updates.amount_paise = amount;
  }
  if (body.period !== undefined) {
    if (!isPackagePeriod(body.period)) {
      return Response.json({ error: "Unknown package period" }, { status: 400 });
    }
    updates.period = String(body.period);
  }
  if (body.description !== undefined) {
    updates.description = String(body.description || "").trim() || null;
  }
  if (body.is_active !== undefined) updates.is_active = Boolean(body.is_active);

  if (Object.keys(updates).length === 0) {
    return Response.json({ error: "Nothing to update" }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("fee_packages")
    .update(updates)
    .eq("id", body.id)
    .eq("institute_id", auth.instituteId)
    .select()
    .single();

  if (error) return Response.json({ error: error.message }, { status: 500 });

  await logAudit({
    institute_id: auth.instituteId,
    actor_id: auth.user.id,
    actor_email: auth.user.email,
    action: updates.is_active === false ? "fee_package.deactivated" : "fee_package.updated",
    entity_type: "fee_package",
    entity_id: data.id,
    entity_name: data.name,
    metadata: updates,
  });

  return Response.json({ success: true, data });
}

export const GET = guardRoute("Fee packages (GET) failed", handleGET);
export const POST = guardRoute("Fee package creation failed", handleCreate);
export const PATCH = guardRoute("Fee package update failed", handleUpdate);
