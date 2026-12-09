import { CatalogField } from '@/features/catalog/components/CatalogControls'
import { maskTimeInput, maskVnDateInput } from '@/utils/date'

interface MaskedFieldProps {
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  required?: boolean
  disabled?: boolean
}

/** Vietnamese 'dd/mm/yyyy' date entry. Parse with `vnDisplayToIsoDate`. */
export function DateTextField({ label, value, onChange, error, required, disabled }: MaskedFieldProps) {
  return (
    <CatalogField label={label} required={required} error={error}>
      {(field) => (
        <input {...field} inputMode="numeric" autoComplete="off" placeholder="dd/mm/yyyy" value={value}
          disabled={disabled} onChange={(event) => onChange(maskVnDateInput(event.target.value))} />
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
