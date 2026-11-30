// One place that turns a failure into a log line, a Telegram alert, and a
// safe client response. Route handlers call reportFailure from an existing
// catch, or wrap their handler with the exported guard.

import { sendTelegramAlert } from "./telegram.mjs";

function requestPath(request) {
  if (!request?.url) return null;
  try {
    return new URL(request.url).pathname;
  } catch {
    return String(request.url).slice(0, 200);
  }
}

export async function reportFailure(scope, error, meta = {}) {
  const err = error instanceof Error ? error : new Error(String(error ?? "Unknown error"));
  console.error(`[${scope}]`, err);

  const stack = String(err.stack || err.message || "")
    .split("\n")
    .slice(0, 7)
    .join("\n");
  const method = meta.method || null;
  const path = meta.path || requestPath(meta.request) || null;

  return sendTelegramAlert({
    severity: meta.severity || "error",
    title: scope,
    lines: [
      meta.detail,
      method || path ? `${method || "REQUEST"} ${path || ""}`.trim() : null,
      meta.institute ? `Institute: ${meta.institute}` : null,
      `Error: ${err.message}`,
    ].filter(Boolean),
    code: stack,
  });
}

/** Reports the failure and answers with a calm, generic 500. */
export async function failureResponse(scope, error, request, meta = {}) {
  await reportFailure(scope, error, { method: request?.method, request, ...meta });
  return Response.json(
    {
      success: false,
      error: "Something went wrong on our side. The operator has been notified.",
    },
    { status: 500 }
  );
}

/** Wraps a route handler so an uncaught throw still pages the operator. */
export function guardRoute(scope, handler) {
  return async function guarded(request, context) {
    try {
      return await handler(request, context);
    } catch (error) {
      return failureResponse(scope, error, request);
    }
  };
}
