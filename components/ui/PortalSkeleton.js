/**
 * Route-level placeholder for the four portals. It mirrors the real shell
 * (bar, header, KPI tiles, ledger panel) so the page does not jump when the
 * client data arrives, and the bar keeps the layout from flashing white.
 */
export default function PortalSkeleton({ label = "Loading", tiles = 4, rows = 5 }) {
  return (
    <div className="min-h-screen bg-paper text-ink flex flex-col" role="status" aria-busy="true">
      <span className="sr-only">{label}</span>

      {/* Bar placeholder keeps the same height as the portal navbar */}
      <div className="h-16 shrink-0 border-b border-rule bg-sheet">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-well animate-pulse" />
            <div className="h-3 w-28 rounded-full bg-well animate-pulse" />
          </div>
          <div className="h-8 w-8 rounded-full bg-well animate-pulse" />
        </div>
      </div>

      <main id="main-content" tabIndex={-1} className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        <div className="space-y-3">
          <div className="h-2.5 w-40 rounded-full bg-well animate-pulse" />
          <div className="h-7 w-72 max-w-full rounded-lg bg-well animate-pulse" />
          <div className="h-3 w-96 max-w-full rounded-full bg-well/70 animate-pulse" />
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: tiles }).map((_, index) => (
            <div key={index} className="panel p-4 space-y-3">
              <div className="h-2.5 w-20 rounded-full bg-well animate-pulse" />
              <div className="h-6 w-24 rounded-md bg-well animate-pulse" />
              <div className="h-2.5 w-16 rounded-full bg-well/70 animate-pulse" />
            </div>
          ))}
        </div>

        <div className="panel overflow-hidden">
          <div className="h-11 border-b border-rule bg-well/60" />
          <div className="divide-y divide-rule">
            {Array.from({ length: rows }).map((_, index) => (
              <div key={index} className="px-4 py-3.5 flex items-center gap-4">
                <div className="h-3 flex-1 rounded-full bg-well animate-pulse" />
                <div className="h-3 w-16 rounded-full bg-well/70 animate-pulse" />
                <div className="h-3 w-20 rounded-full bg-well/70 animate-pulse" />
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
