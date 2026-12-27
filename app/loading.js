export default function RootLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading page"
      className="flex min-h-screen flex-col items-center justify-center bg-deep px-6 text-light"
    >
      <div className="w-full max-w-sm space-y-5">
        <div className="flex items-center justify-center gap-3">
          <span className="skeleton h-10 w-10 rounded-md" />
          <span className="skeleton h-6 w-36 rounded-md" />
        </div>
        <div className="space-y-3">
          <span className="skeleton h-3.5 w-full rounded-full" />
          <span className="skeleton mx-auto h-3.5 w-3/4 rounded-full" />
        </div>
        <p className="text-center text-xs font-medium text-light-muted">Loading...</p>
      </div>
    </div>
  );
}
