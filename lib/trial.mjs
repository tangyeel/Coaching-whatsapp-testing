// Trial lifecycle. Trials are granted manually by the operator (`trial_ends_at`
// is set from the admin quota panel); signup never starts one automatically.
// Institutes without a date are simply not on a trial.

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * A date-only trial end means the last moment of that day in IST, so a trial
 * set to 2026-12-30 stays live through 30 December instead of expiring at
 * 05:30 IST that morning. Timestamps are passed through unchanged.
 */
export function trialEndTimestamp(value) {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (!text) return null;
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? `${text}T23:59:59.999+05:30` : text;
}

export function computeTrialState(institute, now = new Date()) {
  if (!institute || !institute.trial_ends_at) {
    return { isTrial: false, expired: false, daysLeft: null, endsOn: null };
  }

  const end = new Date(institute.trial_ends_at);
  if (Number.isNaN(end.getTime())) {
    return { isTrial: false, expired: false, daysLeft: null, endsOn: null };
  }

  const msLeft = end.getTime() - now.getTime();
  return {
    isTrial: true,
    expired: msLeft <= 0,
    daysLeft: Math.max(0, Math.ceil(msLeft / DAY_MS)),
    endsOn: end.toISOString().slice(0, 10),
  };
}

/**
 * Returns a blocking error object when the trial has ended, otherwise null.
 * Used by write endpoints so an ended trial becomes read-only instead of
 * silently succeeding.
 */
/**
 * The one response shape for a write blocked by the trial. Every route used to
 * carry its own copy, which is how two shapes drift apart.
 */
export function trialBlockResponse(block) {
  return Response.json(
    { success: false, code: block.code, error: block.error, trial: block.trial },
    { status: block.status }
  );
}

export function trialWriteBlock(institute, now = new Date()) {
  const state = computeTrialState(institute, now);
  if (!state.expired) return null;
  return {
    code: "TRIAL_EXPIRED",
    status: 402,
    trial: state,
    error: `Your trial ended on ${state.endsOn}. Upgrade your plan to add students or send WhatsApp alerts.`,
  };
}
