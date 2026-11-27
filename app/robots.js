export default function robots() {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://coachingpulse.in";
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
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
