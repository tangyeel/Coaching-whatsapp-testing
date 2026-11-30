import { checkRateLimit, getClientIp } from "@/lib/rateLimit.mjs";
import { reportFailure } from "@/lib/monitor.mjs";

/**
 * The client error boundary posts here so a render crash reaches the operator
 * even though the failure happened in the browser. Public by necessity, so it
 * is rate limited and only ever forwards a short message and a path.
 */
export async function POST(request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`monitor:client-error:${ip}`, 10, 60 * 60 * 1000);
  if (!limit.allowed) {
    return Response.json({ ok: false }, { status: 429 });
  }

  const body = await request.json().catch(() => ({}));
  const message = String(body.message || "Unknown client error").slice(0, 400);
  const path = String(body.path || "").slice(0, 200);
  const digest = body.digest ? String(body.digest).slice(0, 100) : null;

  await reportFailure("Client render error", new Error(message), {
    severity: "warning",
    detail: [path && `Page: ${path}`, digest && `Digest: ${digest}`].filter(Boolean).join(" · "),
  });

  return Response.json({ ok: true });
}
