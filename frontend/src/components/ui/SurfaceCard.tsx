import type { HTMLAttributes } from 'react'
import { cn } from '@/utils/cn'

export function SurfaceCard({ className, ...props }: HTMLAttributes<HTMLElement>) {
  return <section {...props} className={cn('min-w-0 rounded-xl border border-border-default bg-bg-card p-4 sm:p-6', className)} />
}
