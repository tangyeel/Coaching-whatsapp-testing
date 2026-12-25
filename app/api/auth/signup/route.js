import { NextResponse } from "next/server";
import { guardRoute } from "@/lib/monitor.mjs";

export const dynamic = "force-dynamic";

/**
 * Self-serve workspace provisioning is disabled.
 * Institutes request onboarding via /api/demo-requests and are provisioned
 * by the platform operator after verification.
 */
async function handlePOST() {
  return NextResponse.json(
    {
      success: false,
      code: "SELF_SIGNUP_DISABLED",
      error:
        "Self-serve account creation is disabled. Please submit an onboarding inquiry and our team will set up your workspace.",
    },
    { status: 410 }
  );
}

export const POST = guardRoute("Auth signup (POST) failed", handlePOST);
