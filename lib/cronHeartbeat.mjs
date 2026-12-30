import { sendTelegramAlert } from "./telegram.mjs";

const DAY_MS = 24 * 60 * 60 * 1000;
const STALE_AFTER_MS = 26 * 60 * 60 * 1000;

/**
 * A daily cron is only "hands off" if a missed run is noticed. Every cron writes
 * its own heartbeat; the prune cron reads the others and pages the operator when
 * one has not run for more than 26 hours.
 */
export async function markCronRun(admin, key) {
  try {
    await admin.from("cron_runs").upsert(
      { key, last_run_at: new Date().toISOString() },
      { onConflict: "key" }
    );
  } catch {
    // The heartbeat table is additive; a missing table must not fail the job.
  }
}

export async function checkStaleCrons(admin, keys) {
  let rows = [];
  try {
    const { data, error } = await admin.from("cron_runs").select("key, last_run_at, alerted_at").in("key", keys);
    if (error || !Array.isArray(data)) return { checked: false };
    rows = data || [];
  } catch {
    return { checked: false };
  }

  const byKey = new Map(rows.map((row) => [row.key, row]));
  const now = Date.now();
  const stale = [];
  const missed = [];

  for (const key of keys) {
    const row = byKey.get(key);
    const lastRun = row?.last_run_at ? new Date(row.last_run_at).getTime() : 0;
    const age = now - lastRun;

    if (age <= (key === "dispatch" ? 5*60*1000 : STALE_AFTER_MS)) continue;
    missed.push(key);

    // Only page once per missed run, not every day for the same outage.
    const alertedAt = row?.alerted_at ? new Date(row.alerted_at).getTime() : 0;
    if (alertedAt && alertedAt >= lastRun) continue;

    stale.push({ key, lastRun, age });
  }

  if (stale.length === 0) return { checked: true, stale: missed };

  await sendTelegramAlert({
    severity: "error",
    title: "Scheduled job has not run",
    lines: stale.map((item) =>
      item.lastRun
        ? `${item.key}: last run ${Math.round(item.age / (60 * 60 * 1000))}h ago`
        : `${item.key}: no heartbeat recorded`
    ),
  });

  const nowIso = new Date().toISOString();
  try {
    await admin
      .from("cron_runs")
      .upsert(
        stale.map((item) => ({ key: item.key, last_run_at: new Date(item.lastRun || 0).toISOString(), alerted_at: nowIso })),
        { onConflict: "key" }
      );
  } catch {
    // Alert already sent; failing to stamp only risks a duplicate page.
  }

  return { checked: true, stale: missed };
}

export { STALE_AFTER_MS, DAY_MS };
