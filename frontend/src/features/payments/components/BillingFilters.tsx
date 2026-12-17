import { PortalSearchField, filterRow, filterDivider } from '@/components/ui/PortalFilters'
import type { FormEvent, ReactNode } from 'react'
import { Button } from '@/components/ui/Button'

interface BillingFiltersProps {
  label: string
  placeholder: string
  keyword: string
  maxLength: number
  onChange: (value: string) => void
  onSubmit: (event: FormEvent) => void
  onReset: () => void
  hasFilters: boolean
  children: ReactNode
}

export function BillingFilters({
  label, placeholder, keyword, maxLength, onChange, onSubmit, onReset, hasFilters, children,
}: BillingFiltersProps) {
  return (
    <form className={`${filterRow} ${filterDivider}`} onSubmit={onSubmit}>
      <PortalSearchField label={label} data-testid="billing-keyword" maxLength={maxLength}
        value={keyword} onChange={event => onChange(event.target.value)} placeholder={placeholder} />
      {children}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" data-testid="billing-search">Tìm</Button>
        {hasFilters && <Button type="button" variant="secondary" data-testid="billing-reset" onClick={onReset}>Xóa bộ lọc</Button>}
      </div>
    </form>
  )
}
