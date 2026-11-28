import "./globals.css";
import { Newsreader, Inter, JetBrains_Mono } from "next/font/google";
import { ToastContainer } from "@/components/Toast";

const newsreader = Newsreader({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--font-serif",
  display: "swap",
  // Next cannot derive override metrics for Newsreader; leaving the automatic
  // fallback on fails the build, so the variable falls back to the stack below.
  adjustFontFallback: false,
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono",
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://coachingpulse.in";

export const metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "CoachingPulse | WhatsApp Operations OS for Indian Coaching Institutes",
    template: "%s | CoachingPulse",
  },
  description:
    "Daily classroom roll-call, Meta WhatsApp absent notifications, fee reminder autopilot, printable A4 report cards, and batch portals for Indian coaching institutes.",
  openGraph: {
    type: "website",
    locale: "en_IN",
    siteName: "CoachingPulse",
    title: "CoachingPulse | WhatsApp Operations OS for Indian Coaching Institutes",
    description:
      "Attendance alerts, fee autopilot reminders, and white-labeled report cards built for Indian coaching centres over official Meta WhatsApp Cloud API.",
    images: [{ url: "/opengraph-image", width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    title: "CoachingPulse | WhatsApp Operations OS for Coaching Institutes",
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
  themeColor: "#F1F3FB",
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      className={`${newsreader.variable} ${inter.variable} ${jetbrainsMono.variable}`}
    >
      <body className="bg-paper text-ink font-sans min-h-screen antialiased selection:bg-stamp selection:text-white">
        <noscript>
          <style>{`.reveal{opacity:1 !important;transform:none !important}`}</style>
        </noscript>
        {children}
        <ToastContainer />
      </body>
    </html>
  );
}
