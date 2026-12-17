import type { ComponentPropsWithoutRef } from 'react'
import { Search } from 'lucide-react'
import { managementControl } from '@/components/management/managementPresentation'

type SearchFieldProps = Omit<ComponentPropsWithoutRef<'input'>, 'type' | 'className'> & {
  label: string
}

export function PortalSearchField({ label, ...props }: SearchFieldProps) {
  return (
    <label className="portal-search grid min-w-0 flex-[1_1_240px] gap-1.5 text-xs text-text-secondary">
      Tìm kiếm
      <span className="relative">
        <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" />
        <input {...props} type="search" aria-label={label} className={`${managementControl} h-10 w-full pl-9 text-[13px]`} />
      </span>
    </label>
  )
}

export const filterPanel = 'flex min-w-0 flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-4 backdrop-blur-md'
export const filterRow = 'portal-filters flex min-w-0 flex-wrap items-end gap-3'
export const filterDivider = 'border-t border-border-divider pt-3'
export const filterTabs = 'portal-tabs flex flex-wrap items-center gap-2'
export const filterTab = 'cursor-pointer whitespace-nowrap rounded-lg border px-3.5 py-2 text-[13px] font-medium transition-colors border-white/[0.08] bg-[#0b0d12] text-text-secondary hover:border-white/[0.16] hover:text-text-primary aria-selected:border-brand-orange aria-selected:bg-brand-orange aria-selected:text-text-inverse aria-pressed:border-brand-orange aria-pressed:bg-brand-orange aria-pressed:text-text-inverse'
