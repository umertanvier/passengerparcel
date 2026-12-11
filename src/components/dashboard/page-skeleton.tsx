export function PageSkeleton() {
  return (
    <div className="animate-pulse space-y-4" aria-busy="true" aria-label="Loading">
      <div className="h-9 w-64 rounded-lg bg-muted" />
      <div className="h-5 w-96 max-w-full rounded bg-muted" />
      <div className="h-40 rounded-3xl bg-muted" />
    </div>
  );
}
