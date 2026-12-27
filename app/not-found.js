import Link from "next/link";
import { ArrowRight, Compass, CreditCard, Home, LogIn, Mail, MessageSquarePlus, Phone } from "lucide-react";
import MarketingNavbar from "@/components/marketing/MarketingNavbar";
import MarketingFooter from "@/components/marketing/MarketingFooter";
import { BRAND_FACTS } from "@/lib/content";

export const metadata = {
  title: "Page not found",
  description:
    "The page you requested could not be found. Return to home, view pricing, submit an institute enquiry, or sign in.",
  robots: {
    index: false,
    follow: true,
  },
};

const QUICK_LINKS = [
  {
    href: "/",
    title: "Back to Home",
    desc: "Overview of attendance, fees, and WhatsApp alerts.",
    icon: Home,
  },
  {
    href: "/login",
    title: "Portal Sign In",
    desc: "Open your institute admin, teacher, or student portal.",
    icon: LogIn,
  },
  {
    href: "/pricing",
    title: "Pricing & Plans",
    desc: "Compare Starter, Growth, and Pro yearly INR rates.",
    icon: CreditCard,
  },
  {
    href: "/signup",
    title: "Institute Enquiry",
    desc: "Request onboarding for your coaching centre.",
    icon: MessageSquarePlus,
  },
];

export default function NotFound() {
  const telHref = BRAND_FACTS.supportPhone
    ? `tel:${BRAND_FACTS.supportPhone.replace(/\s+/g, "")}`
    : "";

  return (
    <div className="flex min-h-screen flex-col justify-between bg-deep text-light">
      <MarketingNavbar />

      <main id="main-content" className="flex flex-1 items-center justify-center px-5 py-14 sm:px-8 sm:py-20">
        <div className="w-full max-w-3xl">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-md border border-accent/30 bg-accent-soft text-accent">
            <Compass className="h-6 w-6" aria-hidden="true" />
          </span>
          <p className="mt-6 text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
            Error 404
          </p>
          <h1 className="mt-3 text-[36px] font-extrabold leading-[0.98] tracking-[-0.03em] text-light sm:text-[56px]">
            This page is not in the register.
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-light-muted">
            The link may be old, mistyped, or moved. Your students, batches, and fee records are
            untouched. Jump back in below.
          </p>

          <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {QUICK_LINKS.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="group flex min-h-[76px] items-start gap-3.5 rounded-[10px] border border-light/10 bg-surface-1 p-4 hover:border-accent/40 hover:bg-surface-2"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-light/10 bg-deep text-accent">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2 text-sm font-bold text-light">
                      <span>{item.title}</span>
                      <ArrowRight className="h-4 w-4 text-light-muted group-hover:text-accent" aria-hidden="true" />
                    </span>
                    <span className="mt-1 block text-xs leading-relaxed text-light-muted">
                      {item.desc}
                    </span>
                  </span>
                </Link>
              );
            })}
          </div>

          <div className="mt-8 flex flex-col gap-3 rounded-[10px] border border-light/10 bg-surface-1 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-light-subtle">
                Need help?
              </p>
              <p className="mt-0.5 text-sm text-light-muted">
                Reach {BRAND_FACTS.legalEntity} support directly.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {telHref ? (
                <a
                  href={telHref}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-light/15 bg-deep px-4 text-sm font-semibold text-light hover:border-light/30"
                >
                  <Phone className="h-4 w-4 text-accent" aria-hidden="true" />
                  <span className="tnum">{BRAND_FACTS.supportPhone}</span>
                </a>
              ) : null}
              <a
                href={`mailto:${BRAND_FACTS.supportEmail}`}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-light/15 bg-deep px-4 text-sm font-semibold text-light hover:border-light/30"
              >
                <Mail className="h-4 w-4 text-accent" aria-hidden="true" />
                <span className="break-all">{BRAND_FACTS.supportEmail}</span>
              </a>
            </div>
          </div>
        </div>
      </main>

      <MarketingFooter />
    </div>
  );
}
