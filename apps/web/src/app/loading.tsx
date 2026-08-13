export default function Loading() {
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8 md:px-6" role="status" aria-label="Loading">
      <div className="h-8 w-48 animate-pulse rounded-lg bg-surface-container-high" />
      <div className="h-32 animate-pulse rounded-xl bg-surface-container-high/70" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="h-40 animate-pulse rounded-xl bg-surface-container-high/70" />
        <div className="h-40 animate-pulse rounded-xl bg-surface-container-high/70" />
        <div className="h-40 animate-pulse rounded-xl bg-surface-container-high/70" />
      </div>
    </div>
  );
}
