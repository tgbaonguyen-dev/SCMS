import { DatePicker } from '@/components/ui/DatePicker'
import { CatalogField } from '@/features/catalog/components/CatalogControls'
import { formatDateVn, maskTimeInput, vnDisplayToIsoDate } from '@/utils/date'

interface MaskedFieldProps {
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  required?: boolean
  disabled?: boolean
}

/** Vietnamese 'dd/mm/yyyy' date picker. Parse with `vnDisplayToIsoDate`. */
export function DateTextField({ label, value, onChange, error, required, disabled }: MaskedFieldProps) {
  const isoValue = vnDisplayToIsoDate(value) ?? ''
  return (
    <CatalogField label={label} required={required} error={error}>
      {(field) => (
        <DatePicker
          {...field}
          required={required}
          disabled={disabled}
          value={isoValue}
          onValueChange={(nextIso) => onChange(nextIso ? formatDateVn(nextIso) : '')}
        />
      )}
    </CatalogField>
  )
}

/** 24-hour 'HH:mm' entry. Native time inputs follow the browser locale and may show AM/PM. */
export function TimeTextField({ label, value, onChange, error, required, disabled }: MaskedFieldProps) {
  return (
    <CatalogField label={label} required={required} error={error}>
      {(field) => (
        <input {...field} inputMode="numeric" autoComplete="off" placeholder="HH:mm" value={value}
          disabled={disabled} onChange={(event) => onChange(maskTimeInput(event.target.value))} />
      )}
    </CatalogField>
  )
}
