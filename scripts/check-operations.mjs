import { pathToFileURL } from "node:url";

export function checkHealth(status, body) {
  if ([401,403].includes(status)) throw new Error("Health authorization failed");
  if (status === 503) throw new Error("Cron heartbeat stale or unavailable, or configuration missing");
  if (status !== 200) throw new Error("Health endpoint returned HTTP " + status);
  if (body?.ok !== true || body.status !== "healthy" ||
      !Array.isArray(body.staleCrons) || body.staleCrons.length) {
    throw new Error("Unexpected health response");
  }
}

export function checkFreshness(items, hours, now = Date.now()) {
  if (!items.some(item => !item.expired && Date.parse(item.created_at) >= now - hours * 3600000)) {
    throw new Error("No recent successful result within " + hours + " hours");
  }
}

async function main() {
  const { APP_URL, CRON_SECRET, GH_TOKEN, GITHUB_REPOSITORY } = process.env;
  const mode = process.argv[2];
  if (mode === "ping") {
    if (!/^https:\/\/[a-z0-9.-]+\/?$/i.test(APP_URL || "")) throw new Error("Set APP_URL to the verified HTTPS origin");
    if (!CRON_SECRET) throw new Error("Missing CRON_SECRET");
    const res = await fetch(new URL("/api/ping", APP_URL), {
      headers: { Authorization: "Bearer " + CRON_SECRET }, redirect: "error", signal: AbortSignal.timeout(25000)
    });
    checkHealth(res.status, await res.json().catch(() => null));
    return;
  }
  if (!GH_TOKEN || !GITHUB_REPOSITORY) throw new Error("Missing Actions read credentials");
  for (const [workflow, hours] of [["backup.yml",30],["health-monitor.yml",12]]) {
    const base = "https://api.github.com/repos/" + GITHUB_REPOSITORY + "/actions/";
    const read = async path => {
      const res = await fetch(base + path, {
        headers: { Authorization: "Bearer " + GH_TOKEN }, signal: AbortSignal.timeout(15000)
      });
      if (!res.ok) throw new Error("Cannot read " + workflow + " status, HTTP " + res.status);
      return res.json();
    };
    const runs = await read("workflows/" + workflow + "/runs?branch=main&status=success&per_page=1");
    const latest = runs.workflow_runs[0];
    try {
      checkFreshness(runs.workflow_runs, hours);
      if (workflow === "backup.yml") {
        const { artifacts } = await read("runs/" + latest.id + "/artifacts");
        checkFreshness(artifacts.filter(a => /^supabase-backup-.*\.dump\.gpg$/.test(a.name) && a.size_in_bytes > 0), hours);
      }
    } catch (err) {
      throw new Error(workflow + " " + err.message);
    }
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(err => {
    console.error("::error::" + (err.cause?.code || err.message));
    process.exitCode = 1;
  });
}
