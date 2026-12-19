import type { FormEvent, ReactNode } from 'react'
import { ListToolbar, type ToolbarSort } from '@/components/management/ListToolbar'

interface BillingFiltersProps {
  label: string
  placeholder: string
  keyword: string
  maxLength: number
  onChange: (value: string) => void
  onSubmit: (event: FormEvent) => void
  onReset: () => void
  hasFilters: boolean
  /** Records that match, shown by the toolbar. Leave unset when the page shows its own count. */
  resultCount?: number
  tabs?: ReactNode
  sort?: ToolbarSort
  error?: string | null
  children?: ReactNode
}

/** Billing search + filters of the reception portal: the shared list toolbar with the billing test ids. */
export function BillingFilters({
  label, placeholder, keyword, maxLength, onChange, onSubmit, onReset, hasFilters, resultCount, tabs, sort, error, children,
}: BillingFiltersProps) {
  return (
    <ListToolbar
      label={label} placeholder={placeholder} searchMaxLength={maxLength}
      searchText={keyword} onSearchText={onChange} onSubmit={onSubmit} onClear={onReset}
      isFiltered={hasFilters} resultCount={resultCount} tabs={tabs} sort={sort} error={error}
      searchTestId="billing-keyword" submitTestId="billing-search" clearTestId="billing-reset"
    >
      {children}
    </ListToolbar>
  )
}
