import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAudit } from "@/lib/audit";
import { normalizePhone } from "@/lib/utils";
import { checkDurableRateLimit, getClientIp, tooManyRequests } from "@/lib/rateLimit.mjs";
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
      website,
    } = body;

    // Silent honeypot trap for automated form bots.
    if (website && String(website).trim().length > 0) {
      return NextResponse.json({
        success: true,
        message: "Admission application received!",
      });
    }

    if (!institute_id || !student_name?.trim() || !parent_name?.trim() || !parent_phone?.trim()) {
      return NextResponse.json(
        { success: false, error: "Please fill in all mandatory applicant details." },
        { status: 400 }
      );
    }

    const admin = createAdminClient();
    const ip = getClientIp(request);
    const ipLimit = await checkDurableRateLimit(admin, `admit:ip:${ip}`, 12, 10 * 60 * 1000);
    if (!ipLimit.allowed) {
      return tooManyRequests(
        ipLimit.resetInMs,
        "Several admission forms were just submitted from this connection. Please wait a few minutes or call the institute desk directly."
      );
    }

    const phoneDigits = normalizePhone(parent_phone);
    if (phoneDigits) {
      const phoneLimit = await checkDurableRateLimit(
        admin,
        `admit:phone:${phoneDigits}`,
        3,
        60 * 60 * 1000
      );
      if (!phoneLimit.allowed) {
        return tooManyRequests(
          phoneLimit.resetInMs,
          "This phone number has already submitted admission forms recently. The institute desk will call you soon."
        );
      }
    }

    const { data: institute, error: instErr } = await admin
      .from("institutes")
      .select("id, name, is_active")
      .eq("id", institute_id)
      .single();

    if (instErr || !institute || institute.is_active === false) {
      return NextResponse.json({ success: false, error: "Institute not found" }, { status: 404 });
    }

    if (!phoneDigits) return NextResponse.json({error:"Invalid phone number"},{status:400});
    if (batch_id) {
      const {data:batch} = await admin.from("batches").select("id").eq("id",batch_id)
        .eq("institute_id",institute.id).eq("is_active",true).is("deleted_at",null).maybeSingle();
      if (!batch) return NextResponse.json({error:"Invalid batch"},{status:400});
    }
    const { data: lead, error: insertErr } = await admin
      .from("admissions")
      .insert({
        institute_id: institute.id,
        student_name: clipped(student_name, FIELD_LIMITS.short),
        student_dob: student_dob || null,
        parent_name: clipped(parent_name, FIELD_LIMITS.short),
        parent_phone: phoneDigits,
        parent_email: clipped(parent_email, FIELD_LIMITS.short),
        address: clipped(address, FIELD_LIMITS.long),
        batch_id: batch_id || null,
        notes: clipped(notes, FIELD_LIMITS.long),
        status: "pending",
      })
      .select()
      .single();

    if (insertErr) {
      await reportFailure("Admissions DB insert failed", new Error(insertErr.message), {
        severity: "warning",
      });
      return NextResponse.json(
        { success: false, error: "Could not save your admission form right now. Please try again." },
        { status: 500 }
      );
    }

    await logAudit({
      institute_id: institute.id,
      actor_email: "parent_applicant",
      action: "admission.submitted",
      entity_type: "admission",
      entity_id: lead?.id || null,
      entity_name: clipped(student_name, FIELD_LIMITS.short),
      metadata: { parent_phone: clipped(parent_phone, 20), batch_id },
    });

    return NextResponse.json({
      success: true,
      message: `Admission application received! ${institute.name} administration will contact you shortly.`,
      lead_id: lead?.id || null,
    });
  } catch (err) {
    await reportFailure("Admit failed", err);
    return NextResponse.json({ success: false, error: "Failed to submit admission form." }, { status: 500 });
  }
}

export const POST = guardRoute("Admit (POST) failed", handlePOST);
