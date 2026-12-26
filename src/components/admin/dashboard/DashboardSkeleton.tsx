import { Skeleton } from "@/components/ui/skeleton";

function UpcomingSkeleton() {
  return (
    <div className="dash-panel flex h-full flex-col rounded-[1.75rem] p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Skeleton className="h-5 w-36" />
          <Skeleton className="mt-2.5 h-4 w-44" />
        </div>
        <Skeleton className="h-7 w-20 rounded-full" />
      </div>
      <div className="mt-6 space-y-5">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="flex items-center gap-4">
            <div className="flex w-10 flex-col items-center gap-1.5">
              <Skeleton className="h-2.5 w-7" />
              <Skeleton className="h-6 w-7" />
              <Skeleton className="h-2.5 w-7" />
            </div>
            <div className="flex-1">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="mt-2 h-3.5 w-40" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DashboardBodySkeleton() {
  return (
    <div aria-hidden="true" className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="dash-today flex flex-col rounded-[1.75rem] p-5 sm:p-7 lg:col-span-8 lg:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <Skeleton className="h-7 w-52 bg-white/15" />
              <Skeleton className="mt-3 h-4 w-44 bg-white/10" />
            </div>
            <Skeleton className="h-8 w-40 rounded-full bg-white/10" />
          </div>
          <div className="mt-7 grid flex-1 grid-cols-2 gap-x-4 border-t border-white/10 pt-7 sm:gap-x-7">
            {Array.from({ length: 2 }).map((_, index) => (
              <div
                key={index}
                className={index === 1 ? "border-l border-white/10 pl-4 sm:pl-7" : ""}
              >
                <Skeleton className="h-4 w-20 bg-white/15" />
                <Skeleton className="mt-4 h-12 w-24 bg-white/15" />
                <Skeleton className="mt-3 h-4 w-32 bg-white/10" />
                <Skeleton className="mt-7 h-3 w-full max-w-[170px] bg-white/10" />
                <div className="mt-3 grid grid-cols-6 gap-1 sm:gap-1.5">
                  {Array.from({ length: 6 }).map((__, cell) => (
                    <Skeleton key={cell} className="h-7 rounded-lg bg-white/10 sm:h-8" />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="lg:col-span-4">
          <UpcomingSkeleton />
        </div>
      </div>

      <div className="dash-panel grid overflow-hidden rounded-[1.75rem] sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="border-b border-border/70 p-5 last:border-b-0 sm:p-6"
          >
            <Skeleton className="h-4 w-40" />
            <Skeleton className="mt-4 h-9 w-20" />
            <Skeleton className="mt-4 h-3.5 w-44" />
          </div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="dash-panel rounded-[1.75rem] p-5 sm:p-6 lg:col-span-8 lg:p-7">
          <div className="flex items-start justify-between gap-3">
            <div>
              <Skeleton className="h-5 w-48" />
              <Skeleton className="mt-2.5 h-4 w-64" />
            </div>
            <Skeleton className="h-8 w-36 rounded-full" />
          </div>
          <div className="mt-8 flex h-[236px] items-end gap-2 border-b border-border/75 pb-1">
            {[38, 52, 44, 66, 58, 74, 48, 62, 82, 70, 92, 78].map(
              (height, index) => (
                <Skeleton
                  key={index}
                  className="flex-1 rounded-t-lg rounded-b-none"
                  style={{ height: `${height}%` }}
                />
              )
            )}
          </div>
          <div className="mt-6 flex gap-3 border-t border-border/70 pt-5">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-32" />
          </div>
        </div>
        <div className="dash-community rounded-[1.75rem] p-5 sm:p-6 lg:col-span-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <Skeleton className="h-5 w-32" />
              <Skeleton className="mt-2.5 h-4 w-48" />
            </div>
            <Skeleton className="h-6 w-24 rounded-full" />
          </div>
          <div className="mt-6 grid grid-cols-8 gap-1.5 sm:gap-2">
            {Array.from({ length: 32 }).map((_, index) => (
              <Skeleton
                key={index}
                className={`aspect-square rounded-[0.65rem] ${
                  [1, 4, 7, 9, 14, 18, 21, 26, 29].includes(index)
                    ? "bg-primary/35"
                    : "bg-card/70"
                }`}
              />
            ))}
          </div>
          <div className="mt-7 space-y-4 border-t border-primary/10 pt-5">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="flex items-center gap-3">
                <Skeleton className="h-3.5 w-8" />
                <Skeleton className="h-1.5 flex-1 rounded-full" />
                <Skeleton className="h-3.5 w-14" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function DashboardSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Cargando el panel de control"
      className="space-y-6"
    >
      <div aria-hidden="true" className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Skeleton className="mb-3 h-4 w-48" />
          <Skeleton className="h-10 w-64 max-w-full" />
          <Skeleton className="mt-3 h-4 w-80 max-w-full" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-9 w-28" />
          <Skeleton className="h-9 w-40" />
        </div>
      </div>
      <DashboardBodySkeleton />
    </div>
  );
}
