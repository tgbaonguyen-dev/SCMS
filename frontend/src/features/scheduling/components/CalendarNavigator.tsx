import { useState, type FormEvent } from 'react'
import { managementControl } from '@/components/management/managementPresentation'
import { Button } from '@/components/ui/Button'
import { maskVnDateInput, vnDisplayToIsoDate } from '@/utils/date'

/** Previous / current / next period and "go to date", shared by the staff calendars. */
export function CalendarNavigator({ unit, title, onPrevious, onNext, onCurrent, onJump }: {
  unit: 'Tuần' | 'Tháng'
  title: string
  onPrevious: () => void
  onNext: () => void
  onCurrent: () => void
  onJump: (dateIso: string) => void
}) {
  const [text, setText] = useState('')
  const [invalid, setInvalid] = useState(false)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const date = vnDisplayToIsoDate(text)
    setInvalid(!date)
    if (date) onJump(date)
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" className="px-3 py-2.5" onClick={onPrevious}>{unit} trước</Button>
        <p role="status" className="text-sm font-semibold text-text-primary max-sm:order-first max-sm:w-full">{title}</p>
        <Button variant="secondary" className="px-3 py-2.5" onClick={onNext}>{unit} sau</Button>
        <Button variant="ghost" className="px-3 py-2.5" onClick={onCurrent}>{unit} này</Button>
      </div>
      <form noValidate onSubmit={submit} className="flex items-center gap-2">
        <input aria-label="Đi tới ngày" placeholder="dd/mm/yyyy" inputMode="numeric" aria-invalid={invalid}
          className={`${managementControl} w-[140px] ${invalid ? 'border-status-danger' : ''}`} value={text}
          onChange={(event) => { setText(maskVnDateInput(event.target.value)); setInvalid(false) }} />
        <Button type="submit" variant="secondary" className="px-3 py-2.5">Đi tới</Button>
      </form>
    </div>
  )
}
