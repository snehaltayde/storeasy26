import { Skeleton } from "@/components/ui/skeleton";

// The dashboard while its numbers load (Phase 2 line 1): shaped like the page,
// the header, four numbers, the queue and chart beside the store card and the Publishing card.
export default function DashboardLoading() {
  return (
    <div aria-busy="true" aria-label="Loading your dashboard" data-dashboard="loading" className="space-y-4">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <Skeleton className="h-8 w-56" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-26 rounded-card" />
        ))}
      </div>
      <Skeleton className="h-4 w-2/3" />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-4">
          <Skeleton className="h-32 rounded-card" />
          <Skeleton className="h-64 rounded-card" />
        </div>
        <div className="space-y-4">
          <Skeleton className="h-40 rounded-card" />
          {/* the Publishing card: a title and three short groups */}
          <div className="space-y-4 rounded-card border border-border p-4" data-dashboard="publishing-loading">
            <Skeleton className="h-5 w-28" />
            {[3, 1, 2].map((n, g) => (
              <div key={g} className="space-y-2">
                <Skeleton className="h-3.5 w-32" />
                {Array.from({ length: n }, (_, i) => (
                  <div key={i} className="flex items-center gap-3">
                    <Skeleton className="h-4 flex-1" />
                    <Skeleton className="h-5 w-24 rounded-full" />
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
