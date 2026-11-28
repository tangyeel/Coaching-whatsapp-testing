"use client";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getContrastInk } from "@/lib/utils";
import { GraduationCap, LogOut, Shield, School, UserCheck } from "lucide-react";
import ThemeToggle from "@/components/ui/ThemeToggle";

export default function Navbar({ profile, institute, fullWidth = false }) {
  const router = useRouter();

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
  }

  const roleLabels = {
    global_admin: {
      label: "Platform Admin",
      color: "bg-well text-ink border-rule-strong",
      icon: Shield,
    },
    institute_admin: {
      label: "Director",
      color: "bg-stamp-soft text-stamp-ink border-stamp/20",
      icon: School,
    },
    teacher: {
      label: "Faculty",
      color: "bg-well text-ink border-rule-strong",
      icon: UserCheck,
    },
  };

  const roleInfo = roleLabels[profile?.role] || roleLabels.teacher;
  const RoleIcon = roleInfo.icon;

  const isGlobal = profile?.role === "global_admin";
  const accentColor = isGlobal ? "#0D1224" : institute?.banner_color || "#4F46E5";
  const crestInk = getContrastInk(accentColor);

  return (
    <nav className="border-b border-rule bg-sheet sticky top-0 z-30 no-print shadow-[0_1px_2px_rgba(13,18,36,0.04)]">
      <div className={`${fullWidth ? "w-full" : "max-w-7xl mx-auto"} px-4 sm:px-6 h-16 flex items-center justify-between gap-4`}>
        <div className="flex items-center gap-3 min-w-0">
          {institute?.logo_url && !isGlobal ? (
            <img
              src={institute.logo_url}
              alt={institute.name || "Institute Crest"}
              className="h-9 w-auto max-w-[44px] max-h-9 object-contain rounded border border-rule bg-paper p-0.5 shrink-0"
            />
          ) : (
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center font-serif font-semibold text-base shrink-0 border border-black/10 ${
                isGlobal ? "bg-gradient-to-br from-stamp-deep to-stamp shadow-glow" : ""
              }`}
              style={isGlobal ? undefined : { backgroundColor: accentColor, color: crestInk }}
            >
              {isGlobal ? (
                <Shield className="w-4 h-4" />
              ) : (
                <GraduationCap className="w-4 h-4" />
              )}
            </div>
          )}
          <div className="min-w-0">
            <span className="font-serif font-medium text-base tracking-tight text-ink block truncate">
              {isGlobal ? "CoachingPulse Control" : institute?.name || "Institute Ledger"}
            </span>
            {institute?.contact_phone && !isGlobal && (
              <span className="text-[11px] text-ink-muted tnum block truncate">
                {institute.contact_phone}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div
            className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium border ${roleInfo.color}`}
          >
            <RoleIcon className="w-3.5 h-3.5" />
            <span>{roleInfo.label}</span>
          </div>

          <div className="text-right hidden sm:block">
            <div className="text-xs font-medium text-ink">{profile?.full_name || "Staff"}</div>
            <div className="text-[11px] text-ink-muted">{profile?.email}</div>
          </div>

          <ThemeToggle />

          <button
            onClick={handleSignOut}
            aria-label="Sign Out"
            title="Sign Out"
            className="inline-flex items-center justify-center gap-1.5 text-xs font-medium text-ink-muted hover:text-ink px-2 sm:px-3 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-[38px] rounded-md bg-paper hover:bg-well border border-rule"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </div>
    </nav>
  );
}
