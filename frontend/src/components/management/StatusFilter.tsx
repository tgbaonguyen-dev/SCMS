import { Select } from '@/components/ui/Select'
import { ToolbarField } from './ToolbarControls'
import { managementControl } from './managementPresentation'
import { ManagementFilters } from './ManagementTable'

/** Up to this many statuses are shown as buttons; a longer list opens as a dropdown. */
const MAX_BUTTON_OPTIONS = 3

/**
 * Status filter of a list. A short list is one button per status; a longer one is a dropdown so the
 * toolbar stays compact. The empty value means "all".
 */
export function StatusFilter({ label, title = 'Trạng thái', value, onChange, options }: {
  /** Accessible name of the control, e.g. "Trạng thái gói". */
  label: string
  /** Visible name above the control. */
  title?: string
  value: string
  onChange: (value: string) => void
  options: readonly { value: string; label: string }[]
}) {
  const statuses = options.filter((option) => option.value !== '')
  if (statuses.length > MAX_BUTTON_OPTIONS) {
    return (
      <ToolbarField label={title}>
        <Select aria-label={label} className={managementControl} value={value} onValueChange={onChange}>
          <option value="">Tất cả {title.toLowerCase()}</option>
          {statuses.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </Select>
      </ToolbarField>
    )
  }
  return (
    <ToolbarField label={title}>
      <ManagementFilters<string> label={label} value={value} onChange={onChange}
        options={[{ value: '', label: 'Tất cả' }, ...statuses]} />
    </ToolbarField>
  )
}
