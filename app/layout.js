import "./globals.css";
import { Gabarito } from "next/font/google";
import { ToastContainer } from "@/components/Toast";
import CookieConsent from "@/components/CookieConsent";
import AnalyticsProvider from "@/components/AnalyticsProvider";
import { BRAND_FACTS } from "@/lib/content";

// Variable family (400..900) so 500, 600, 700, and 800 render natively without faux bold.
const gabarito = Gabarito({
  subsets: ["latin", "latin-ext"],
  variable: "--font-display",
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || `https://${BRAND_FACTS.plannedDomain}`;

export const metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: `${BRAND_FACTS.name} | WhatsApp Operations OS for Indian Coaching Institutes`,
    template: `%s | ${BRAND_FACTS.name}`,
  },
  description:
    "Daily classroom roll-call, Meta WhatsApp absent notifications, fee reminder autopilot, printable A4 report cards, and batch portals for Indian coaching institutes.",
  icons: {
    icon: "/icon",
    apple: "/apple-icon",
  },
  openGraph: {
    type: "website",
    locale: "en_IN",
    siteName: BRAND_FACTS.name,
    title: `${BRAND_FACTS.name} | WhatsApp Operations OS for Indian Coaching Institutes`,
    description:
      "Attendance alerts, fee autopilot reminders, and white-labeled report cards built for Indian coaching centres over official Meta WhatsApp Cloud API.",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: `${BRAND_FACTS.name} - WhatsApp Operations for Indian Coaching Institutes`,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${BRAND_FACTS.name} | WhatsApp Operations OS for Coaching Institutes`,
    description:
      "Classroom roll-call, automated fee reminders, and parent WhatsApp self-service in one calm stationery portal.",
    images: ["/opengraph-image"],
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#010303",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={gabarito.variable}>
      <body className="bg-deep text-light font-sans min-h-screen antialiased selection:bg-accent selection:text-deep">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-md focus:border focus:border-light/20 focus:bg-surface-1 focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-light focus:shadow-modal"
        >
          Skip to content
        </a>
        <noscript>
          <style>{`.reveal{opacity:1 !important;transform:none !important}`}</style>
        </noscript>
        {children}
        <ToastContainer />
        <CookieConsent />
        <AnalyticsProvider />
      </body>
    </html>
  );
}
