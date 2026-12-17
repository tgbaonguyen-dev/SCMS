import { useState } from 'react'
import { Popover as BasePopover } from '@base-ui/react/popover'
import { Clock } from 'lucide-react'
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
  min?: string
  max?: string
}

const TIME_SLOTS: readonly string[] = Array.from({ length: 32 }, (_, index) => {
  const totalMinutes = 6 * 60 + index * 30 // 06:00 -> 21:30
  const hour = String(Math.floor(totalMinutes / 60)).padStart(2, '0')
  const minute = String(totalMinutes % 60).padStart(2, '0')
  return `${hour}:${minute}`
})

/** Vietnamese 'dd/mm/yyyy' date picker. Parse with `vnDisplayToIsoDate`. */
export function DateTextField({ label, value, onChange, error, required, disabled, min, max }: MaskedFieldProps) {
  const isoValue = vnDisplayToIsoDate(value) ?? ''
  return (
    <CatalogField label={label} required={required} error={error}>
      {(field) => (
        <DatePicker
          {...field}
          required={required}
          disabled={disabled}
          min={min}
          max={max}
          value={isoValue}
          onValueChange={(nextIso) => onChange(nextIso ? formatDateVn(nextIso) : '')}
        />
      )}
    </CatalogField>
  )
}

/** 24-hour 'HH:mm' entry with a quick 30-minute slot popover. Typing works directly as plain text. */
export function TimeTextField({ label, value, onChange, error, required, disabled }: MaskedFieldProps) {
  const [open, setOpen] = useState(false)

  return (
    <CatalogField label={label} required={required} error={error}>
      {(field) => (
        <BasePopover.Root open={open} onOpenChange={(next) => !disabled && setOpen(next)}>
          <div className="relative flex items-center">
            <input
              {...field}
              inputMode="numeric"
              autoComplete="off"
              placeholder="HH:mm"
              value={value}
              disabled={disabled}
              className={`${field.className} pr-9 tabular-nums`}
              onChange={(event) => onChange(maskTimeInput(event.target.value))}
            />
            <BasePopover.Trigger
              type="button"
              disabled={disabled}
              aria-label={`Chọn ${label.toLowerCase()}`}
              className="absolute right-2.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded text-text-muted transition-colors hover:text-text-primary focus-visible:outline-2 focus-visible:outline-brand-orange disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Clock className="h-4 w-4" aria-hidden="true" />
            </BasePopover.Trigger>
          </div>
          <BasePopover.Portal>
            <BasePopover.Positioner sideOffset={6} align="end" className="z-50">
              <BasePopover.Popup className="w-[156px] rounded-lg border border-white/[0.1] bg-[#14161c] p-1.5 shadow-xl outline-none">
                <div className="grid max-h-[224px] grid-cols-2 gap-1 overflow-y-auto pr-0.5">
                  {TIME_SLOTS.map((slot) => {
                    const active = value === slot
                    return (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => {
                          onChange(slot)
                          setOpen(false)
                        }}
                        className={`cursor-pointer rounded-md px-2 py-1.5 text-center font-mono text-xs tabular-nums transition-colors ${
                          active
                            ? 'bg-brand-orange font-semibold text-[#09090b]'
                            : 'text-text-secondary hover:bg-white/[0.06] hover:text-text-primary'
                        }`}
                      >
                        {slot}
                      </button>
                    )
                  })}
                </div>
              </BasePopover.Popup>
            </BasePopover.Positioner>
          </BasePopover.Portal>
        </BasePopover.Root>
      )}
    </CatalogField>
  )
}
