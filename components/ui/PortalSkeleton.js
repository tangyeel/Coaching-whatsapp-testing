/**
 * Route-level placeholder for the portals. It mirrors the new shell:
 * 64px bar, rail block, huge title strip, ledger row, and table rows.
 * Opacity pulse only, no spinners and no white blocks.
 */
export default function PortalSkeleton({
  label = "Loading",
  tiles = 4,
  rows = 5,
  sidebar = true,
}) {
  return (
    <div
      className="flex min-h-screen flex-col bg-deep text-light"
      role="status"
      aria-busy="true"
    >
      <span className="sr-only">{label}</span>

      <div className="h-16 shrink-0 border-b border-light/10 bg-deep">
        <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="skeleton h-8 w-8" />
            <div className="skeleton h-3 w-32" />
          </div>
          <div className="skeleton h-8 w-24" />
        </div>
      </div>

      <div className="flex flex-1">
        {sidebar ? (
          <div className="hidden w-60 shrink-0 space-y-2 border-r border-light/10 p-4 lg:block">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="skeleton h-11 w-full" />
            ))}
          </div>
        ) : null}

        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 px-4 py-6 sm:px-6 lg:px-8"
        >
          <div className="mx-auto max-w-[1440px] space-y-6">
            <div className="space-y-3">
              <div className="skeleton h-2.5 w-24" />
              <div className="skeleton h-10 w-72 max-w-full sm:h-14" />
              <div className="skeleton h-3 w-96 max-w-full" />
            </div>

            <div
              className={`grid gap-4 border-y border-light/10 py-5 ${
                tiles === 3
                  ? "grid-cols-1 sm:grid-cols-3"
                  : tiles === 2
                  ? "grid-cols-2"
                  : "grid-cols-2 lg:grid-cols-4"
              }`}
            >
              {Array.from({ length: tiles }).map((_, index) => (
                <div key={index} className="space-y-2.5">
                  <div className="skeleton h-2.5 w-20" />
                  <div className="skeleton h-8 w-24" />
                </div>
              ))}
            </div>

            <div className="border-t border-light/10">
              {Array.from({ length: rows }).map((_, index) => (
                <div
                  key={index}
                  className="flex items-center gap-4 border-b border-light/10 px-1 py-4"
                >
                  <div className="skeleton h-3 flex-1" />
                  <div className="skeleton h-3 w-16" />
                  <div className="skeleton h-3 w-20" />
                </div>
              ))}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
