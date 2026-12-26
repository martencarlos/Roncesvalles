import { Skeleton } from "@/components/ui/skeleton";

export function ActivityBodySkeleton() {
  return (
    <div aria-hidden="true" className="space-y-5 sm:space-y-6">
      <div className="activity-dock rounded-[1.75rem] p-5 sm:p-7">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <Skeleton className="h-10 w-28 bg-white/15" />
            <Skeleton className="mt-3 h-4 w-52 bg-white/10" />
          </div>
          <div className="w-full lg:max-w-[520px]">
            <Skeleton className="h-12 w-full rounded-2xl bg-white/10" />
            <Skeleton className="mt-3 h-3 w-64 max-w-full bg-white/10" />
          </div>
        </div>
        <div className="mt-6 flex gap-2 border-t border-white/10 pt-5">
          {Array.from({ length: 5 }).map((_, index) => (
            <Skeleton key={index} className="h-10 w-28 shrink-0 rounded-full bg-white/10" />
          ))}
        </div>
      </div>

      <div className="activity-panel rounded-[1.75rem] p-5 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index}>
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="mt-2.5 h-10 w-full rounded-xl" />
            </div>
          ))}
        </div>
      </div>

      <div className="activity-panel overflow-hidden rounded-[1.75rem]">
        <div className="flex items-start justify-between gap-4 border-b border-border/75 px-5 py-5 sm:px-6">
          <div>
            <Skeleton className="h-5 w-32" />
            <Skeleton className="mt-2.5 h-3.5 w-52" />
          </div>
          <Skeleton className="h-8 w-24 rounded-full" />
        </div>
        {Array.from({ length: 5 }).map((_, index) => (
          <div
            key={index}
            className="flex gap-4 border-b border-border/60 px-5 py-4 last:border-b-0 sm:px-6"
          >
            <Skeleton className="size-9 shrink-0 rounded-[0.85rem]" />
            <div className="min-w-0 flex-1">
              <div className="flex justify-between gap-3">
                <Skeleton className="h-4 w-36" />
                <Skeleton className="h-3.5 w-10" />
              </div>
              <Skeleton className="mt-2.5 h-3.5 w-full max-w-xl" />
              <Skeleton className="mt-2 h-3.5 w-2/3 max-w-md" />
              <div className="mt-3 flex gap-2">
                <Skeleton className="h-5 w-28 rounded-full" />
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ActivitySkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Cargando el registro de actividad"
      className="space-y-5 sm:space-y-6"
    >
      <div aria-hidden="true" className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Skeleton className="mb-3 h-4 w-40" />
          <Skeleton className="h-10 w-52 max-w-full" />
          <Skeleton className="mt-3 h-4 w-96 max-w-full" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-9 w-44 rounded-full" />
          <Skeleton className="h-9 w-28 rounded-full" />
        </div>
      </div>
      <ActivityBodySkeleton />
    </div>
  );
}
