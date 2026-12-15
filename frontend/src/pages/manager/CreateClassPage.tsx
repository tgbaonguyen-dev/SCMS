import { PaginatedRows } from '@/components/management/PaginatedRows'
import { SlotPicker } from '@/features/scheduling/components/SlotPicker'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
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
import { DateTextField, TimeTextField } from '@/features/scheduling/components/ScheduleFields'
import {
  parseClassSize,
  validateClassDraft,
  type ClassDraft,
  type ClassDraftErrors,
} from '@/features/scheduling/schemas/classValidation'
import type { CreateClassInput, PreviewScheduleInput, SchedulePreview } from '@/features/scheduling/types/classManagement.types'
import { describeConflict, formatSessionSlot, shortTime, WEEKDAYS } from '@/features/scheduling/utils/classSchedule'
import { useToast } from '@/hooks/useToast'
import { ApiError } from '@/lib/http/httpClient'
import { formatVndInput } from '@/utils/currency'
import { formatDateVn, todayIsoVn } from '@/utils/date'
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

  const courseId = Number(draft.courseId) || 0
  const classSize = parseClassSize(draft.maxStudents)
  // A new loader for every course or size, so an older room list can never be shown for the new one.
  const loadRooms = useCallback(
    (signal: AbortSignal) => getEligibleRooms(courseId, classSize!, signal), [courseId, classSize])
  const rooms = useManagementQuery(courseId && classSize ? loadRooms : undefined, { auxiliary: true })
  const roomList = rooms.resource.status === 'ready' ? rooms.resource.data : undefined
  const room = roomList?.find((item) => String(item.id) === draft.roomId)

  // Show upcoming busy slots of the selected room so the manager can pick a free time slot immediately.
  const roomWindowStart = /^\d{4}-\d{2}-\d{2}$/.test(draft.startDate) ? draft.startDate : todayIsoVn()
  const roomWindowEnd = (() => {
    const base = new Date(`${roomWindowStart}T00:00:00Z`)
    base.setUTCDate(base.getUTCDate() + 6)
    return base.toISOString().slice(0, 10)
  })()
  const loadRoomBusy = useCallback(
    (signal: AbortSignal) =>
      listSessions({ roomId: room!.id, fromDate: roomWindowStart, toDate: roomWindowEnd }, signal),
    [room, roomWindowStart, roomWindowEnd],
  )
  const roomBusy = useManagementQuery(room ? loadRoomBusy : undefined, { auxiliary: true })
  const roomBusySlots = roomBusy.resource.status === 'ready'
    ? roomBusy.resource.data.filter((s) => s.status !== 'CANCELLED')
    : []

  // Adjusted during render: a room that no longer fits the course or class size is cleared.
  if (roomList && draft.roomId && !room) {
    setDraft((previous) => ({ ...previous, roomId: '' }))
    setRoomDropped(true)
    setPreview(undefined)
  }

  const key = scheduleKey(draft)
  const current = preview?.key === key ? preview : undefined
  const result = current?.status === 'ready' ? current.data : undefined
  const checking = current?.status === 'loading'
  const conflictCount = result ? new Set(result.conflicts.map((item) => item.seqNo)).size : 0
  const canCreate = Boolean(result) && conflictCount === 0 && !creating

  function change(patch: Partial<ClassDraft>) {
    const next = { ...draft, ...patch }
    if (scheduleKey(next) !== key) {
      previewRequest.current?.abort()
      setPreview(undefined)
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
                <Select {...field} value={draft.coachId} onChange={(event) => change({ coachId: event.target.value })}>
                  <option value="">{coachList ? 'Chọn Huấn luyện viên' : 'Đang tải…'}</option>
                  {coachList?.map((item) => <option key={item.id} value={item.id}>{item.fullName}</option>)}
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
            <div className="sm:col-span-2">
              <fieldset aria-describedby={errors.days ? 'class-days-error' : undefined}>
                <legend className="mb-2 text-[13px] font-medium text-text-primary">
                  Ngày học trong tuần<span aria-hidden="true" className="text-brand-orange"> *</span>
                </legend>
                <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7">
                  {WEEKDAYS.map((day) => {
                    const selected = draft.days.includes(day.value)
                    return (
                      <Button key={day.value} variant={selected ? 'primary' : 'secondary'} aria-pressed={selected}
                        aria-label={day.label} className="px-0! py-2.5"
                        onClick={() => change({
                          days: selected ? draft.days.filter((value) => value !== day.value) : [...draft.days, day.value],
                        })}>
                        {day.short}
                      </Button>
                    )
                  })}
                </div>
              </fieldset>
              {errors.days && <p id="class-days-error" role="alert" className="mt-2 text-xs text-status-danger">{errors.days}</p>}
            </div>
            <div className="sm:col-span-2 grid gap-4 sm:grid-cols-3">
              <DateTextField label="Ngày khai giảng" required value={draft.startDate} error={errors.startDate}
                onChange={(startDate) => change({ startDate })} />
              <TimeTextField label="Giờ bắt đầu" required value={draft.startTime} error={errors.startTime}
                onChange={(startTime) => change({ startTime })} />
              <TimeTextField label="Giờ kết thúc" required value={draft.endTime} error={errors.endTime}
                onChange={(endTime) => change({ endTime })} />
            </div>
          </fieldset>
          {roomList && draft.startDate && draft.startTime && draft.endTime &&
            <SlotPicker rooms={roomList} coachId={Number(draft.coachId)}
              value={{date:roomWindowStart,start:draft.startTime,end:draft.endTime,roomId:Number(draft.roomId)}}
              onChange={slot => change({startDate:slot.date,roomId:String(slot.roomId)})} />}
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
              <Button disabled={!canCreate} isLoading={creating} loadingText="Đang tạo lớp…" onClick={() => void create()}>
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
                <p className="font-sans text-[12px] font-semibold text-text-primary">
                  Lịch đang bận của {room.name}
                </p>
                <span className="font-sans text-[11px] tabular-nums text-text-muted">
                  {formatDateVn(roomWindowStart)} – {formatDateVn(roomWindowEnd)}
                </span>
              </div>
              {roomBusy.resource.status === 'loading' ? (
                <p className="mt-1.5 font-sans text-[12px] text-text-muted">Đang tải lịch phòng…</p>
              ) : roomBusySlots.length === 0 ? (
                <p className="mt-1.5 font-sans text-[12px] text-emerald-400">
                  Phòng hoàn toàn trống trong 7 ngày này.
                </p>
              ) : (
                <PaginatedRows rows={roomBusySlots}>
                  {(pageRows) => (
                    <ul className="mt-2 flex max-h-[160px] flex-col gap-1.5 overflow-y-auto pr-1">
                      {pageRows.map((slot) => (
                        <li
                          key={slot.id}
                          className="flex items-center justify-between gap-2 rounded border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5 text-[12px]"
                        >
                          <span className="truncate font-medium text-text-primary">{slot.className}</span>
                          <span className="shrink-0 font-mono text-[11px] tabular-nums text-amber-400">
                            {formatSessionSlot(slot.startsAt, slot.endsAt)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </PaginatedRows>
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
              <p className="text-xs tabular-nums text-text-muted">
                {conflictCount ? `${result.sessions.length} buổi, kết thúc ngày ${formatDateVn(result.endDate)}. ` : ''}
                Kết quả chỉ đúng tại thời điểm kiểm tra, chưa giữ phòng hay lịch Huấn luyện viên.
              </p>
              <PaginatedRows rows={result.sessions}>
                {(pageRows) => (
                  <ol aria-label="Danh sách buổi dự kiến" tabIndex={0}
                    className="flex max-h-[520px] flex-col gap-2 overflow-y-auto pr-0.5">
                    {pageRows.map((session) => {
                      const conflicts = result.conflicts.filter((item) => item.seqNo === session.seqNo)
                      return (
                        <li key={session.seqNo}
                          className={`flex flex-col gap-1 rounded-[6px] border p-3 text-xs ${conflicts.length ? 'border-rose-500/40 bg-rose-500/[0.08]' : 'border-white/[0.07] bg-white/[0.02]'}`}>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-display text-[13px] font-semibold tabular-nums text-text-primary">
                              Buổi {String(session.seqNo).padStart(2, '0')}
                            </span>
                            <StatusDot tone={conflicts.length ? 'danger' : 'success'} textClassName="text-text-secondary"
                              label={conflicts.length ? 'Xung đột' : 'Hợp lệ'} />
                          </div>
                          <span className="tabular-nums text-text-secondary">
                            {formatSessionSlot(session.startsAt, session.endsAt)}
                          </span>
                          {conflicts.map((conflict, index) => {
                            const { label, detail } = describeConflict(conflict)
                            return (
                              <span key={index} className="text-text-primary">
                                <strong className="text-status-danger">{label}:</strong> {detail}
                              </span>
                            )
                          })}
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
