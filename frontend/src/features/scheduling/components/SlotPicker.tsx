import { Button } from '@/components/ui/Button'
import { MANAGEMENT_PAGE_SIZE } from '@/features/management/managementQuery'
import { PaginatedRows } from '@/components/management/PaginatedRows'
import { useCallback, useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { listSessions, listSharedClasses } from '../api/classManagementApi'
import { listAll } from '@/features/catalog/api/catalogApi'
import { listRoomClosures, listHolidayClosures, vnDateTimeToIso } from '@/features/catalog/api/closureApi'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { sessionDurationError } from '../schemas/classValidation'
import type { OpeningHourEntry } from '@/features/reporting/types/manager.types'
import { addDaysIso, formatDateVn, timeToMinutes, todayIsoVn } from '@/utils/date'

export interface Slot {
  date: string
  start: string
  end: string
  roomId: number
}

interface Props {
  rooms: readonly { id: number; name: string; capacity: number }[]
  value: Slot
  coachId: number
  classId?: number
  excludeId?: number
  /** Earliest selectable date (ISO YYYY-MM-DD). Earlier days are shown disabled. */
  minDate?: string
  /** ISO weekdays (1=Mon..7=Sun) currently selected in the parent form, highlighted in day headers. */
  weekdays?: readonly number[]
  title?: string
  hint?: string
  onChange: (slot: Slot) => void
  blocked?: { start: number; end: number; roomId?: number }
  /** Slots already chosen for other sessions of the same plan. They are not saved yet, so the server does not know them. */
  reserved?: readonly ReservedSlot[]
  /** The center's opening hours; cells outside them are locked, as the server refuses them. */
  openingHours?: readonly OpeningHourEntry[]
}

export interface ReservedSlot {
  startsAt: number
  endsAt: number
  roomId: number
  coachId: number
  classId: number
  /** Names the session that holds the slot, e.g. "Yoga K01 · Buổi 3". */
  label: string
}

const SHORT_WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const

function isoWeekday(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number)
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return day === 0 ? 7 : day
}

type CellState =
  | { kind: 'available' }
  | { kind: 'conflict'; label: string }
  | { kind: 'muted'; label: string }

export function SlotPicker({
  rooms,
  value,
  coachId,
  classId,
  excludeId,
  minDate,
  weekdays,
  title,
  hint,
  onChange,
  blocked,
  reserved,
  openingHours,
}: Props) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const floorDate = minDate || todayIsoVn()
  const [windowStart, setWindowStart] = useState(() =>
    value.date && value.date >= floorDate ? value.date : floorDate,
  )
  const [trackedValueDate, setTrackedValueDate] = useState(value.date)

  // Only shift the visible 7-day window when the external date moves outside the current window.
  if (value.date !== trackedValueDate) {
    setTrackedValueDate(value.date)
    if (value.date && (value.date < windowStart || value.date > addDaysIso(windowStart, 6))) {
      setWindowStart(value.date < floorDate ? floorDate : value.date)
    }
  }

  const fromDate = windowStart
  const toDate = addDaysIso(fromDate, 6)
  const load = useCallback(async (signal: AbortSignal) => {
    const [sessions, closures, holidays, shared] = await Promise.all([
      listSessions({ fromDate, toDate }, signal),
      listAll((paging, inner) => listRoomClosures({ ...paging, fromDate, toDate }, inner), signal),
      listHolidayClosures(undefined, signal),
      classId ? listSharedClasses(classId, signal) : Array<number>(),
    ])
    return { sessions, closures, holidays, shared }
  }, [fromDate, toDate, classId])
  const { resource, retry } = useManagementQuery(load)

  if (resource.status === 'error') {
    return (
      <div className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#0b0d12] px-3.5 py-2.5 text-xs text-rose-300">
        <span>Không tải được lịch trống của phòng.</span>
        <Button size="sm" variant="secondary" onClick={retry}>
          Thử lại
        </Button>
      </div>
    )
  }
  if (resource.status !== 'ready') {
    return (
      <p role="status" className="rounded-lg border border-white/[0.08] bg-[#0b0d12] px-3.5 py-3 text-xs text-text-muted">
        Đang kiểm tra lịch phòng…
      </p>
    )
  }
  if (!value.date || timeToMinutes(value.start) === null || timeToMinutes(value.end) === null) {
    return (
      <p className="rounded-lg border border-white/[0.08] bg-[#0b0d12] px-3.5 py-3 text-xs text-text-muted">
        Chọn ngày, giờ bắt đầu và giờ kết thúc để xem lịch phòng.
      </p>
    )
  }
  const durationError = sessionDurationError(value.start, value.end)
  if (durationError) {
    return (
      <p role="alert" className="rounded-lg border border-rose-500/25 bg-[#0b0d12] px-3.5 py-2.5 text-xs text-rose-300">
        {durationError}
      </p>
    )
  }

  const { sessions, closures, holidays, shared } = resource.data
  const days = Array.from({ length: 7 }, (_, i) => addDaysIso(fromDate, i))
  const canStepBack = fromDate > floorDate

  function cellState(date: string, roomId: number): CellState {
    if (minDate && date < minDate) return { kind: 'muted', label: 'Từ mai' }
    const start = Date.parse(vnDateTimeToIso(date, value.start))
    const end = Date.parse(vnDateTimeToIso(date, value.end))
    if (start <= now) return { kind: 'muted', label: 'Đã qua' }
    if (holidays.some((h) => h.startDate <= date && h.endDate >= date)) {
      return { kind: 'muted', label: 'Ngày nghỉ' }
    }
    if (blocked && (!blocked.roomId || blocked.roomId === roomId) && blocked.start < end && blocked.end > start) {
      return { kind: 'muted', label: 'Khóa lịch' }
    }
    const rule = openingHours?.find((item) => item.day === isoWeekday(date))
    if (rule?.closed) return { kind: 'muted', label: 'Đóng cửa' }
    if (rule && (value.start < rule.open || value.end > rule.close)) return { kind: 'muted', label: 'Ngoài giờ' }
    if (
      closures.some(
        (c) =>
          c.roomId === roomId &&
          c.status === 'ACTIVE' &&
          Date.parse(c.startsAt) < end &&
          Date.parse(c.endsAt) > start,
      )
    ) {
      return { kind: 'conflict', label: 'Khóa phòng' }
    }
    const busy = sessions.filter(
      (s) =>
        s.id !== excludeId &&
        s.status !== 'CANCELLED' &&
        Date.parse(s.startsAt) < end &&
        Date.parse(s.endsAt) > start,
    )
    if (busy.some((s) => s.classId === classId)) return { kind: 'conflict', label: 'Trùng lớp' }
    const conflict = busy.find((s) => shared.includes(s.classId))
    if (conflict) return { kind: 'conflict', label: `Trùng HV · ${conflict.className}` }
    if (coachId > 0 && busy.some((s) => s.coachId === coachId)) return { kind: 'conflict', label: 'HLV bận' }
    if (busy.some((s) => s.roomId === roomId)) return { kind: 'conflict', label: 'Có lớp' }
    const taken = reserved?.filter((r) => r.startsAt < end && r.endsAt > start) ?? []
    const sameClass = taken.find((r) => classId !== undefined && r.classId === classId)
    if (sameClass) return { kind: 'conflict', label: `Trùng lớp · ${sameClass.label}` }
    const sameCoach = coachId > 0 ? taken.find((r) => r.coachId === coachId) : undefined
    if (sameCoach) return { kind: 'conflict', label: `HLV bận · ${sameCoach.label}` }
    const sameRoom = taken.find((r) => r.roomId === roomId)
    if (sameRoom) return { kind: 'conflict', label: `Đã xếp · ${sameRoom.label}` }
    return { kind: 'available' }
  }

  function stepWindow(deltaDays: number) {
    const target = addDaysIso(fromDate, deltaDays)
    setWindowStart(target < floorDate ? floorDate : target)
  }

  const hasAvailableSlot = rooms.some((room) =>
    days.some((day) => cellState(day, room.id).kind === 'available'),
  )
  const helperText =
    hint ?? (classId ? 'Hệ thống kiểm tra lại lịch học viên khi lưu.' : undefined)

  return (
    <section className="min-w-0 overflow-hidden rounded-lg border border-white/[0.08] bg-[#0b0d12] text-sm">
      {/* Quiet single-line header */}
      <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] px-3.5 py-2.5">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="font-sans text-[13px] font-medium text-text-primary">
            {title ?? 'Lịch trống theo phòng'}
          </span>
          <span className="font-mono text-xs tabular-nums text-text-muted">
            {value.start}–{value.end}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="font-mono text-xs tabular-nums text-text-muted">
            {formatDateVn(fromDate).slice(0, 5)} – {formatDateVn(toDate).slice(0, 5)}
          </span>
          <button
            type="button"
            disabled={!canStepBack}
            onClick={() => stepWindow(-7)}
            aria-label="Xem 7 ngày trước"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-white/[0.08] text-text-secondary transition-colors hover:border-white/[0.18] hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => stepWindow(7)}
            aria-label="Xem 7 ngày sau"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-white/[0.08] text-text-secondary transition-colors hover:border-white/[0.18] hover:text-text-primary"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <PaginatedRows fixedPageSize={MANAGEMENT_PAGE_SIZE} rows={rooms}>
        {(pageRows) => (
          <div data-testid="slot-grid" className="max-h-72 overflow-x-auto">
            <div className="min-w-[500px] select-none divide-y divide-white/[0.06]">
              {/* Day header strip */}
              <div className="grid grid-cols-7 gap-1 bg-white/[0.02] px-3 py-2 text-center">
                {days.map((day) => {
                  const wd = isoWeekday(day)
                  const matchesWeekday = Boolean(weekdays?.length && weekdays.includes(wd))
                  return (
                    <div key={day} className="flex flex-col items-center">
                      <span
                        className={`text-xs leading-tight ${
                          matchesWeekday ? 'font-semibold text-brand-orange' : 'font-medium text-text-muted'
                        }`}
                      >
                        {SHORT_WEEKDAYS[wd - 1]}
                      </span>
                      <span
                        className={`mt-0.5 text-xs tabular-nums leading-tight ${
                          matchesWeekday ? 'font-medium text-text-primary' : 'text-text-muted'
                        }`}
                      >
                        {formatDateVn(day).slice(0, 5)}
                      </span>
                    </div>
                  )
                })}
              </div>

              {/* Flat room rows — quiet neutral tiles, single orange accent for selection */}
              {pageRows.map((room) => (
                <div key={room.id} className="space-y-2 px-3 py-2.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-sans text-xs font-medium text-text-primary">
                      {room.name}
                    </span>
                    <span className="shrink-0 font-sans text-xs tabular-nums text-text-muted">
                      {room.capacity} chỗ
                    </span>
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {days.map((day) => {
                      const state = cellState(day, room.id)
                      const disabled = state.kind !== 'available'
                      const selected = value.roomId === room.id && value.date === day && !disabled
                      const label = state.kind === 'available' ? (selected ? 'Đã chọn' : 'Trống') : state.label
                      const cellClasses = selected
                        ? 'border-brand-orange bg-brand-orange/15 font-semibold text-brand-orange cursor-pointer'
                        : state.kind === 'available'
                          ? 'border-white/[0.08] bg-white/[0.025] font-medium text-text-primary hover:border-white/[0.24] hover:bg-white/[0.06] cursor-pointer'
                          : state.kind === 'conflict'
                            ? 'border-transparent bg-white/[0.015] text-rose-300/75 cursor-not-allowed'
                            : 'border-transparent bg-transparent text-text-muted/50 cursor-not-allowed'

                      return (
                        <button
                          key={day}
                          type="button"
                          disabled={disabled}
                          aria-pressed={selected}
                          aria-label={[room.name, formatDateVn(day), state.kind === 'available' ? 'Chọn' : state.label].join(' ')}
                          title={state.kind === 'available' ? `Chọn ${room.name} ngày ${formatDateVn(day)}` : state.label}
                          className={`flex min-h-9 w-full items-center justify-center gap-1.5 rounded-md border px-1 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-orange ${cellClasses}`}
                          onClick={() => onChange({ ...value, date: day, roomId: room.id })}
                        >
                          {state.kind === 'available' && !selected && (
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" aria-hidden="true" />
                          )}
                          <span className="whitespace-normal wrap-anywhere">{label}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </PaginatedRows>

      {!rooms.length && (
        <p className="border-t border-white/[0.06] px-3.5 py-2.5 text-xs text-text-muted">
          Không có phòng phù hợp với khóa học và sĩ số này.
        </p>
      )}
      {!!rooms.length && !hasAvailableSlot && (
        <p role="status" className="border-t border-white/[0.06] px-3.5 py-2.5 text-xs text-amber-300">
          Không còn phòng trống trong 7 ngày này ở khung giờ {value.start}–{value.end}.
        </p>
      )}
      {helperText && (
        <p className="border-t border-white/[0.06] px-3.5 py-2 text-xs text-text-muted">{helperText}</p>
      )}
    </section>
  )
}
