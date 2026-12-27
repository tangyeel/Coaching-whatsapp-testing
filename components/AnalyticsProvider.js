"use client";

import { useEffect, useState } from "react";
import Script from "next/script";
import { usePathname } from "next/navigation";
import { readCookieConsent } from "@/components/CookieConsent";

const GA_MEASUREMENT_ID = (process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || "").trim();
const PLAUSIBLE_DOMAIN = (process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN || "").trim();

export default function AnalyticsProvider() {
  const [allowed, setAllowed] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const syncConsent = () => {
      const current = readCookieConsent();
      setAllowed(Boolean(current?.analytics));
    };

    syncConsent();
    const handleUpdated = (event) => {
      setAllowed(Boolean(event?.detail?.analytics));
    };

    window.addEventListener("cookie-consent-updated", handleUpdated);
    return () => window.removeEventListener("cookie-consent-updated", handleUpdated);
  }, []);

  useEffect(() => {
    if (!allowed || !GA_MEASUREMENT_ID) return;
    if (typeof window !== "undefined" && typeof window.gtag === "function") {
      window.gtag("config", GA_MEASUREMENT_ID, {
        page_path: pathname,
        anonymize_ip: true,
      });
    }
  }, [allowed, pathname]);

  if (!allowed) return null;
  if (!PLAUSIBLE_DOMAIN && !GA_MEASUREMENT_ID) return null;

  return (
    <>
      {PLAUSIBLE_DOMAIN ? (
        <Script
          strategy="afterInteractive"
          defer
          data-domain={PLAUSIBLE_DOMAIN}
          src="https://plausible.io/js/script.js"
        />
      ) : null}

      {GA_MEASUREMENT_ID ? (
        <>
          <Script
            strategy="afterInteractive"
            src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
          />
          <Script id="ga4-init" strategy="afterInteractive">
            {`
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              window.gtag = gtag;
              gtag('js', new Date());
              gtag('config', '${GA_MEASUREMENT_ID}', { anonymize_ip: true });
            `}
          </Script>
        </>
      ) : null}
    </>
  );
}
