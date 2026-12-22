import { createAdminClient } from "@/lib/supabase/admin";
import AdmitFormClient from "@/components/AdmitFormClient";

export const dynamic = "force-dynamic";

async function loadPublicAdmissionData(slug) {
  if (!slug) return { institute: null, batches: [] };
  try {
    const admin = createAdminClient();
    const { data: inst } = await admin
      .from("institutes")
      .select("id, name, slug, logo_url, banner_color, contact_phone, address, is_active")
      .eq("slug", slug)
      .eq("is_active", true)
      .maybeSingle();

    if (!inst) return { institute: null, batches: [] };

    const { data: batchList } = await admin
      .from("batches")
      .select("id, name, academic_year")
      .eq("institute_id", inst.id)
      .is("deleted_at", null)
      .eq("is_active", true)
      .order("name", { ascending: true });

    const { is_active, ...publicInst } = inst;
    return { institute: publicInst, batches: batchList || [] };
  } catch {
    return { institute: null, batches: [] };
  }
}

export async function generateMetadata({ params }) {
  const slug = params?.instituteSlug;
  const { institute } = await loadPublicAdmissionData(slug);
  const instituteName = institute?.name || "";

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

export default async function PublicAdmissionPage({ params }) {
  const slug = params?.instituteSlug;
  const { institute, batches } = await loadPublicAdmissionData(slug);
  return (
    <AdmitFormClient
      slug={slug}
      initialInstitute={institute}
      initialBatches={batches}
    />
  );
}
