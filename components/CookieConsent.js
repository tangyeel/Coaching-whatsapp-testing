"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Cookie, ShieldCheck, X } from "lucide-react";
import useDialogKeys from "@/components/ui/useDialogKeys";
import ToggleSquash from "@/components/ui/ToggleSquash";

export const COOKIE_CONSENT_KEY = "helion_cookie_consent_v1";

export function readCookieConsent() {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(COOKIE_CONSENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.analytics !== "boolean") return null;
    return {
      essential: true,
      analytics: parsed.analytics,
      updatedAt: parsed.updatedAt || null,
    };
  } catch {
    return null;
  }
}

function saveCookieConsent(analytics) {
  const detail = {
    essential: true,
    analytics: Boolean(analytics),
    updatedAt: new Date().toISOString(),
  };
  try {
    window.localStorage.setItem(COOKIE_CONSENT_KEY, JSON.stringify(detail));
  } catch {
    // Ignore storage errors (private mode / blocked storage)
  }
  window.dispatchEvent(new CustomEvent("cookie-consent-updated", { detail }));
  return detail;
}

export default function CookieConsent() {
  const [hydrated, setHydrated] = useState(false);
  const [showBanner, setShowBanner] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [analyticsDraft, setAnalyticsDraft] = useState(false);

  useDialogKeys(settingsOpen, () => setSettingsOpen(false));

  useEffect(() => {
    setHydrated(true);
    const existing = readCookieConsent();
    if (!existing) {
      setShowBanner(true);
      setAnalyticsDraft(false);
    } else {
      setAnalyticsDraft(existing.analytics);
    }

    const handleOpenSettings = () => {
      const current = readCookieConsent();
      setAnalyticsDraft(Boolean(current?.analytics));
      setSettingsOpen(true);
    };

    window.addEventListener("open-cookie-settings", handleOpenSettings);
    return () => window.removeEventListener("open-cookie-settings", handleOpenSettings);
  }, []);

  if (!hydrated) return null;

  function acceptAll() {
    saveCookieConsent(true);
    setAnalyticsDraft(true);
    setShowBanner(false);
    setSettingsOpen(false);
  }

  function essentialOnly() {
    saveCookieConsent(false);
    setAnalyticsDraft(false);
    setShowBanner(false);
    setSettingsOpen(false);
  }

  function savePreferences() {
    saveCookieConsent(analyticsDraft);
    setShowBanner(false);
    setSettingsOpen(false);
  }

  return (
    <>
      {showBanner && !settingsOpen && (
        <div
          role="region"
          aria-label="Cookie preferences"
          className="no-print fixed inset-x-3 bottom-3 z-[60] mx-auto max-w-4xl rounded-[12px] border border-light/15 bg-surface-1 p-4 shadow-modal sm:inset-x-6 sm:bottom-5 sm:p-5"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-accent/30 bg-accent-soft text-accent">
                <Cookie className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-light">Privacy &amp; Cookie Settings</p>
                <p className="mt-1 text-xs leading-relaxed text-light-muted">
                  We use essential cookies for sign-in sessions and security. Optional analytics
                  stay off unless you choose to enable them.{" "}
                  <Link
                    href="/privacy#section-5"
                    className="font-semibold text-light underline decoration-light/40 underline-offset-4 hover:text-accent"
                  >
                    Learn more
                  </Link>
                  .
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap lg:shrink-0">
              <button
                type="button"
                onClick={() => {
                  const current = readCookieConsent();
                  setAnalyticsDraft(Boolean(current?.analytics));
                  setSettingsOpen(true);
                }}
                className="min-h-[44px] rounded-md border border-light/20 bg-deep px-4 text-xs font-semibold text-light hover:bg-surface-2"
              >
                Cookie Settings
              </button>
              <button
                type="button"
                onClick={essentialOnly}
                className="min-h-[44px] rounded-md border border-light/20 bg-surface-2 px-4 text-xs font-semibold text-light hover:bg-surface-3"
              >
                Essential Only
              </button>
              <button
                type="button"
                onClick={acceptAll}
                className="min-h-[44px] rounded-md bg-light px-4 text-xs font-bold text-deep hover:bg-light/90"
              >
                Accept All
              </button>
            </div>
          </div>
        </div>
      )}

      {settingsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cookie-settings-title"
          className="no-print modal-fade fixed inset-0 z-[170] flex items-center justify-center bg-deep/85 p-4"
        >
          <div className="w-full max-w-lg rounded-[12px] border border-light/15 bg-surface-1 p-5 shadow-modal sm:p-6">
            <div className="flex items-start justify-between gap-3 border-b border-light/10 pb-4">
              <div>
                <h2
                  id="cookie-settings-title"
                  className="flex items-center gap-2 text-lg font-extrabold text-light"
                >
                  <ShieldCheck className="h-5 w-5 text-accent" aria-hidden="true" />
                  <span>Cookie &amp; Privacy Settings</span>
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-light-muted">
                  Choose which optional cookies or browser storage categories you allow. You can
                  update this anytime from the footer.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close cookie settings"
                onClick={() => setSettingsOpen(false)}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-light-muted hover:bg-surface-2 hover:text-light"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="my-5 space-y-3">
              <div className="rounded-[10px] border border-light/10 bg-deep p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-light">Essential Cookies</p>
                    <p className="mt-1 text-xs leading-relaxed text-light-muted">
                      Required for Supabase authentication sessions, CSRF/security checks, and
                      saving your cookie preference.
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full border border-accent/30 bg-accent-soft px-2.5 py-1 text-[11px] font-semibold text-accent">
                    Always on
                  </span>
                </div>
              </div>

              <div className="rounded-[10px] border border-light/10 bg-deep p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-light">Analytics Cookies</p>
                    <p className="mt-1 text-xs leading-relaxed text-light-muted">
                      Helps us understand page visits and improve onboarding using privacy-friendly
                      analytics (Plausible or anonymized GA4 when configured). Off by default.
                    </p>
                  </div>
                  <ToggleSquash
                    id="cookie-analytics-toggle"
                    ariaLabel="Allow optional analytics cookies"
                    checked={analyticsDraft}
                    onChange={setAnalyticsDraft}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2 border-t border-light/10 pt-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={essentialOnly}
                className="min-h-[44px] rounded-md border border-light/20 bg-surface-2 px-4 text-xs font-semibold text-light hover:bg-surface-3"
              >
                Essential Only
              </button>
              <button
                type="button"
                onClick={savePreferences}
                className="min-h-[44px] rounded-md border border-accent/40 bg-accent-soft px-4 text-xs font-semibold text-accent hover:bg-accent/20"
              >
                Save Preferences
              </button>
              <button
                type="button"
                onClick={acceptAll}
                className="min-h-[44px] rounded-md bg-light px-4 text-xs font-bold text-deep hover:bg-light/90"
              >
                Accept All
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
