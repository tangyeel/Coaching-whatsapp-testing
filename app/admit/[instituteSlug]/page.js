import { createServerSupabase } from "@/lib/supabase/server";
import AdmitFormClient from "@/components/AdmitFormClient";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const slug = params?.instituteSlug;
  let instituteName = "";

  if (slug) {
    try {
      const supabase = createServerSupabase();
      const { data: inst } = await supabase
        .from("institutes")
        .select("name, slug")
        .eq("slug", slug)
        .maybeSingle();

      if (inst?.name) {
        instituteName = inst.name;
      }
    } catch {
      // Safe metadata fallback when database/env is unavailable
    }
  }

  return {
    title: instituteName
      ? `Admissions & Enrollment | ${instituteName}`
      : "Admissions & Enrollment",
    description: instituteName
      ? `Official student admission and batch enrollment application for ${instituteName}.`
      : "Official student admission and batch enrollment application.",
    robots: {
      index: false,
      follow: false,
    },
  };
}

export default function PublicAdmissionPage({ params }) {
  return <AdmitFormClient slug={params?.instituteSlug} />;
}
