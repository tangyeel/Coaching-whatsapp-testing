import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  dispatchWithRetry,
  formatTemplateParameters,
  resolveProviderConfig,
  WHATSAPP_BATCH_SIZE,
  WHATSAPP_CHUNK_DELAY_MS,
  sleep,
} from "@/lib/whatsapp";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  checkQuotaEligibility,
  reserveMessageQuota,
  releaseMessageQuota,
} from "@/lib/quota.mjs";
import { recordProviderAlert, evaluateAndTriggerQuotaAlerts } from "@/lib/alerts.mjs";

export const dynamic = "force-dynamic";

const CRON_TIME_BUDGET_MS = 7500;

export async function GET(request) {
  const startedAt = Date.now();
  try {
    const cronSecret = process.env.CRON_SECRET;
    const authHeader = request.headers.get("authorization");
    const { searchParams } = new URL(request.url);
    const keyParam = searchParams.get("key");

    if (cronSecret) {
      const isAuthorized =
        authHeader === `Bearer ${cronSecret}` || keyParam === cronSecret;
      if (!isAuthorized) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
    }

    const admin = createAdminClient();
    const today = new Date();
    const todayStr = today.toISOString().split("T")[0];

    const dPlus7 = new Date(today);
    dPlus7.setDate(today.getDate() + 7);
    const dPlus7Str = dPlus7.toISOString().split("T")[0];

    const dPlus2 = new Date(today);
    dPlus2.setDate(today.getDate() + 2);
    const dPlus2Str = dPlus2.toISOString().split("T")[0];

    const { data: institutes, error: instErr } = await admin
      .from("institutes")
      .select("*, plan_defaults(*)")
      .eq("fee_reminder_autopilot", true)
      .eq("is_active", true);

    if (instErr) throw instErr;

    let totalDispatched = 0;
    let totalSkippedQuota = 0;
    let stoppedEarly = false;
    const instituteLogs = [];

    for (const inst of institutes || []) {
      if (Date.now() - startedAt > CRON_TIME_BUDGET_MS) {
        stoppedEarly = true;
        break;
      }

      const providerConfig = resolveProviderConfig(inst);
      if (!providerConfig.configured) continue;

      const statusCheck = checkQuotaEligibility(inst, 1, 1, today);
      if (!statusCheck.allowed) {
        instituteLogs.push({
          institute: inst.name,
          sent: 0,
          skippedQuota: 0,
          reason: statusCheck.code,
        });
        continue;
      }

      const { data: invoices, error: invErr } = await admin
        .from("fee_invoices")
        .select("*, student:students(*)")
        .eq("institute_id", inst.id)
        .in("status", ["unpaid", "partial"])
        .or(`due_date.eq.${dPlus7Str},due_date.eq.${dPlus2Str},due_date.eq.${todayStr}`);

      if (invErr || !invoices || invoices.length === 0) continue;

      let instSent = 0;
      let instSkipped = 0;
      let lastUsed = statusCheck.used;

      const dueJobs = [];
      for (const inv of invoices) {
        if (!inv.student || !inv.student.guardian_phone) continue;

        let reminderType = null;
        if (inv.due_date === dPlus7Str && !inv.reminder_7d_sent) {
          reminderType = "7d";
        } else if (inv.due_date === dPlus2Str && !inv.reminder_2d_sent) {
          reminderType = "2d";
        } else if (inv.due_date === todayStr && !inv.reminder_due_sent) {
          reminderType = "due";
        }

        if (!reminderType) continue;

        if (dueJobs.length >= statusCheck.remaining) {
          totalSkippedQuota++;
          instSkipped++;
          continue;
        }

        dueJobs.push({ inv, reminderType });
      }

      for (let i = 0; i < dueJobs.length; i += WHATSAPP_BATCH_SIZE) {
        if (Date.now() - startedAt > CRON_TIME_BUDGET_MS) {
          stoppedEarly = true;
          break;
        }

        const batch = dueJobs.slice(i, i + WHATSAPP_BATCH_SIZE);
        let reservation = await reserveMessageQuota(admin, inst.id, batch.length, {
          totalRequired: batch.length,
        });

        if (!reservation.allowed) {
          const fitCount = Math.max(0, reservation.remaining || 0);
          if (fitCount === 0) {
            const unattempted = dueJobs.length - i;
            totalSkippedQuota += unattempted;
            instSkipped += unattempted;
            break;
          }
          const trimmedBatch = batch.slice(0, fitCount);
          reservation = await reserveMessageQuota(admin, inst.id, trimmedBatch.length, {
            totalRequired: trimmedBatch.length,
          });
          if (!reservation.allowed) {
            totalSkippedQuota += dueJobs.length - i;
            instSkipped += dueJobs.length - i;
            break;
          }
          totalSkippedQuota += batch.length - trimmedBatch.length;
          instSkipped += batch.length - trimmedBatch.length;
          batch.length = 0;
          batch.push(...trimmedBatch);
        }

        lastUsed = reservation.usedAfter;
        let batchFailed = 0;
        let firstFailMsg = null;

        await Promise.allSettled(
          batch.map(async ({ inv, reminderType }) => {
            const balancePaise = Number(inv.amount_due) - Number(inv.amount_paid);
            const parentName = inv.student.guardian_name || inv.student.full_name || "Parent/Guardian";

            const params = formatTemplateParameters(
              "fee_reminder",
              {
                guardian_name: parentName,
                student_name: inv.student.full_name,
                invoice_no: inv.invoice_no,
                amount_due: formatCurrency(balancePaise),
                due_date: formatDate(inv.due_date),
              },
              inst.name || "School Portal"
            );

            try {
              await dispatchWithRetry({
                ...providerConfig,
                recipientPhone: inv.student.guardian_phone,
                templateName: "fee_reminder",
                parameters: params,
              });

              const updateField =
                reminderType === "7d" ? { reminder_7d_sent: true } :
                reminderType === "2d" ? { reminder_2d_sent: true } :
                { reminder_due_sent: true };

              await admin.from("fee_invoices").update(updateField).eq("id", inv.id);

              instSent++;
              totalDispatched++;
            } catch (err) {
              batchFailed++;
              if (!firstFailMsg) firstFailMsg = err.message;
              console.error(`[Autopilot] Failed reminder for ${inv.invoice_no}:`, err.message);
            }
          })
        );

        if (batchFailed > 0) {
          const released = await releaseMessageQuota(admin, inst.id, batchFailed);
          if (released !== null && released !== undefined) lastUsed = released;
          if (firstFailMsg) {
            await recordProviderAlert(admin, {
              instituteId: inst.id,
              provider: providerConfig.provider,
              alertType: "api_error",
              severity: "warning",
              templateName: "fee_reminder",
              message: `${inst.name}: Fee autopilot failed ${batchFailed} reminder(s) — ${firstFailMsg}`,
            });
          }
        }

        if (i + WHATSAPP_BATCH_SIZE < dueJobs.length && Date.now() - startedAt <= CRON_TIME_BUDGET_MS) {
          await sleep(WHATSAPP_CHUNK_DELAY_MS);
        }
      }

      if (instSent > 0) {
        await evaluateAndTriggerQuotaAlerts(admin, inst.id, {
          usedAfter: lastUsed,
          limit: statusCheck.limit,
        });
      }

      instituteLogs.push({
        institute: inst.name,
        sent: instSent,
        skippedQuota: instSkipped,
      });
    }

    return NextResponse.json({
      success: true,
      partial: stoppedEarly,
      timestamp: new Date().toISOString(),
      totalDispatched,
      totalSkippedQuota,
      institutes: instituteLogs,
    });
  } catch (err) {
    console.error("[Cron Fee Reminders] Error:", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
