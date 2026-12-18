export function WorkspaceRouteLoadingSkeleton({ label = "Loading NaviSuRe workspace..." }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      data-testid="workspace-route-loading"
      className="mx-auto w-full max-w-6xl space-y-5 px-4 py-6 sm:px-6"
    >
      <div className="h-32 w-full animate-pulse rounded-3xl border border-border/60 bg-card/80 p-6">
        <div className="h-4 w-44 rounded-full bg-surface" />
        <div className="mt-3 h-7 w-72 rounded-xl bg-surface" />
        <div className="mt-2 h-3.5 w-96 max-w-full rounded-lg bg-surface" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="h-36 animate-pulse rounded-2xl border border-border/60 bg-card/75 p-5"
          >
            <div className="h-4 w-28 rounded-full bg-surface" />
            <div className="mt-4 h-5 w-48 rounded-lg bg-surface" />
            <div className="mt-2 h-3 w-full rounded-lg bg-surface" />
          </div>
        ))}
      </div>

      <p className="text-xs font-medium text-muted-foreground">{label}</p>
    </div>
  );
}
