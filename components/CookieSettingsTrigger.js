"use client";

export default function CookieSettingsTrigger({
  label = "Cookie Settings",
  className = "inline-flex min-h-[44px] items-center text-sm font-semibold text-light-muted hover:text-light",
}) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event("open-cookie-settings"))}
      className={className}
    >
      {label}
    </button>
  );
}
