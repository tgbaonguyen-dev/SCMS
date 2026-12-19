import type { ReactNode } from 'react'
import { PremiumDivider } from './PremiumDivider'
import { cn } from '@/utils/cn'

export function PageHeader({ title, description, actions, className }: {
  title: string
  description?: string
  actions?: ReactNode
  className?: string
}) {
  return (
    <header className={cn('flex min-w-0 flex-col gap-3', className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-page-heading font-bold text-text-primary [overflow-wrap:anywhere]">{title}</h1>
          {description && <p className="mt-1 text-sm text-text-secondary">{description}</p>}
        </div>
        {actions && <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div>}
      </div>
      <PremiumDivider />
    </header>
  )
}
