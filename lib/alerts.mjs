import { sendEmail } from "@/lib/email";
import { logAudit } from "@/lib/audit";
import { sendTelegramAlert } from "@/lib/telegram.mjs";

/**
 * Records a provider failure, low-quota warning, or client limit request in
 * `provider_alerts` (falling back cleanly to `audit_logs` if SQL migration is pending).
 */
export async function recordProviderAlert(
  admin,
  {
    instituteId,
    provider = "gupshup",
    alertType,
    severity = "warning",
    recipientPhone = null,
    templateName = null,
    errorCode = null,
    message,
    metadata = {},
  }
) {
  // Page the operator immediately; the database row is the paper trail.
  await sendTelegramAlert({
    severity,
    title: `Platform alert: ${alertType || "provider"}`,
    lines: [
      message,
      instituteId ? `Institute: ${instituteId}` : null,
      templateName ? `Template: ${templateName}` : null,
      errorCode ? `Code: ${errorCode}` : null,
    ].filter(Boolean),
  });

  try {
    const { error } = await admin.from("provider_alerts").insert({
      institute_id: instituteId || null,
      provider,
      alert_type: alertType,
      severity,
      recipient_phone: recipientPhone,
      template_name: templateName,
      error_code: errorCode ? String(errorCode) : null,
      message,
      metadata,
      resolved: false,
    });

    if (!error) return true;
  } catch (err) {
    console.warn("[Provider Alerts] Insert failed, logging audit fallback:", err.message);
  }

  await logAudit({
    institute_id: instituteId || null,
    actor_email: "system@alerts",
    action: `alert.${alertType}`,
    entity_type: "provider_alert",
    entity_name: templateName || provider,
    metadata: { severity, recipientPhone, errorCode, message, ...metadata },
  });
  return false;
}

/**
 * Evaluates post-dispatch quota thresholds (80% warning & 100% exhaustion),
 * deduplicated per cycle via institute timestamps, and alerts the operator.
 */
export async function evaluateAndTriggerQuotaAlerts(
  admin,
  instituteId,
  { usedAfter, limit }
) {
  if (!instituteId || !limit || limit <= 0) return;

  const pct = (Number(usedAfter) / Number(limit)) * 100;
  if (pct < 80) return;

  const { data: inst } = await admin
    .from("institutes")
    .select(
      "id, name, whatsapp_provider, contact_email, contact_person, low_quota_alert_sent_at, exhausted_quota_alert_sent_at"
    )
    .eq("id", instituteId)
    .single();

  if (!inst) return;

  const nowIso = new Date().toISOString();
  const remaining = Math.max(0, limit - usedAfter);
  const operatorEmail = process.env.GLOBAL_ADMIN_EMAIL;

  // 100% Exhausted alert
  if (pct >= 100 && !inst.exhausted_quota_alert_sent_at) {
    const msg = `${inst.name} has reached 100% of its yearly WhatsApp credit allowance (${usedAfter}/${limit} credits). Outbound dispatches are paused until limit is raised or the cycle renews.`;

    await admin
      .from("institutes")
      .update({
        exhausted_quota_alert_sent_at: nowIso,
        low_quota_alert_sent_at: inst.low_quota_alert_sent_at || nowIso,
      })
      .eq("id", instituteId);

    await recordProviderAlert(admin, {
      instituteId,
      provider: inst.whatsapp_provider || "gupshup",
      alertType: "quota_exhausted",
      severity: "critical",
      message: msg,
      metadata: { used: usedAfter, limit, remaining: 0 },
    });

    if (operatorEmail) {
      await sendEmail({
        to: operatorEmail,
        subject: `[Action Needed] Quota Exhausted: ${inst.name} (${usedAfter}/${limit})`,
        html: `<p>${msg}</p><p>Raise their custom credit limit in <strong>/admin</strong> to resume sending.</p>`,
      });
    }
    return;
  }

  // 80% Low-quota warning
  if (pct >= 80 && pct < 100 && !inst.low_quota_alert_sent_at) {
    const roundedPct = Math.round(pct);
    const msg = `${inst.name} has used ${roundedPct}% of its yearly WhatsApp credit allowance (${usedAfter}/${limit}, ${remaining} credits left).`;

    await admin
      .from("institutes")
      .update({ low_quota_alert_sent_at: nowIso })
      .eq("id", instituteId);

    await recordProviderAlert(admin, {
      instituteId,
      provider: inst.whatsapp_provider || "gupshup",
      alertType: "low_quota",
      severity: "warning",
      message: msg,
      metadata: { used: usedAfter, limit, remaining, pct: roundedPct },
    });

    if (operatorEmail) {
      await sendEmail({
        to: operatorEmail,
        subject: `[Low Quota ${roundedPct}%] ${inst.name} - ${remaining} credits left`,
        html: `<p>${msg}</p><p>Consider contacting ${inst.contact_person || "the institute"} or adjusting their allowance in <strong>/admin</strong>.</p>`,
      });
    }
  }
}

/**
 * Recalculates alert flags & auto-resolves stale quota alerts whenever the
 * Super Admin raises limit, adjusts usage, or renews a cycle.
 */
export async function syncAlertsAfterQuotaChange(admin, instituteId, { used, limit }) {
  if (!instituteId) return;

  const updates = {};
  const typesToResolve = [];

  if (limit > 0 && used < limit) {
    updates.exhausted_quota_alert_sent_at = null;
    typesToResolve.push("quota_exhausted", "quota_request");
  }
  if (limit > 0 && used / limit < 0.8) {
    updates.low_quota_alert_sent_at = null;
    typesToResolve.push("low_quota");
  }

  if (Object.keys(updates).length > 0) {
    await admin.from("institutes").update(updates).eq("id", instituteId);
  }

  if (typesToResolve.length > 0) {
    try {
      await admin
        .from("provider_alerts")
        .update({ resolved: true, resolved_at: new Date().toISOString() })
        .eq("institute_id", instituteId)
        .eq("resolved", false)
        .in("alert_type", typesToResolve);
    } catch {
      // Ignore if provider_alerts migration hasn't been applied yet
    }
  }
}
