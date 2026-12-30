"use client";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getContrastInk } from "@/lib/utils";
import { BRAND_FACTS } from "@/lib/content";
import { GraduationCap, LogOut, Shield } from "lucide-react";

/**
 * Top bar shared by every portal. 64px, deep canvas, bottom hairline.
 * Pass `search` to render the SearchExpand trigger on desktop.
 */
export default function Navbar({ profile, institute, fullWidth = false, search = null }) {
  const router = useRouter();

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
  }

  const roleLabels = {
    global_admin: { label: "Platform Admin" },
    institute_admin: { label: "Director" },
    accountant: { label:"Accountant" },
    receptionist: { label:"Receptionist" },
    teacher: { label: "Faculty" },
    student: { label: "Student" },
  };

  const roleInfo = roleLabels[profile?.role] || { label: "Faculty" };
  const isGlobal = profile?.role === "global_admin";
  const accentColor = isGlobal ? "#21CF44" : institute?.banner_color || "#21CF44";
  const crestInk = getContrastInk(accentColor);

  return (
    <nav className="no-print sticky top-0 z-30 border-b border-light/10 bg-deep">
      <div
        className={`${
          fullWidth ? "w-full" : "mx-auto max-w-[1440px]"
        } flex h-16 items-center justify-between gap-3 px-5 sm:px-8 lg:px-12`}
      >
        <div className="flex min-w-0 items-center gap-3">
          {institute?.logo_url && !isGlobal ? (
            <img
              src={institute.logo_url}
              alt={institute.name || "Institute crest"}
              className="h-9 w-9 shrink-0 rounded-md border border-light/10 bg-surface-2 object-contain p-0.5"
            />
          ) : (
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-light/15 ${
                isGlobal ? "bg-surface-1 text-light" : ""
              }`}
              style={isGlobal ? undefined : { backgroundColor: accentColor, color: crestInk }}
            >
              {isGlobal ? (
                <Shield className="h-4 w-4" aria-hidden="true" />
              ) : (
                <GraduationCap className="h-4 w-4" aria-hidden="true" />
              )}
            </div>
          )}
          <div className="min-w-0">
            <span className="block truncate text-[17px] font-extrabold tracking-[-0.01em] text-light">
              {isGlobal ? `${BRAND_FACTS.name} Control` : institute?.name || BRAND_FACTS.name}
            </span>
            {institute?.contact_phone && !isGlobal && (
              <span className="tnum block truncate text-[11px] text-light-muted">
                {institute.contact_phone}
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          {search ? <div className="shrink-0">{search}</div> : null}

          <span className="hidden items-center gap-1.5 rounded-full border border-light/15 bg-surface-2 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-light-muted sm:inline-flex">
            {roleInfo.label}
          </span>

          <div className="hidden text-right md:block">
            <div className="text-xs font-semibold text-light">{profile?.full_name || "Staff"}</div>
            <div className="text-[11px] text-light-muted">{profile?.email}</div>
          </div>

          <button
            onClick={handleSignOut}
            aria-label="Sign out"
            title="Sign out"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-md border border-light/15 bg-surface-1 px-3 text-xs font-semibold text-light-muted hover:bg-surface-2 hover:text-light"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </div>
    </nav>
  );
}
