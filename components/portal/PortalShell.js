"use client";

import { useRef, useState } from "react";
import Navbar from "@/components/Navbar";
import StageFocus from "@/components/ui/StageFocus";
import useDialogKeys from "@/components/ui/useDialogKeys";
import { MoreHorizontal, X } from "lucide-react";

/**
 * PortalShell: shared chrome for /dashboard and /admin.
 * 64px top bar, 240px desktop rail with primary items + More menu,
 * 56px mobile bottom bar with four items and a More sheet.
 * The main column is capped at 1440px with 48px desktop side padding.
 */
export default function PortalShell({
  profile,
  institute,
  navItems = [],
  primaryIds = [],
  mobileIds = [],
  activeTab,
  onTabChange,
  railFooter = null,
  statusStrip = null,
  search = null,
  fullWidthNavbar = true,
  children,
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const moreButtonRef = useRef(null);

  const byId = (id) => navItems.find((item) => item.id === id);
  const primaryItems = primaryIds.map(byId).filter(Boolean);
  const mobileItems = mobileIds.map(byId).filter(Boolean);
  const moreItems = navItems.filter((item) => !primaryIds.includes(item.id));
  const sheetItems = navItems.filter((item) => !mobileIds.includes(item.id));

  useDialogKeys(moreOpen, () => setMoreOpen(false));

  function selectTab(id) {
    onTabChange?.(id);
    setMoreOpen(false);
  }

  function NavRow({ item }) {
    const Icon = item.icon;
    const isActive = activeTab === item.id;
    return (
      <button
        type="button"
        onClick={() => selectTab(item.id)}
        aria-current={isActive ? "page" : undefined}
        className={`relative flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg px-3 text-left text-sm ${
          isActive
            ? "bg-surface-2 font-semibold text-light"
            : "font-medium text-light-muted hover:bg-surface-2 hover:text-light"
        }`}
      >
        {isActive ? (
          <span
            aria-hidden="true"
            className="absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-full bg-accent"
          />
        ) : null}
        <span className="flex min-w-0 items-center gap-2.5">
          {Icon ? (
            <Icon
              className={`h-4 w-4 shrink-0 ${isActive ? "text-light" : "text-light-subtle"}`}
              aria-hidden="true"
            />
          ) : null}
          <span className="truncate">{item.label}</span>
        </span>
        {item.count !== null && item.count !== undefined && (
          <span
            className={`tnum shrink-0 text-xs font-semibold ${
              item.warn ? "text-danger" : isActive ? "text-light" : "text-light-subtle"
            }`}
          >
            {item.count}
          </span>
        )}
      </button>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-deep text-light">
      <Navbar
        profile={profile}
        institute={institute}
        fullWidth={fullWidthNavbar}
        search={search}
      />

      <div className="flex flex-1 flex-col lg:flex-row">
        <aside className="no-print hidden w-60 shrink-0 flex-col justify-between border-r border-light/10 bg-deep px-3 py-5 lg:sticky lg:top-16 lg:flex lg:h-[calc(100vh-4rem)] lg:overflow-y-auto">
          <div className="space-y-4">
            <nav aria-label="Primary workspace sections" className="space-y-1">
              {primaryItems.map((item) => (
                <NavRow key={item.id} item={item} />
              ))}
            </nav>
            {moreItems.length > 0 ? (
              <div className="space-y-1 border-t border-light/10 pt-4">
                <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-light-subtle">
                  More
                </p>
                <nav aria-label="Additional workspace sections" className="space-y-1">
                  {moreItems.map((item) => (
                    <NavRow key={item.id} item={item} />
                  ))}
                </nav>
              </div>
            ) : null}
          </div>
          {railFooter ? <div className="space-y-2.5 border-t border-light/10 pt-4">{railFooter}</div> : null}
        </aside>

        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1">
          <div className="mx-auto w-full max-w-[1440px] px-5 pb-28 pt-7 sm:px-8 sm:pt-9 lg:px-12 lg:pb-12">
            {children}
            {statusStrip ? (
              <footer className="no-print mt-12 border-t border-light/10 pt-4 text-xs leading-relaxed tracking-[0.08em] text-light-subtle">
                {statusStrip}
              </footer>
            ) : null}
          </div>
        </main>
      </div>

      {/* Mobile bottom bar: dynamic columns + More sheet */}
      <nav
        aria-label="Primary workspace sections"
        className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-light/10 bg-deep lg:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div
          className="grid"
          style={{
            gridTemplateColumns: `repeat(${Math.max(
              1,
              mobileItems.length + (sheetItems.length > 0 ? 1 : 0)
            )}, minmax(0, 1fr))`,
          }}
        >
          {mobileItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                aria-current={isActive ? "page" : undefined}
                className={`relative flex min-h-[56px] min-w-0 flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold uppercase tracking-[0.04em] ${
                  isActive ? "text-light" : "text-light-muted"
                }`}
              >
                {Icon ? <Icon className="h-5 w-5" aria-hidden="true" /> : null}
                <span className="max-w-full truncate">{item.label}</span>
                {isActive ? (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 h-[3px] w-8 rounded-full bg-accent"
                  />
                ) : null}
              </button>
            );
          })}
          {sheetItems.length > 0 ? (
            (() => {
              const moreActive = sheetItems.some((item) => item.id === activeTab);
              return (
                <button
                  ref={moreButtonRef}
                  type="button"
                  onClick={() => setMoreOpen(true)}
                  aria-haspopup="dialog"
                  aria-expanded={moreOpen}
                  className={`relative flex min-h-[56px] min-w-0 flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold uppercase tracking-[0.04em] ${
                    moreActive ? "text-light" : "text-light-muted"
                  }`}
                >
                  <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
                  <span className="max-w-full truncate">More</span>
                  {moreActive ? (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 h-[3px] w-8 rounded-full bg-accent"
                    />
                  ) : null}
                </button>
              );
            })()
          ) : null}
        </div>
      </nav>

      <StageFocus open={moreOpen} onDismiss={() => setMoreOpen(false)} z={140} />
      {moreOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="More sections"
          className="fixed inset-x-0 bottom-0 z-[150] max-h-[80vh] overflow-y-auto rounded-t-[14px] border-t border-light/15 bg-surface-1 px-4 pb-8 pt-3 shadow-modal lg:hidden"
          style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 24px)" }}
        >
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-light/20" aria-hidden="true" />
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-[0.12em] text-light-muted">
              More sections
            </span>
            <button
              type="button"
              onClick={() => {
                setMoreOpen(false);
                requestAnimationFrame(() => moreButtonRef.current?.focus());
              }}
              aria-label="Close more menu"
              className="inline-flex h-11 w-11 items-center justify-center rounded-md text-light-muted hover:bg-surface-2 hover:text-light"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <div className="space-y-1">
            {sheetItems.map((item) => (
              <NavRow key={item.id} item={item} />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
