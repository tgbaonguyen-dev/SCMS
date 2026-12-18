import { useState, type FormEvent } from 'react'
import { managementControl } from '@/components/management/managementPresentation'
import { Button } from '@/components/ui/Button'
import { DatePicker } from '@/components/ui/DatePicker'

/** Previous / current / next period and "go to date", shared by the staff calendars. */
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
  const [date, setDate] = useState('')
  const [invalid, setInvalid] = useState(false)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setInvalid(!date)
    if (date) onJump(date)
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" className="px-3 py-2.5" onClick={onPrevious}>{unit} trước</Button>
        <p role="status" className="text-sm font-semibold text-text-primary max-sm:order-first max-sm:w-full">{title}</p>
        <Button variant="secondary" className="px-3 py-2.5" onClick={onNext}>{unit} sau</Button>
        <Button variant="ghost" className="px-3 py-2.5" onClick={onCurrent}>{currentLabel ?? `${unit} này`}</Button>
      </div>
      <form onSubmit={submit} className="flex items-center gap-2">
        <DatePicker aria-label="Đi tới ngày" aria-invalid={invalid}
          className={`${managementControl} w-[164px] ${invalid ? 'border-status-danger' : ''}`} value={date}
          onChange={(event) => { setDate(event.target.value); setInvalid(false) }} />
        <Button type="submit" variant="secondary" className="px-3 py-2.5">Đi tới</Button>
      </form>
    </div>
  )
}
