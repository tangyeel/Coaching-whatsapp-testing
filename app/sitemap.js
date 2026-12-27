import { BRAND_FACTS } from "@/lib/content";

export default function sitemap() {
  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL || `https://${BRAND_FACTS.plannedDomain}`
  ).replace(/\/+$/, "");
  const parsedDate = new Date(BRAND_FACTS.effectiveLegalDate);
  const lastModified = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

  return [
    { url: `${siteUrl}/`, lastModified, changeFrequency: "weekly", priority: 1.0 },
    { url: `${siteUrl}/pricing`, lastModified, changeFrequency: "weekly", priority: 0.9 },
    { url: `${siteUrl}/signup`, lastModified, changeFrequency: "monthly", priority: 0.8 },
    { url: `${siteUrl}/login`, lastModified, changeFrequency: "monthly", priority: 0.6 },
    { url: `${siteUrl}/privacy`, lastModified, changeFrequency: "yearly", priority: 0.3 },
    { url: `${siteUrl}/terms`, lastModified, changeFrequency: "yearly", priority: 0.3 },
  ];
}
