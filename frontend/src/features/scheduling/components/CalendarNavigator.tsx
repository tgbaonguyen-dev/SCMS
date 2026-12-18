import { ChevronLeft, ChevronRight } from 'lucide-react'
import { managementControl } from '@/components/management/managementPresentation'
import { Button } from '@/components/ui/Button'
import { DatePicker } from '@/components/ui/DatePicker'

const stepButton =
  'inline-flex size-10 shrink-0 cursor-pointer items-center justify-center text-text-secondary transition-colors hover:bg-white/[0.06] hover:text-text-primary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-orange'

/**
 * Previous / next period, "back to now" and "go to date", shared by the calendars.
 * The date field jumps as soon as a complete date is entered, so there is no separate button.
 */
export function CalendarNavigator({ unit, title, currentLabel, onPrevious, onNext, onCurrent, onJump }: {
  unit: 'Ngày' | 'Tuần' | 'Tháng'
  /** Text of the "back to now" button. Defaults to "{unit} này". */
  currentLabel?: string
  title: string
  onPrevious: () => void
  onNext: () => void
  onCurrent: () => void
  onJump: (dateIso: string) => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex items-stretch divide-x divide-border-default overflow-hidden rounded-lg border border-border-strong bg-bg-surface max-sm:w-full">
        <button type="button" aria-label={`${unit} trước`} title={`${unit} trước`} className={stepButton} onClick={onPrevious}>
          <ChevronLeft className="size-4" aria-hidden="true" />
        </button>
        <p role="status" className="flex min-w-[168px] grow items-center justify-center whitespace-nowrap px-3 text-sm font-semibold tabular-nums text-text-primary">
          {title}
        </p>
        <button type="button" aria-label={`${unit} sau`} title={`${unit} sau`} className={stepButton} onClick={onNext}>
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
      </div>
      <Button variant="secondary" className="min-h-10 px-3 py-2" onClick={onCurrent}>{currentLabel ?? `${unit} này`}</Button>
      <DatePicker aria-label="Đi tới ngày" placeholder="Đi tới ngày" className={`${managementControl} w-[164px]`}
        onChange={(event) => { if (event.target.value) onJump(event.target.value) }} />
    </div>
  )
}
