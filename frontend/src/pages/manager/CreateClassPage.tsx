import { PaginatedRows } from '@/components/management/PaginatedRows'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementHeading } from '@/components/management/ManagementTable'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/config/routes'
import { listAll, listCourses } from '@/features/catalog/api/catalogApi'
import { CatalogField } from '@/features/catalog/components/CatalogControls'
import { describeError } from '@/features/catalog/hooks/useCatalogMutation'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import {
  createClass,
  getEligibleRooms,
  listClasses,
  listActiveCoaches,
  listSessions,
  previewSchedule,
} from '@/features/scheduling/api/classManagementApi'
import { formatDateTimeVn } from '@/utils/date'
import { listHolidayClosures, listRoomClosures } from '@/features/catalog/api/closureApi'
import { DateTextField, TimeTextField } from '@/features/scheduling/components/ScheduleFields'
import {
  parseClassSize,
  validateClassDraft,
  type ClassDraft,
  type ClassDraftErrors,
} from '@/features/scheduling/schemas/classValidation'
import type { CreateClassInput, PreviewScheduleInput, SchedulePreview } from '@/features/scheduling/types/classManagement.types'
import { formatSessionSlot, shortTime, WEEKDAYS } from '@/features/scheduling/utils/classSchedule'
import {
  DURATION_PRESETS,
  groupBusySlotsByPattern,
  mergeSessionConflicts,
  minutesToTime,
  summarizePreviewConflicts,
  WEEKDAY_PRESETS,
} from '@/features/scheduling/utils/scheduleInsights'
import { useToast } from '@/hooks/useToast'
import { ApiError } from '@/lib/http/httpClient'
import { formatVndInput } from '@/utils/currency'
import { addDaysIso, formatDateVn, timeToMinutes, todayIsoVn, vnDisplayToIsoDate } from '@/utils/date'
import { Select } from '@/components/ui/Select'

const panel =
  'flex min-w-0 flex-col gap-4 rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-[22px] backdrop-blur-md'
const panelTitle =
  'border-b border-white/[0.07] pb-[12px] font-display text-[17px] font-bold tracking-[-0.01em] text-text-primary'

const EMPTY: ClassDraft = {
  courseId: '', name: '', coachId: '', maxStudents: '', price: '', roomId: '',
  startDate: '', days: [], startTime: '', endTime: '',
}

/** The inputs a schedule preview depends on. Name and price do not change the schedule. */
const scheduleKey = (draft: ClassDraft) => JSON.stringify([
  draft.courseId, draft.coachId, draft.roomId, draft.maxStudents, draft.startDate,
  [...draft.days].sort((a, b) => a - b), draft.startTime, draft.endTime,
])

type Preview = { key: string } & (
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: SchedulePreview }
)

export function CreateClassPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { showToast } = useToast()
  const [draft, setDraft] = useState(EMPTY)
  const [errors, setErrors] = useState<ClassDraftErrors>({})
  const [preview, setPreview] = useState<Preview>()
  const [roomDropped, setRoomDropped] = useState(false)
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<{ title: string; message: string; existingId?: number }>()
  const [sessionFilter, setSessionFilter] = useState<'all' | 'conflict' | 'valid'>('all')
  const previewRequest = useRef<AbortController | null>(null)
  const submitting = useRef(false)
  const mounted = useRef(true)
  // A create request was sent and its answer never arrived.
  const unconfirmed = useRef(false)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      previewRequest.current?.abort()
    }
  }, [])

  const loadCourses = useCallback((signal: AbortSignal) =>
    listAll((query, inner) => listCourses({ ...query, status: 'ACTIVE' }, inner), signal), [])
  const courses = useManagementQuery(loadCourses)
  const coaches = useManagementQuery(listActiveCoaches)
  const courseList = courses.resource.status === 'ready' ? courses.resource.data : undefined
  const coachList = coaches.resource.status === 'ready' ? coaches.resource.data : undefined
  const course = courseList?.find((item) => String(item.id) === draft.courseId)

  const eligibleCoaches = coachList?.filter(c => course && c.sportIds.includes(course.sportId))
  const courseId = Number(draft.courseId) || 0
  const classSize = parseClassSize(draft.maxStudents)
  // A new loader for every course or size, so an older room list can never be shown for the new one.
  const loadRooms = useCallback(
    (signal: AbortSignal) => getEligibleRooms(courseId, classSize!, signal), [courseId, classSize])
  const rooms = useManagementQuery(courseId && classSize ? loadRooms : undefined, { auxiliary: true })
  const roomList = rooms.resource.status === 'ready' ? rooms.resource.data : undefined
  const room = roomList?.find((item) => String(item.id) === draft.roomId)

  // Show upcoming busy slots of the selected room starting from the chosen start date (or tomorrow).
  const tomorrowIso = addDaysIso(todayIsoVn(), 1)
  const startDateIso = vnDisplayToIsoDate(draft.startDate)
  const roomWindowStart = startDateIso ?? tomorrowIso
  const roomWindowEnd = addDaysIso(roomWindowStart, 6)
  const loadRoomBusy = useCallback(
    (signal: AbortSignal) =>
      Promise.all([
        listSessions({ roomId: room!.id, fromDate: roomWindowStart, toDate: roomWindowEnd }, signal),
        listAll((paging, inner) => listRoomClosures({ ...paging, fromDate: roomWindowStart, toDate: roomWindowEnd }, inner), signal),
        listHolidayClosures(undefined, signal),
      ]).then(([sessions, blocks, holidays]) => ({
        sessions,
        blocks: blocks.filter(c => c.roomId === room!.id && c.status === 'ACTIVE'),
        holidays: holidays.filter(h => h.startDate <= roomWindowEnd && h.endDate >= roomWindowStart),
      })),
    [room, roomWindowStart, roomWindowEnd],
  )
  const roomBusy = useManagementQuery(room ? loadRoomBusy : undefined, { auxiliary: true })
  const roomBusySlots = useMemo(
    () => (roomBusy.resource.status === 'ready'
      ? roomBusy.resource.data.sessions.filter((s) => s.status !== 'CANCELLED')
      : []),
    [roomBusy.resource],
  )
  const groupedBusySlots = useMemo(() => groupBusySlotsByPattern(roomBusySlots), [roomBusySlots])

  // Adjusted during render: a room that no longer fits the course or class size is cleared.
  if (roomList && draft.roomId && !room) {
    setDraft((previous) => ({ ...previous, roomId: '' }))
    setRoomDropped(true)
    setPreview(undefined)
  }

  const startMins = timeToMinutes(draft.startTime)
  const endMins = timeToMinutes(draft.endTime)
  const durationMinutes = startMins !== null && endMins !== null && endMins > startMins ? endMins - startMins : null
  const key = scheduleKey(draft)
  const current = preview?.key === key ? preview : undefined
  const result = current?.status === 'ready' ? current.data : undefined
  const checking = current?.status === 'loading'
  const conflictCount = result ? new Set(result.conflicts.map((item) => item.seqNo)).size : 0
  const conflictGroups = useMemo(
    () => (result ? summarizePreviewConflicts(result.sessions, result.conflicts) : []),
    [result],
  )
  const filteredSessions = useMemo(() => {
    if (!result) return []
    if (sessionFilter === 'all') return result.sessions
    const conflictSeqs = new Set(result.conflicts.map((c) => c.seqNo))
    return result.sessions.filter((s) =>
      sessionFilter === 'conflict' ? conflictSeqs.has(s.seqNo) : !conflictSeqs.has(s.seqNo),
    )
  }, [result, sessionFilter])
  const canCreate = Boolean(result) && conflictCount === 0 && !creating

  function change(patch: Partial<ClassDraft>) {
    const next = { ...draft, ...patch }
    if (scheduleKey(next) !== key) {
      previewRequest.current?.abort()
      setPreview(undefined)
      setSessionFilter('all')
    }
    setDraft(next)
    setCreateError(undefined)
    setErrors((previous) => {
      const remaining = { ...previous }
      for (const field of Object.keys(patch) as (keyof ClassDraft)[]) delete remaining[field]
      return remaining
    })
  }

  function chooseCourse(id: string) {
    const next = courseList?.find((item) => String(item.id) === id)
    setRoomDropped(false)
    change({
      courseId: id,
      coachId: '',
      roomId: '',
      name: next?.name ?? '',
      price: '',
    })
  }

  async function requestPreview(input: PreviewScheduleInput, requestKey: string) {
    previewRequest.current?.abort()
    const controller = new AbortController()
    previewRequest.current = controller
    setPreview({ key: requestKey, status: 'loading' })
    try {
      const data = await previewSchedule(input, controller.signal)
      if (controller.signal.aborted) return
      setPreview({ key: requestKey, status: 'ready', data })
      return data
    } catch (failure) {
      if (controller.signal.aborted) return
      setPreview({ key: requestKey, status: 'error', message: describeError(failure) })
    }
  }

  function validated() {
    const outcome = validateClassDraft(draft, roomList)
    setErrors(outcome.errors)
    return outcome.value
  }

  function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) return
    setCreateError(undefined)
    const input = validated()
    if (input) void requestPreview(toPreviewInput(input), key)
  }

  async function create() {
    if (submitting.current || !canCreate) return
    const input = validated()
    if (!input) return
    submitting.current = true
    setCreating(true)
    setCreateError(undefined)
    let sent = false
    try {
      // A preview reserves nothing, so ask again right before saving.
      const latest = await previewSchedule(toPreviewInput(input))
      if (!mounted.current) return
      setPreview({ key, status: 'ready', data: latest })
      if (unconfirmed.current) {
        // The server has no idempotency key and drafts do not conflict, so look before sending again.
        // It stores the first session date as the start date, not the date that was typed.
        const existing = await findSameClass({ ...input, startDate: latest.sessions[0]?.date ?? input.startDate })
        if (!mounted.current) return
        if (existing) {
          setCreateError({
            title: 'Lớp này đã có trong danh sách',
            message: 'Lần gửi trước đã đến máy chủ. Không gửi thêm để tránh tạo hai lớp giống nhau.',
            existingId: existing.id,
          })
          return
        }
      }
      if (latest.conflicts.length) {
        setCreateError({ title: 'Chưa tạo được lớp', message: 'Lịch vừa phát sinh xung đột kể từ lần kiểm tra trước. Chưa tạo lớp nào.' })
        return
      }
      sent = true
      const created = await createClass(input)
      if (!mounted.current) return
      showToast({ variant: 'success', title: 'Đã tạo lớp ở trạng thái Nháp' })
      onNavigate(`${ROUTES.MANAGER.CLASSES}/${created.id}`)
    } catch (failure) {
      if (!mounted.current) return
      const unknownOutcome = sent && failure instanceof ApiError && (failure.status === 0 || failure.status >= 500)
      if (unknownOutcome) unconfirmed.current = true
      setCreateError(unknownOutcome
        ? {
            title: 'Chưa xác nhận được kết quả tạo lớp',
            message: 'Mất kết nối khi chờ máy chủ. Hãy kiểm tra danh sách lớp, hoặc xem trước lịch rồi bấm tạo lại để được kiểm tra trùng.',
          }
        : { title: 'Chưa tạo được lớp', message: describeError(failure) })
      setPreview(undefined)
      if (!unknownOutcome) rooms.retry()
    } finally {
      submitting.current = false
      if (mounted.current) setCreating(false)
    }
  }

  const loadError = courses.resource.status === 'error' ? courses.resource.message
    : coaches.resource.status === 'error' ? coaches.resource.message : undefined

  return (
    <>
      <ManagementHeading
        title="Tạo Lớp Học"
        action={<Button variant="secondary" onClick={() => onNavigate(ROUTES.MANAGER.CLASSES)}>Quay lại danh sách lớp</Button>}
      />
      {loadError && (
        <InlineBanner variant="error" title="Không tải được dữ liệu tạo lớp" description={loadError}
          actionLabel="Thử lại" onAction={() => { courses.retry(); coaches.retry() }} />
      )}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <form noValidate onSubmit={check} className={panel} aria-label="Thông tin lớp học">
          <h2 className={panelTitle}>Thông tin lớp học</h2>
          <fieldset disabled={creating} className="grid min-w-0 gap-4 sm:grid-cols-2">
            <CatalogField label="Khóa học" required error={errors.courseId}
              hint={course ? `${course.sportName} · ${course.standardSessions} buổi${course.minStudents ? ` · tối thiểu ${course.minStudents} học viên` : ''}` : undefined}>
              {(field) => (
                <Select {...field} value={draft.courseId} onChange={(event) => chooseCourse(event.target.value)}>
                  <option value="">{courseList ? 'Chọn khóa học' : 'Đang tải…'}</option>
                  {courseList?.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </Select>
              )}
            </CatalogField>
            <CatalogField label="Tên lớp" required error={errors.name}>
              {(field) => <input {...field} maxLength={150} value={draft.name}
                onChange={(event) => change({ name: event.target.value })} />}
            </CatalogField>
            <CatalogField label="Huấn luyện viên phụ trách" required error={errors.coachId}>
              {(field) => (
                <Select {...field} disabled={!course || !eligibleCoaches?.length} value={draft.coachId} onChange={(event) => change({ coachId: event.target.value })}>
                  <option value="">{!course ? 'Chọn khóa học trước' : !eligibleCoaches ? 'Đang tải…' : eligibleCoaches.length ? 'Chọn Huấn luyện viên' : 'Chưa có HLV được gán môn này'}</option>
                  {eligibleCoaches?.map((item) => <option key={item.id} value={item.id}>{item.fullName}</option>)}
                </Select>
              )}
            </CatalogField>
            <CatalogField label="Sĩ số tối đa" required error={errors.maxStudents}>
              {(field) => <input {...field} inputMode="numeric" value={draft.maxStudents}
                onChange={(event) => { setRoomDropped(false); change({ maxStudents: event.target.value }) }} />}
            </CatalogField>
            <CatalogField label="Phòng tập" required error={errors.roomId}
              hint={!courseId || !classSize ? 'Chọn khóa học và nhập sĩ số để xem phòng phù hợp.'
                : roomList && !roomList.length ? 'Không có phòng hoạt động phù hợp môn và đủ sức chứa.'
                  : roomDropped ? 'Phòng đã chọn không còn phù hợp, hãy chọn lại.' : undefined}>
              {(field) => (
                <Select {...field} value={room ? draft.roomId : ''} disabled={!roomList?.length}
                  onChange={(event) => { setRoomDropped(false); change({ roomId: event.target.value }) }}>
                  <option value="">{rooms.resource.status === 'loading' ? 'Đang tải phòng…' : 'Chọn phòng'}</option>
                  {roomList?.map((item) => (
                    <option key={item.id} value={item.id}>{item.name} (tối đa {item.capacity})</option>
                  ))}
                </Select>
              )}
            </CatalogField>
            <CatalogField label="Học phí (₫)" hint="Nhập 0 nếu lớp miễn phí." required error={errors.price}>
              {(field) => <input {...field} data-testid="class-price" inputMode="numeric" value={draft.price}
                onChange={(event) => change({ price: formatVndInput(event.target.value) })} />}
            </CatalogField>
            <div className="sm:col-span-2 space-y-4 border-t border-white/[0.07] pt-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-sans text-[13px] font-semibold text-text-primary">Lịch học định kỳ</span>
                {durationMinutes !== null && (
                  <span className="font-mono text-xs tabular-nums text-text-muted">
                    {durationMinutes} phút / buổi
                  </span>
                )}
              </div>

              <div>
                <fieldset aria-describedby={errors.days ? 'class-days-error' : undefined}>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <legend className="text-[13px] font-medium text-text-secondary">
                      Ngày học trong tuần<span aria-hidden="true" className="text-brand-orange"> *</span>
                    </legend>
                    <div className="flex items-center gap-1">
                      {WEEKDAY_PRESETS.map((preset) => {
                        const active =
                          draft.days.length === preset.days.length &&
                          preset.days.every((d) => draft.days.includes(d))
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => change({ days: [...preset.days] })}
                            className={`cursor-pointer rounded px-2 py-0.5 font-mono text-xs transition-colors ${
                              active
                                ? 'bg-brand-orange/15 font-semibold text-brand-orange'
                                : 'text-text-muted hover:bg-white/[0.05] hover:text-text-primary'
                            }`}
                          >
                            {preset.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                  <div className="grid grid-cols-7 gap-1 rounded-lg border border-white/[0.08] bg-[#0b0d12] p-1">
                    {WEEKDAYS.map((day) => {
                      const selected = draft.days.includes(day.value)
                      return (
                        <button
                          key={day.value}
                          type="button"
                          aria-pressed={selected}
                          aria-label={day.label}
                          onClick={() => change({
                            days: selected ? draft.days.filter((value) => value !== day.value) : [...draft.days, day.value],
                          })}
                          className={`h-9 cursor-pointer rounded-md font-sans text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-brand-orange ${
                            selected
                              ? 'bg-brand-orange font-semibold text-[#09090b]'
                              : 'text-text-secondary hover:bg-white/[0.05] hover:text-text-primary'
                          }`}
                        >
                          {day.short}
                        </button>
                      )
                    })}
                  </div>
                </fieldset>
                {errors.days && <p id="class-days-error" role="alert" className="mt-2 text-xs text-status-danger">{errors.days}</p>}
              </div>
              <div className="space-y-2">
                <div className="grid gap-4 sm:grid-cols-3">
                  <DateTextField label="Ngày khai giảng" required min={tomorrowIso} value={draft.startDate} error={errors.startDate}
                    onChange={(startDate) => change({ startDate })} />
                  <TimeTextField label="Giờ bắt đầu" required value={draft.startTime} error={errors.startTime}
                    onChange={(startTime) => change({ startTime })} />
                  <TimeTextField label="Giờ kết thúc" required value={draft.endTime} error={errors.endTime}
                    onChange={(endTime) => change({ endTime })} />
                </div>
                {startMins !== null && (
                  <div className="flex items-center justify-end gap-1.5">
                    <span className="text-xs text-text-muted">Thời lượng nhanh:</span>
                    {DURATION_PRESETS.map((mins) => {
                      const targetEnd = startMins + mins
                      if (targetEnd > 21 * 60) return null
                      const active = durationMinutes === mins
                      return (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => change({ endTime: minutesToTime(targetEnd) })}
                          className={`cursor-pointer rounded px-2 py-0.5 font-mono text-xs tabular-nums transition-colors ${
                            active
                              ? 'bg-brand-orange/15 font-semibold text-brand-orange'
                              : 'text-text-muted hover:bg-white/[0.05] hover:text-text-primary'
                          }`}
                        >
                          {mins}p
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          </fieldset>
          {rooms.resource.status === 'error' && (
            <InlineBanner variant="error" title="Không tải được danh sách phòng" description={rooms.resource.message}
              actionLabel="Thử lại" onAction={rooms.retry} />
          )}
          {createError && (
            <InlineBanner variant="error" title={createError.title} description={createError.message}
              actionLabel={createError.existingId ? 'Mở lớp đã tạo' : undefined}
              onAction={createError.existingId
                ? () => onNavigate(`${ROUTES.MANAGER.CLASSES}/${createError.existingId}`) : undefined} />
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-4">
            <p className="text-xs text-text-muted"><span className="text-brand-orange">*</span> Thông tin bắt buộc</p>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="secondary" disabled={creating} isLoading={checking} loadingText="Đang kiểm tra…">
                Xem trước lịch
              </Button>
              <Button
                disabled={!canCreate}
                isLoading={creating}
                loadingText="Đang tạo lớp…"
                className="disabled:opacity-40"
                onClick={() => void create()}
              >
                Tạo lớp
              </Button>
            </div>
          </div>
        </form>

        <section className={panel} aria-label="Xem trước lịch và kiểm tra xung đột">
          <h2 className={panelTitle}>Xem trước lịch</h2>
          {room && (
            <div className="rounded-lg border border-white/[0.08] bg-[#0b0d12] p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate font-sans text-xs font-semibold text-text-primary">
                  Lịch đang bận · {room.name}
                </p>
                <span className="shrink-0 whitespace-nowrap font-sans text-xs tabular-nums text-text-muted">
                  {formatDateVn(roomWindowStart).slice(0, 5)} – {formatDateVn(roomWindowEnd).slice(0, 5)}
                </span>
              </div>
              {roomBusy.resource.status === 'ready' && <>
                {roomBusy.resource.data.blocks.map(c => <p className="text-sm text-status-warning" key={c.id}>Chặn phòng {formatDateTimeVn(c.startsAt)} – {formatDateTimeVn(c.endsAt)}</p>)}
                {roomBusy.resource.data.holidays.map(h => <p className="text-sm text-status-warning" key={h.id}>Nghỉ lễ {formatDateVn(h.startDate)} – {formatDateVn(h.endDate)}</p>)}
              </>}
              {roomBusy.resource.status === 'error' ? <button type="button" onClick={roomBusy.retry}>Thử tải lại lịch phòng</button>
                : roomBusy.resource.status === 'loading' ? (
                <p className="mt-1.5 font-sans text-xs text-text-muted">Đang tải lịch phòng…</p>
              ) : groupedBusySlots.length === 0 ? (
                <p className="mt-1.5 font-sans text-xs text-emerald-400">
                  Không có buổi học đã xếp trong 7 ngày này.
                </p>
              ) : (
                <ul className="mt-2 flex flex-col gap-1.5">
                  {groupedBusySlots.map((slot) => (
                    <li
                      key={slot.key}
                      className="flex items-center justify-between gap-2 rounded border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5 text-xs"
                    >
                      <span className="truncate font-medium text-text-primary">{slot.className}</span>
                      <span className="shrink-0 font-mono text-xs tabular-nums text-amber-300/90">
                        {slot.weekdaysText} · {slot.timeRange}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {!current && (
            <p role="status" className="text-sm text-text-muted">
              Chưa có bản xem trước cho thông tin hiện tại. Chọn “Xem trước lịch” để kiểm tra.
            </p>
          )}
          {checking && <p role="status" className="text-sm text-text-muted">Đang sinh lịch và kiểm tra xung đột…</p>}
          {current?.status === 'error' && (
            <InlineBanner variant="error" title="Không xem trước được lịch" description={current.message} />
          )}
          {result && (
            <>
              <InlineBanner variant={conflictCount ? 'error' : 'success'}
                title={conflictCount
                  ? `Có ${conflictCount} buổi bị xung đột, chưa thể tạo lớp`
                  : 'Không có xung đột'}
                description={conflictCount
                  ? 'Đổi giờ, phòng hoặc Huấn luyện viên rồi xem trước lại.'
                  : `${result.sessions.length} buổi, kết thúc ngày ${formatDateVn(result.endDate)}.`} />
              <div
                className={`space-y-2 rounded-lg border px-3.5 py-3 text-xs ${
                  conflictCount
                    ? 'border-white/[0.09] bg-[#0b0d12]'
                    : 'border-emerald-500/25 bg-emerald-500/[0.06] text-emerald-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={`font-semibold ${conflictCount ? 'text-rose-300' : 'text-emerald-300'}`}>
                    {conflictCount
                      ? `Có ${conflictCount}/${result.sessions.length} buổi xung đột`
                      : `Đủ ${result.sessions.length} buổi hợp lệ — sẵn sàng tạo lớp`}
                  </span>
                  <span className="tabular-nums text-text-muted">
                    Kết thúc {formatDateVn(result.endDate)}
                  </span>
                </div>
                {conflictGroups.length > 0 && (
                  <ul className="space-y-1.5 border-t border-white/[0.06] pt-2">
                    {conflictGroups.map((group) => (
                      <li key={group.key} className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                        <span className="text-text-primary">
                          <span className="font-medium text-rose-300">{group.label}</span>
                          <span className="text-text-muted"> — </span>
                          <span>{group.target}</span>
                        </span>
                        <span className="font-mono text-xs tabular-nums text-text-muted">
                          {group.count} buổi · {group.weekdaysText}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {conflictCount > 0 && conflictCount < result.sessions.length && (
                <div className="inline-flex self-start rounded-md border border-white/[0.08] bg-[#0b0d12] p-0.5 text-xs">
                  {([
                    ['all', `Tất cả (${result.sessions.length})`],
                    ['conflict', `Xung đột (${conflictCount})`],
                    ['valid', `Hợp lệ (${result.sessions.length - conflictCount})`],
                  ] as const).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setSessionFilter(value)}
                      className={`cursor-pointer rounded px-2.5 py-1 transition-colors ${
                        sessionFilter === value
                          ? 'bg-white/[0.1] font-medium text-text-primary'
                          : 'text-text-muted hover:text-text-primary'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
              <PaginatedRows key={sessionFilter} rows={filteredSessions} hideSinglePage>
                {(pageRows) => (
                  <ol aria-label="Danh sách buổi dự kiến" tabIndex={0}
                    className="max-h-[460px] divide-y divide-white/[0.06] overflow-y-auto rounded-lg border border-white/[0.07] bg-[#0b0d12]">
                    {pageRows.map((session) => {
                      const mergedConflicts = mergeSessionConflicts(
                        result.conflicts.filter((item) => item.seqNo === session.seqNo),
                      )
                      const hasConflict = mergedConflicts.length > 0
                      return (
                        <li key={session.seqNo}
                          className={`flex flex-col gap-1 px-3 py-2.5 text-xs ${
                            hasConflict ? 'border-l-2 border-l-rose-400' : ''
                          }`}>
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate tabular-nums text-text-primary">
                              <strong className="font-semibold">Buổi {String(session.seqNo).padStart(2, '0')}</strong>
                              <span className="text-text-muted"> · </span>
                              <span className="text-text-secondary">{formatSessionSlot(session.startsAt, session.endsAt)}</span>
                            </span>
                            <StatusDot tone={hasConflict ? 'danger' : 'success'} textClassName="shrink-0 text-text-secondary"
                              label={hasConflict ? 'Xung đột' : 'Hợp lệ'} />
                          </div>
                          {mergedConflicts.map((conflict, index) => (
                            <span key={index} className="text-text-secondary">
                              <span className="font-medium text-rose-300">{conflict.label}</span> — {conflict.target}
                            </span>
                          ))}
                        </li>
                      )
                    })}
                  </ol>
                )}
              </PaginatedRows>
            </>
          )}
        </section>
      </div>
    </>
  )
}

async function findSameClass(input: CreateClassInput) {
  const matches = await listAll((query) => listClasses({
    search: input.name, page: query.page ?? 1, status: '',
  }))
  return matches.find((item) => item.name === input.name && item.courseId === input.courseId
    && item.coachId === input.coachId && item.roomId === input.roomId && item.startDate === input.startDate
    && shortTime(item.startTime) === shortTime(input.startTime) && shortTime(item.endTime) === shortTime(input.endTime)
    && [...item.daysOfWeek].sort().join() === [...input.daysOfWeek].sort().join())
}

function toPreviewInput(input: PreviewScheduleInput): PreviewScheduleInput {
  const { courseId, coachId, roomId, startDate, daysOfWeek, startTime, endTime } = input
  return { courseId, coachId, roomId, startDate, daysOfWeek, startTime, endTime }
}
