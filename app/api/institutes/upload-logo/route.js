import { getAuthContext, requireInstituteAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { detectImageMime, isValidHexColor } from "@/lib/sanitize";
import { guardRoute, reportFailure } from "@/lib/monitor.mjs";

const MAX_LOGO_BYTES = 512 * 1024; // 512 KB cap to protect Supabase Free egress & storage

async function handlePOST(request) {
  try {
    const auth = await getAuthContext(request);
    if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });

    const forbidden = requireInstituteAdmin(auth);
    if (forbidden) return forbidden;

    const formData = await request.formData();
    const file = formData.get("file") || formData.get("logo");
    const bannerColor = formData.get("banner_color");
    const instituteId =
      auth.isGlobalAdmin && formData.get("institute_id")
        ? String(formData.get("institute_id"))
        : auth.instituteId;

    if (!instituteId) {
      return Response.json({ error: "Institute ID required" }, { status: 400 });
    }

    if (bannerColor !== null && bannerColor !== "" && !isValidHexColor(bannerColor)) {
      return Response.json(
        { error: "Banner color must be a valid 6-digit hex code like #10B981" },
        { status: 400 }
      );
    }

    const admin = createAdminClient();
    let finalLogoUrl = null;

    if (file && typeof file === "object" && file.size > 0) {
      if (file.size > MAX_LOGO_BYTES) {
        return Response.json(
          { error: "Logo image must be smaller than 512 KB (PNG, JPG, or WebP)." },
          { status: 400 }
        );
      }

      const fileBuffer = Buffer.from(await file.arrayBuffer());
      const detected = detectImageMime(fileBuffer);
      if (!detected) {
        return Response.json(
          { error: "Unsupported or invalid image file. Upload a PNG, JPG, or WebP logo." },
          { status: 400 }
        );
      }

      const filePath = `${instituteId}/logo.${detected.ext}`;

      // Remove stale logo files with different extensions so storage does not accumulate orphans.
      const otherPaths = ["png", "jpg", "jpeg", "webp"]
        .filter((ext) => ext !== detected.ext)
        .map((ext) => `${instituteId}/logo.${ext}`);
      await admin.storage.from("institute-assets").remove(otherPaths).catch(() => {});

      const { error: uploadError } = await admin.storage
        .from("institute-assets")
        .upload(filePath, fileBuffer, {
          contentType: detected.mime,
          upsert: true,
        });

      if (uploadError) {
        return Response.json(
          { error: "Logo storage upload failed. Ensure the institute-assets bucket exists." },
          { status: 500 }
        );
      }

      const {
        data: { publicUrl },
      } = admin.storage.from("institute-assets").getPublicUrl(filePath);
      finalLogoUrl = `${publicUrl}?v=${Date.now()}`;
    }

    const updates = {};
    if (finalLogoUrl) updates.logo_url = finalLogoUrl;
    if (bannerColor) updates.banner_color = String(bannerColor).trim();

    if (Object.keys(updates).length > 0) {
      const { data, error: updateErr } = await admin
        .from("institutes")
        .update(updates)
        .eq("id", instituteId)
        .select("logo_url, banner_color")
        .single();

      if (updateErr) return Response.json({ error: updateErr.message }, { status: 500 });

      return Response.json({
        success: true,
        logo_url: data.logo_url,
        banner_color: data.banner_color,
        message: "Branding updated successfully",
      });
    }

    return Response.json({ success: true, message: "No updates provided" });
  } catch (err) {
    await reportFailure("Institutes upload logo failed", err);
    return Response.json({ error: err.message || "Failed to process logo upload" }, { status: 500 });
  }
}

export const POST = guardRoute("Institutes upload logo (POST) failed", handlePOST);
