// Server-side safety net for the failures no route handler sees.
//
// Route and cron errors are already reported by `guardRoute` in lib/monitor.mjs.
// What escapes that net is a promise nobody awaited: a fire-and-forget dispatch,
// a background alert, a timer. Node swallows those silently, so the process
// keeps running while a feature is quietly broken. This hook turns them into a
// Telegram page.
//
// Reporting is best effort. A monitoring failure must never become a second
// failure, so nothing here throws and nothing waits on the network for the
// request that triggered it.

import { reportFailure } from "./lib/monitor.mjs";

export async function register() {
  if (typeof process === "undefined" || typeof process.on !== "function") return;

  process.on("unhandledRejection", (reason) => {
    reportFailure("Unhandled promise rejection", reason).catch(() => {});
  });
}
