// Who a WhatsApp message appears to come from.
//
// Two product options, one per institute row:
//
//   shared  CoachingPulse. One verified number, one Meta app, credentials in the
//           server environment. This is the default: an institute can be
//           onboarded and messaging the same day with no Meta setup.
//   custom  The institute's own number and display name, delivered through its
//           own Gupshup app (or, for older rows, its own Meta Cloud API token).
//
// Kept as pure functions with no imports so the send path, the webhook and the
// tests can all use it without a Next alias or a Supabase client.

export const SENDER_MODES = ["shared", "custom"];
export const DEFAULT_SENDER_MODE = "shared";
export const SHARED_SENDER_FALLBACK_LABEL =
  process.env.NEXT_PUBLIC_PRODUCT_NAME || "CoachingPulse";

export function normalizeSenderMode(value) {
  const mode = String(value || "")
    .trim()
    .toLowerCase();
  return SENDER_MODES.includes(mode) ? mode : null;
}

/**
 * The mode for an institute, including rows written before the column existed.
 * A dedicated Gupshup app or a per-institute token means the institute was
 * already sending under its own name, so those stay custom. Everything else
 * falls back to the shared CoachingPulse number.
 */
export function inferSenderMode(institute) {
  const explicit = normalizeSenderMode(institute?.whatsapp_sender_mode);
  if (explicit) return explicit;

  const hasGupshup = Boolean(institute?.gupshup_api_key && institute?.gupshup_app_name);
  const hasOwnMeta = Boolean(institute?.whatsapp_token && institute?.phone_number_id);
  return hasGupshup || hasOwnMeta ? "custom" : DEFAULT_SENDER_MODE;
}

export function resolveSenderMode(institute, override) {
  return normalizeSenderMode(override) || inferSenderMode(institute);
}

/**
 * The name a parent sees, for admin surfaces and toasts.
 */
export function senderLabelFor(mode, institute, sharedLabel) {
  if (mode === "shared") return sharedLabel || SHARED_SENDER_FALLBACK_LABEL;
  return institute?.name ? String(institute.name) : "Institute number";
}

/**
 * Resolves everything the dispatcher needs.
 *
 * `shared` is the environment credential set, passed in so this stays pure:
 *   { accessToken, phoneNumberId, label }
 *
 * A shared institute never falls back to its own (empty) credentials, and a
 * custom institute never falls back to the shared number. Sending a school's
 * fee reminder from the platform name would be worse than a clear error.
 */
export function resolveSenderConfig({ institute = null, overrides = {}, shared = null } = {}) {
  const mode = resolveSenderMode(institute, overrides.senderMode);
  const sharedLabel = shared?.label || SHARED_SENDER_FALLBACK_LABEL;

  if (mode === "shared") {
    const accessToken = String(overrides.accessToken || shared?.accessToken || "").trim();
    const phoneNumberId = String(overrides.phoneNumberId || shared?.phoneNumberId || "").trim();

    if (!accessToken || !phoneNumberId) {
      return {
        configured: false,
        senderMode: "shared",
        provider: "meta",
        senderLabel: sharedLabel,
        reason: "shared_not_configured",
      };
    }

    return {
      configured: true,
      senderMode: "shared",
      provider: "meta",
      senderLabel: sharedLabel,
      accessToken,
      phoneNumberId,
    };
  }

  const gupshupApiKey = String(overrides.gupshupApiKey || institute?.gupshup_api_key || "").trim();
  const gupshupAppName = String(overrides.gupshupAppName || institute?.gupshup_app_name || "").trim();
  const gupshupSource = String(
    overrides.gupshupSource ||
      institute?.gupshup_source_number ||
      institute?.phone_number_id ||
      ""
  ).trim();
  const gupshupAppId = String(overrides.gupshupAppId || institute?.gupshup_app_id || "").trim();
  const gupshupReady = Boolean(gupshupApiKey && gupshupAppName && gupshupSource);

  const metaToken = String(overrides.accessToken || institute?.whatsapp_token || "").trim();
  const metaPhoneId = String(overrides.phoneNumberId || institute?.phone_number_id || "").trim();
  const metaReady = Boolean(metaToken && metaPhoneId);

  const gupshupConfig = {
    configured: true,
    senderMode: "custom",
    provider: "gupshup",
    senderLabel: senderLabelFor("custom", institute, sharedLabel),
    apiKey: gupshupApiKey,
    appName: gupshupAppName,
    appId: gupshupAppId,
    sourceNumber: gupshupSource,
  };

  const metaConfig = {
    configured: true,
    senderMode: "custom",
    provider: "meta",
    senderLabel: senderLabelFor("custom", institute, sharedLabel),
    accessToken: metaToken,
    phoneNumberId: metaPhoneId,
  };

  // Respect an explicit legacy choice when both credential sets exist.
  if (institute?.whatsapp_provider === "meta" && metaReady) return metaConfig;
  if (gupshupReady) return gupshupConfig;
  if (metaReady) return metaConfig;

  return {
    configured: false,
    senderMode: "custom",
    provider: institute?.whatsapp_provider === "meta" ? "meta" : "gupshup",
    senderLabel: senderLabelFor("custom", institute, sharedLabel),
    reason: "custom_not_configured",
  };
}

/**
 * Last ten digits, the only part of an Indian mobile number that is stable
 * across the +91, leading zero and spaced formats parents are stored in.
 */
export function last10Digits(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : "";
}
