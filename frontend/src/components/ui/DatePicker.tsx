import { useId, useMemo, useState, type AriaAttributes, type MouseEvent } from 'react'
import { Popover as BasePopover } from '@base-ui/react/popover'
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { maskVnDateInput, vnDisplayToIsoDate } from '@/utils/date'
import { cn } from '@/utils/cn'

const WEEKDAYS_VI = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const
const MONTHS_VI = [
  'Tháng 1',
  'Tháng 2',
  'Tháng 3',
  'Tháng 4',
  'Tháng 5',
  'Tháng 6',
  'Tháng 7',
  'Tháng 8',
  'Tháng 9',
  'Tháng 10',
  'Tháng 11',
  'Tháng 12',
] as const

export interface DatePickerChangeEvent {
  target: { value: string; name?: string }
  currentTarget: { value: string; name?: string }
}

export interface DatePickerProps extends AriaAttributes {
  id?: string
  name?: string
  value?: string
  defaultValue?: string
  min?: string
  max?: string
  onValueChange?: (value: string) => void
  onChange?: (event: DatePickerChangeEvent) => void
  onInvalidChange?: (invalid: boolean) => void
  placeholder?: string
  disabled?: boolean
  required?: boolean
  readOnly?: boolean
  title?: string
  className?: string
  popupClassName?: string
  'data-testid'?: string
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${pad2(monthIndex + 1)}-${pad2(day)}`
}

function parseIsoDate(iso: string | undefined): { year: number; month: number; day: number } | null {
  if (!iso) return null
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2]) - 1
  const day = Number(match[3])
  if (month < 0 || month > 11 || day < 1 || day > 31) return null
  const probe = new Date(year, month, day)
  if (probe.getFullYear() !== year || probe.getMonth() !== month || probe.getDate() !== day) {
    return null
  }
  return { year, month, day }
}

function formatDisplayVn(iso: string | undefined): string {
  const parsed = parseIsoDate(iso)
  if (!parsed) return ''
  return `${pad2(parsed.day)}/${pad2(parsed.month + 1)}/${parsed.year}`
}

function getTodayIso(): string {
  const now = new Date()
  return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate())
}

interface CalendarCell {
  iso: string
  day: number
  inCurrentMonth: boolean
  disabled: boolean
}

function buildCalendarGrid(
  year: number,
  month: number,
  min?: string,
  max?: string,
): CalendarCell[] {
  const firstDay = new Date(year, month, 1)
  // Monday-first offset: JS getDay() is 0=Sun..6=Sat -> 0=Mon..6=Sun
  const leading = (firstDay.getDay() + 6) % 7
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const prevMonthDays = new Date(year, month, 0).getDate()

  const cells: CalendarCell[] = []

  // Previous month tail
  const prevYear = month === 0 ? year - 1 : year
  const prevMonth = month === 0 ? 11 : month - 1
  for (let i = leading - 1; i >= 0; i--) {
    const day = prevMonthDays - i
    const iso = toIsoDate(prevYear, prevMonth, day)
    cells.push({
      iso,
      day,
      inCurrentMonth: false,
      disabled: Boolean((min && iso < min) || (max && iso > max)),
    })
  }

  // Current month
  for (let day = 1; day <= daysInMonth; day++) {
    const iso = toIsoDate(year, month, day)
    cells.push({
      iso,
      day,
      inCurrentMonth: true,
      disabled: Boolean((min && iso < min) || (max && iso > max)),
    })
  }

  // Next month head to fill 42 cells (6 rows) for stable height
  const nextYear = month === 11 ? year + 1 : year
  const nextMonth = month === 11 ? 0 : month + 1
  const remaining = 42 - cells.length
  for (let day = 1; day <= remaining; day++) {
    const iso = toIsoDate(nextYear, nextMonth, day)
    cells.push({
      iso,
      day,
      inCurrentMonth: false,
      disabled: Boolean((min && iso < min) || (max && iso > max)),
    })
  }

  return cells
}

export function DatePicker({
  id,
  name,
  value,
  defaultValue,
  min,
  max,
  onValueChange,
  onChange,
  onInvalidChange,
  placeholder = 'dd/mm/yyyy',
  disabled = false,
  required = false,
  readOnly = false,
  title,
  className,
  popupClassName,
  'data-testid': dataTestId,
  ...ariaProps
}: DatePickerProps) {
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue ?? '')
  const currentValue = value !== undefined ? value : uncontrolledValue
  const [draft, setDraft] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const errorId = useId()
  const [open, setOpen] = useState(false)
  const [viewMode, setViewMode] = useState<'days' | 'years'>('days')

  const todayIso = useMemo(() => getTodayIso(), [])
  const parsedCurrent = useMemo(() => parseIsoDate(currentValue), [currentValue])
  const parsedToday = useMemo(() => parseIsoDate(todayIso)!, [todayIso])

  const [viewYear, setViewYear] = useState(() => parsedCurrent?.year ?? parsedToday.year)
  const [viewMonth, setViewMonth] = useState(() => parsedCurrent?.month ?? parsedToday.month)

  const handleOpenChange = (nextOpen: boolean) => {
    if (disabled || readOnly) return
    if (nextOpen) {
      const anchor = parseIsoDate(currentValue) ?? parseIsoDate(min) ?? parsedToday
      setViewYear(anchor.year)
      setViewMonth(anchor.month)
      setViewMode('days')
    }
    setOpen(nextOpen)
  }

  const emitChange = (nextIso: string) => {
    setDraft(null)
    onInvalidChange?.(false)
    if (value === undefined) {
      setUncontrolledValue(nextIso)
    }
    onValueChange?.(nextIso)
    if (onChange) {
      const target = { value: nextIso, name }
      onChange({ target, currentTarget: target })
    }
  }

  const handleSelectDay = (iso: string) => {
    emitChange(iso)
    setOpen(false)
  }

  const handleClear = (event: MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()
    emitChange('')
  }

  const stepMonth = (delta: number) => {
    let nextMonth = viewMonth + delta
    let nextYear = viewYear
    if (nextMonth < 0) {
      nextMonth = 11
      nextYear -= 1
    } else if (nextMonth > 11) {
      nextMonth = 0
      nextYear += 1
    }
    setViewMonth(nextMonth)
    setViewYear(nextYear)
  }

  const cells = useMemo(
    () => buildCalendarGrid(viewYear, viewMonth, min, max),
    [viewYear, viewMonth, min, max],
  )

  const yearRange = useMemo(() => {
    const minYear = parseIsoDate(min)?.year ?? 1940
    const maxYear = parseIsoDate(max)?.year ?? Math.max(parsedToday.year + 10, 2035)
    const years: number[] = []
    for (let y = maxYear; y >= minYear; y--) {
      years.push(y)
    }
    return years
  }, [min, max, parsedToday.year])

  const todayDisabled = Boolean((min && todayIso < min) || (max && todayIso > max))
  const displayValue = formatDisplayVn(currentValue)
  const text = draft ?? displayValue
  const typedIso = vnDisplayToIsoDate(text)
  const error = !text || disabled || readOnly ? ''
    : !typedIso ? 'Nhập ngày hợp lệ theo định dạng dd/mm/yyyy.'
    : min && typedIso < min ? 'Chọn ngày từ ' + formatDisplayVn(min) + '.'
    : max && typedIso > max ? 'Chọn ngày đến ' + formatDisplayVn(max) + '.'
    : ''
  const showError = Boolean(error && (!editing || text.length === 10))

  return (
    <BasePopover.Root open={open} onOpenChange={handleOpenChange} modal={false}>
      <span
        className={cn(
          'inline-flex min-h-10 min-w-0 items-center gap-1 rounded-[7px] border border-white/10 bg-[#111113] px-3 py-2 text-sm text-text-primary transition-colors hover:border-white/20 focus-within:border-brand-orange focus-within:ring-2 focus-within:ring-brand-orange/20',
          className,
          disabled && 'cursor-not-allowed opacity-50',
          (showError || ariaProps['aria-invalid'] === true) && 'border-status-danger',
        )}
      >
        <input
          {...ariaProps}
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder={placeholder}
          value={text}
          title={title}
          disabled={disabled}
          readOnly={readOnly}
          required={required}
          data-testid={dataTestId}
          aria-invalid={showError || ariaProps['aria-invalid']}
          aria-describedby={showError ? errorId : ariaProps['aria-describedby']}
          ref={(input) => { input?.setCustomValidity(error) }}
          className="w-[10ch] min-w-0 flex-1 bg-transparent text-left tabular-nums outline-none placeholder:text-text-muted disabled:cursor-not-allowed"
          onFocus={() => setEditing(true)}
          onBlur={() => setEditing(false)}
          onChange={(event) => {
            const raw = event.currentTarget.value
            const next = parseIsoDate(raw) ? formatDisplayVn(raw) : maskVnDateInput(raw)
            const iso = vnDisplayToIsoDate(next)
            if (!next) emitChange('')
            else if (iso && (!min || iso >= min) && (!max || iso <= max)) emitChange(iso)
            else {
              if (required && currentValue) emitChange('')
              setDraft(next)
              onInvalidChange?.(true)
            }
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && draft !== null) {
              event.preventDefault()
              event.stopPropagation()
              setDraft(null)
              onInvalidChange?.(false)
            } else if (event.key === 'ArrowDown' && event.altKey) {
              event.preventDefault()
              handleOpenChange(true)
            } else if (event.key === 'Enter' && error) {
              event.preventDefault()
              event.currentTarget.reportValidity()
            }
          }}
        />
        {!required && !disabled && !readOnly && text && (
          <button
            type="button"
            aria-label="Xóa ngày"
            onClick={handleClear}
            className="inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded text-text-muted hover:bg-white/10 hover:text-text-primary"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        )}
        <BasePopover.Trigger
          type="button"
          disabled={disabled || readOnly}
          aria-label="Mở lịch"
          title="Mở lịch"
          className="inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded text-text-muted hover:text-brand-orange focus-visible:outline-brand-orange disabled:cursor-not-allowed data-[popup-open]:text-brand-orange"
        >
          <Calendar className="size-4" aria-hidden="true" />
        </BasePopover.Trigger>
      </span>
      {showError && <span id={errorId} role="alert" className="block text-xs text-status-danger">{error}</span>}
      {name && <input type="hidden" name={name} value={error ? '' : currentValue} disabled={disabled} />}

      <BasePopover.Portal>
        <BasePopover.Positioner
          side="bottom"
          align="start"
          sideOffset={6}
          collisionPadding={12}
          collisionAvoidance={{ side: 'flip', align: 'shift', fallbackAxisSide: 'none' }}
          className="z-[95] outline-none"
        >
          <BasePopover.Popup
            className={cn(
              'w-[296px] origin-[var(--transform-origin)] overflow-hidden rounded-[12px] border border-white/[0.12] bg-[#121215]/95 p-3.5 text-text-primary shadow-[0_24px_60px_-12px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.05)] backdrop-blur-xl outline-none transition-[opacity,transform] duration-150 ease-out data-[starting-style]:scale-[0.97] data-[starting-style]:opacity-0 data-[ending-style]:scale-[0.97] data-[ending-style]:opacity-0',
              popupClassName,
            )}
          >
            {/* Calendar Header */}
            <div className="mb-3 flex items-center justify-between gap-2">
              <button
                type="button"
                aria-label="Tháng trước"
                onClick={() => stepMonth(-1)}
                disabled={viewMode === 'years'}
                className="inline-flex size-8 cursor-pointer items-center justify-center rounded-[7px] border border-white/[0.08] bg-white/[0.03] text-text-secondary transition-colors hover:border-white/[0.16] hover:bg-white/[0.08] hover:text-text-primary disabled:pointer-events-none disabled:opacity-30"
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setViewMode((m) => (m === 'days' ? 'years' : 'days'))}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[7px] px-2.5 py-1.5 text-[13px] font-semibold text-text-primary transition-colors hover:bg-white/[0.08]"
              >
                <span>
                  {MONTHS_VI[viewMonth]}, {viewYear}
                </span>
                <ChevronDown
                  className={cn(
                    'size-3.5 text-text-muted transition-transform duration-150',
                    viewMode === 'years' && 'rotate-180 text-brand-orange',
                  )}
                  aria-hidden="true"
                />
              </button>

              <button
                type="button"
                aria-label="Tháng sau"
                onClick={() => stepMonth(1)}
                disabled={viewMode === 'years'}
                className="inline-flex size-8 cursor-pointer items-center justify-center rounded-[7px] border border-white/[0.08] bg-white/[0.03] text-text-secondary transition-colors hover:border-white/[0.16] hover:bg-white/[0.08] hover:text-text-primary disabled:pointer-events-none disabled:opacity-30"
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </button>
            </div>

            {viewMode === 'years' ? (
              <div className="flex flex-col gap-3">
                {/* Month selector pills */}
                <div className="grid grid-cols-4 gap-1">
                  {MONTHS_VI.map((label, idx) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => {
                        setViewMonth(idx)
                        setViewMode('days')
                      }}
                      className={cn(
                        'cursor-pointer rounded-[6px] py-1.5 text-[12px] font-medium transition-colors',
                        idx === viewMonth
                          ? 'bg-brand-orange text-black font-semibold'
                          : 'text-text-secondary hover:bg-white/[0.08] hover:text-text-primary',
                      )}
                    >
                      Thg {idx + 1}
                    </button>
                  ))}
                </div>

                {/* Year scroll grid */}
                <div className="max-h-[168px] overflow-y-auto border-t border-white/[0.08] pt-2.5">
                  <div className="grid grid-cols-4 gap-1">
                    {yearRange.map((y) => (
                      <button
                        key={y}
                        type="button"
                        onClick={() => {
                          setViewYear(y)
                          setViewMode('days')
                        }}
                        className={cn(
                          'cursor-pointer rounded-[6px] py-1.5 text-[12px] tabular-nums transition-colors',
                          y === viewYear
                            ? 'bg-brand-orange/[0.16] font-semibold text-brand-orange ring-1 ring-inset ring-brand-orange/50'
                            : 'text-text-secondary hover:bg-white/[0.08] hover:text-text-primary',
                        )}
                      >
                        {y}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <>
                {/* Weekday headers */}
                <div className="mb-1.5 grid grid-cols-7 text-center">
                  {WEEKDAYS_VI.map((day) => (
                    <span
                      key={day}
                      className="select-none py-1 text-[11px] font-semibold uppercase tracking-[0.04em] text-text-muted"
                    >
                      {day}
                    </span>
                  ))}
                </div>

                {/* Day grid */}
                <div className="grid grid-cols-7 gap-0.5">
                  {cells.map((cell) => {
                    const isSelected = cell.iso === currentValue
                    const isToday = cell.iso === todayIso
                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        disabled={cell.disabled}
                        onClick={() => handleSelectDay(cell.iso)}
                        className={cn(
                          'inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[8px] text-[13px] tabular-nums transition-all duration-100',
                          !cell.inCurrentMonth && !isSelected && 'text-text-muted/35 hover:text-text-muted/70',
                          cell.inCurrentMonth && !isSelected && 'text-text-secondary hover:bg-white/[0.08] hover:text-text-primary',
                          isToday && !isSelected && 'font-semibold text-brand-orange ring-1 ring-inset ring-brand-orange/45',
                          isSelected &&
                            'bg-brand-orange font-semibold text-black shadow-[0_0_16px_rgba(255,122,0,0.35)]',
                          cell.disabled && 'pointer-events-none opacity-25',
                        )}
                      >
                        {cell.day}
                      </button>
                    )
                  })}
                </div>
              </>
            )}

            {/* Footer */}
            <div className="mt-3 flex items-center justify-between border-t border-white/[0.08] pt-2.5">
              <button
                type="button"
                disabled={todayDisabled}
                onClick={() => handleSelectDay(todayIso)}
                className="cursor-pointer rounded-[6px] px-2.5 py-1 text-[12px] font-medium text-brand-orange transition-colors hover:bg-brand-orange/[0.12] disabled:pointer-events-none disabled:opacity-35"
              >
                Hôm nay
              </button>
              {!required && currentValue ? (
                <button
                  type="button"
                  onClick={() => {
                    emitChange('')
                    setOpen(false)
                  }}
                  className="cursor-pointer rounded-[6px] px-2.5 py-1 text-[12px] font-medium text-text-muted transition-colors hover:bg-white/[0.06] hover:text-text-primary"
                >
                  Xóa
                </button>
              ) : (
                <span className="text-[11px] tabular-nums text-text-muted">
                  {displayValue || 'Chưa chọn'}
                </span>
              )}
            </div>
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  )
}
