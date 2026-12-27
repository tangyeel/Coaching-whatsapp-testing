import { BRAND_FACTS } from "@/lib/content";

export default function robots() {
  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL || `https://${BRAND_FACTS.plannedDomain}`
  ).replace(/\/+$/, "");

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/pricing", "/signup", "/login", "/privacy", "/terms"],
        disallow: [
          "/api/",
          "/dashboard/",
          "/teacher/",
          "/student/",
          "/admin/",
          "/setup-password",
          "/reset-password",
          "/forgot-password",
          "/activate",
          "/admit/",
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
