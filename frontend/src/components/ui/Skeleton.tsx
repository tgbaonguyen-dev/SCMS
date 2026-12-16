import { cn } from '@/utils/cn'

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn('kinetra-skeleton rounded-[5px]', className)} />
}

/**
 * Full-page Suspense / route transition skeleton matching Kinetra portal architecture.
 */
export function PageLoadingSkeleton({ label = 'Đang tải trang…' }: { label?: string }) {
  return (
    <div role="status" className="flex w-full flex-col gap-6 py-2">
      <span className="sr-only">{label}</span>
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
        <Skeleton className="h-8 w-64 max-w-full" />
        <div className="flex gap-2">
          <Skeleton className="h-10 w-28" />
          <Skeleton className="h-10 w-36" />
        </div>
      </div>
      <KpiGridSkeleton count={4} />
      <TableCardSkeleton columns={5} rows={5} />
    </div>
  )
}

/**
 * KPI strip skeleton (2–4 cards).
 */
export function KpiGridSkeleton({ count = 4 }: { count?: 2 | 3 | 4 }) {
  return (
    <div
      role="status"
      className={cn(
        'grid grid-cols-1 gap-4 md:grid-cols-2',
        count === 4 && 'xl:grid-cols-4',
        count === 3 && 'sm:grid-cols-3',
      )}
    >
      <span className="sr-only">Đang tải chỉ số...</span>
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="flex flex-col justify-between gap-4 rounded-[8px] border border-white/[0.07] bg-[#0e0e0e] p-5"
        >
          <Skeleton className="h-3 w-28" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-8 w-32" />
            <Skeleton className="h-3 w-44 max-w-full" />
          </div>
          <div className="border-t border-white/[0.06] pt-3">
            <Skeleton className="h-3 w-36 max-w-full" />
          </div>
        </div>
      ))}
    </div>
  )
}

/**
 * Realistic multi-column shimmer rows inside a <tbody> (used by ManagementTableState).
 */
export function TableBodySkeleton({
  columns,
  rows = 5,
}: {
  columns: number
  rows?: number
}) {
  return (
    <>
      <tr className="sr-only">
        <td colSpan={columns}>
          <span role="status">Đang tải dữ liệu</span>
        </td>
      </tr>
      {Array.from({ length: rows }).map((_, rowIdx) => (
        <tr key={rowIdx} aria-hidden="true" className="border-t border-white/[0.05]">
          {Array.from({ length: columns }).map((__, colIdx) => {
            const isFirst = colIdx === 0
            const isLast = colIdx === columns - 1 && columns > 2
            return (
              <td key={colIdx} className="px-5 py-3.5 align-middle">
                {isFirst ? (
                  <div className="flex flex-col gap-1.5">
                    <Skeleton className="h-3.5 w-36" />
                    <Skeleton className="h-2.5 w-24 opacity-70" />
                  </div>
                ) : isLast ? (
                  <div className="flex justify-end gap-1.5">
                    <Skeleton className="h-7 w-7 rounded-[6px]" />
                    <Skeleton className="h-7 w-7 rounded-[6px]" />
                  </div>
                ) : (
                  <Skeleton
                    className={cn(
                      'h-3.5',
                      (rowIdx + colIdx) % 3 === 0
                        ? 'w-28'
                        : (rowIdx + colIdx) % 2 === 0
                          ? 'w-20'
                          : 'w-24',
                    )}
                  />
                )}
              </td>
            )
          })}
        </tr>
      ))}
    </>
  )
}

/**
 * Full standalone Obsidian table shimmer card.
 */
export function TableCardSkeleton({
  columns = 5,
  rows = 5,
  label = 'Đang tải danh sách...',
}: {
  columns?: number
  rows?: number
  label?: string
}) {
  return (
    <div
      role="status"
      className="overflow-hidden rounded-[10px] border border-white/[0.08] bg-[#0e0e0e]"
    >
      <span className="sr-only">{label}</span>
      <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] bg-[#141414] px-5 py-3.5">
        {Array.from({ length: columns }).map((_, idx) => (
          <Skeleton key={idx} className={cn('h-3', idx === 0 ? 'w-28' : 'w-20')} />
        ))}
      </div>
      <div className="divide-y divide-white/[0.05]">
        {Array.from({ length: rows }).map((_, rowIdx) => (
          <div key={rowIdx} className="flex items-center justify-between gap-4 px-5 py-4">
            <div className="flex flex-col gap-1.5">
              <Skeleton className="h-3.5 w-40" />
              <Skeleton className="h-2.5 w-24 opacity-70" />
            </div>
            {Array.from({ length: Math.max(1, columns - 2) }).map((__, colIdx) => (
              <Skeleton
                key={colIdx}
                className={cn('hidden h-3.5 sm:block', colIdx % 2 === 0 ? 'w-24' : 'w-20')}
              />
            ))}
            <div className="flex gap-1.5">
              <Skeleton className="h-7 w-7 rounded-[6px]" />
              <Skeleton className="h-7 w-7 rounded-[6px]" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * Responsive card grid shimmer (Catalog, Plans, Rooms, Coaches).
 */
export function CardGridSkeleton({
  count = 3,
  columns = 3,
  label = 'Đang tải dữ liệu...',
}: {
  count?: number
  columns?: 2 | 3
  label?: string
}) {
  return (
    <div
      role="status"
      className={cn(
        'grid grid-cols-1 gap-5',
        columns === 3 ? 'md:grid-cols-2 lg:grid-cols-3' : 'md:grid-cols-2',
      )}
    >
      <span className="sr-only">{label}</span>
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="flex flex-col justify-between gap-5 rounded-[8px] border border-white/[0.08] bg-[#0e0e0e] p-6"
        >
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-4 w-20 rounded-full" />
            </div>
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3.5 w-5/6" />
          </div>
          <div className="flex items-center justify-between border-t border-white/[0.06] pt-4">
            <Skeleton className="h-7 w-28" />
            <Skeleton className="h-9 w-28" />
          </div>
        </div>
      ))}
    </div>
  )
}

/**
 * Detail / form / dialog panel skeleton.
 */
export function DetailPanelSkeleton({
  sections = 2,
  label = 'Đang tải chi tiết...',
}: {
  sections?: number
  label?: string
}) {
  return (
    <div role="status" className="flex flex-col gap-4">
      <span className="sr-only">{label}</span>
      {Array.from({ length: sections }).map((_, idx) => (
        <div
          key={idx}
          className="flex flex-col gap-3 rounded-[8px] border border-white/[0.08] bg-[#0e0e0e] p-5"
        >
          <Skeleton className="h-4 w-44" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
          <Skeleton className="h-3.5 w-3/4" />
        </div>
      ))}
    </div>
  )
}

/**
 * Stacked list rows shimmer (Notifications, Support Queue, AI History, Version History).
 */
export function ListRowsSkeleton({
  rows = 4,
  label = 'Đang tải danh sách...',
}: {
  rows?: number
  label?: string
}) {
  return (
    <div
      role="status"
      className="flex flex-col divide-y divide-white/[0.06] overflow-hidden rounded-[8px] border border-white/[0.08] bg-[#0e0e0e]"
    >
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="flex items-center justify-between gap-4 px-5 py-4">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-3 w-3/4 opacity-75" />
          </div>
          <Skeleton className="h-8 w-20 shrink-0" />
        </div>
      ))}
    </div>
  )
}
