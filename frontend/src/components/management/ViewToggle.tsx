import { LayoutGrid, Table2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'

export type ListView = 'grid' | 'table'

/** Switches a list that has images between a card grid and the usual table. */
export function ViewToggle({ value, onChange }: { value: ListView; onChange: (value: ListView) => void }) {
  return (
    <div role="group" aria-label="Kiểu hiển thị" className="flex gap-1">
      <Button size="sm" variant={value === 'grid' ? 'primary' : 'secondary'} aria-pressed={value === 'grid'}
        onClick={() => onChange('grid')}>
        <LayoutGrid className="size-4" aria-hidden="true" />
        Lưới
      </Button>
      <Button size="sm" variant={value === 'table' ? 'primary' : 'secondary'} aria-pressed={value === 'table'}
        onClick={() => onChange('table')}>
        <Table2 className="size-4" aria-hidden="true" />
        Bảng
      </Button>
    </div>
  )
}
