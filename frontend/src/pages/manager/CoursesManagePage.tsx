import { useCallback, useState, type FormEvent } from 'react'
import { BookOpen, PauseCircle, Pencil, PlayCircle, Trash2 } from 'lucide-react'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import {
  ManagementHeading,
  ManagementPagination,
  ManagementTable,
  ManagementTableState,
  TableActionGroup,
  TableIconAction,
} from '@/components/management/ManagementTable'
import { managementCell, managementControl, managementRow } from '@/components/management/managementPresentation'
import { Button } from '@/components/ui/Button'
import { Drawer } from '@/components/ui/Drawer'
import { TextField } from '@/components/ui/TextField'
import { createCourse, deleteCourse, discontinueCourse, getCourse, listAll, listCourses, listSports, reopenCourse, updateCourse } from '@/features/catalog/api/catalogApi'
import { CatalogConfirm } from '@/features/catalog/components/CatalogConfirm'
import { CatalogField, CatalogFilterBar, CatalogFormActions, CatalogStaleRecord, CatalogWriteError } from '@/features/catalog/components/CatalogControls'
import { CatalogRecordDialog } from '@/features/catalog/components/CatalogRecordDialog'
import { useCatalogList } from '@/features/catalog/hooks/useCatalogList'
import { useCatalogMutation } from '@/features/catalog/hooks/useCatalogMutation'
import { useFormInstance } from '@/features/catalog/hooks/useFormInstance'
import { isOutdated, sameCourseContent } from '@/features/catalog/schemas/catalogRecords'
import { validateCourse, type CourseDraft, type FieldErrors } from '@/features/catalog/schemas/catalogValidation'
import { COURSE_LEVELS, type CourseDto, type CourseLevel, type SportDto } from '@/features/catalog/types/catalog.types'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { useToast } from '@/hooks/useToast'
import { formatVnd } from '@/utils/currency'
import { Select } from '@/components/ui/Select'

const columns = ['Khóa học', 'Số buổi & học phí', 'Sĩ số & lớp', 'Mục tiêu đầu ra', 'Trạng thái', 'Thao tác']
const levelLabel = (course: CourseDto) => course.level ? COURSE_LEVELS[course.level] ?? course.level : 'Chưa phân cấp'

interface CourseFormProps {
  sports?: SportDto[]
  sportsError?: string
  onRetrySports: () => void
  onClose: () => void
  onSaved: (message: string) => void
  /** The list behind the dialog no longer matches the server. */
  onOutdated: () => void
}

/** Create when `courseId` is absent; otherwise edit, starting from the course's latest detail. */
function CourseFormDialog({ courseId, ...props }: CourseFormProps & { courseId?: number }) {
  return courseId === undefined ? <CourseForm {...props} /> : <CourseEditDialog courseId={courseId} {...props} />
}

function CourseEditDialog({ courseId, ...props }: CourseFormProps & { courseId: number }) {
  const load = useCallback((signal: AbortSignal) => getCourse(courseId, signal), [courseId])
  return (
    <CatalogRecordDialog title="Sửa khóa học" load={load} onClose={props.onClose} onOutdated={props.onOutdated}>
      {(course, reload) => <CourseForm course={course} onReload={reload} {...props} />}
    </CatalogRecordDialog>
  )
}

function CourseForm({ course, onReload, sports, sportsError, onRetrySports, onClose, onSaved, onOutdated }: CourseFormProps & {
  course?: CourseDto
  onReload?: () => void
}) {
  const [stale, setStale] = useState(false)
  const [draft, setDraft] = useState<CourseDraft>({
    sportId: course ? String(course.sportId) : '',
    name: course?.name ?? '',
    level: course?.level ?? '',
    standardSessions: course ? String(course.standardSessions) : '',
    minStudents: course?.minStudents == null ? '' : String(course.minStudents),
    learningOutcomes: course?.learningOutcomes ?? '',
    syllabus: course?.syllabus ?? '',
    suggestedPrice: course ? String(course.suggestedPrice) : '',
  })
  const [errors, setErrors] = useState<FieldErrors<keyof CourseDraft>>({})
  const { pending, error, run } = useCatalogMutation()
  const set = (patch: Partial<CourseDraft>) => setDraft((previous) => ({ ...previous, ...patch }))
  const close = () => { if (!pending) onClose() }
  // A course can only move to an ACTIVE sport; its current sport stays listed even when inactive.
  const options: Pick<SportDto, 'id' | 'name'>[] =
    sports?.filter((sport) => sport.status === 'ACTIVE' || sport.id === course?.sportId) ?? []
  // The sport list was read with the page; the course may have moved to a sport added since.
  if (course && sports && !options.some((sport) => sport.id === course.sportId)) {
    options.push({ id: course.sportId, name: course.sportName })
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = validateCourse(draft)
    setErrors(result.errors ?? {})
    if (!result.value) return
    const input = result.value
    void run(async () => {
      if (!course) {
        await createCourse(input)
        onSaved('Đã thêm khóa học')
        return
      }
      try {
        // The PUT replaces every editable field: stop if any changed since the form opened.
        const latest = await getCourse(course.id)
        if (!sameCourseContent(latest, course)) {
          setStale(true)
          onOutdated()
          return
        }
        await updateCourse(course.id, input)
        onSaved('Đã cập nhật khóa học')
      } catch (failure) {
        if (isOutdated(failure)) onOutdated()
        throw failure
      }
    })
  }

  return (
    <ManagementDialog title={course ? 'Sửa khóa học' : 'Tạo khóa học'} onClose={close}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <CatalogWriteError message={error} />
        {stale && onReload && <CatalogStaleRecord onReload={onReload} />}
        {sportsError && (
          <InlineBanner variant="error" title="Không tải được danh sách môn" description={sportsError}
            actionLabel="Thử lại" onAction={onRetrySports} />
        )}
        <CatalogField label="Môn học" required error={errors.sportId}
          hint={sports && !options.length ? 'Chưa có môn đang sử dụng. Hãy tạo môn học trước.' : undefined}>
          {(field) => (
            <Select {...field} value={options.length ? draft.sportId : ''} disabled={!options.length}
              onChange={(event) => set({ sportId: event.target.value })}>
              <option value="">{sports ? 'Chọn môn học' : 'Đang tải…'}</option>
              {options.map((sport) => <option key={sport.id} value={sport.id}>{sport.name}</option>)}
            </Select>
          )}
        </CatalogField>
        <TextField label="Tên khóa học" required value={draft.name} maxLength={150} error={errors.name}
          onChange={(event) => set({ name: event.target.value })} />
        <div className="grid gap-4 sm:grid-cols-2">
          <CatalogField label="Cấp độ">
            {(field) => (
              <Select {...field} value={draft.level} onChange={(event) => set({ level: event.target.value as CourseLevel | '' })}>
                <option value="">Không chọn</option>
                {Object.entries(COURSE_LEVELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </Select>
            )}
          </CatalogField>
          <TextField label="Số buổi chuẩn" required inputMode="numeric" value={draft.standardSessions}
            error={errors.standardSessions} onChange={(event) => set({ standardSessions: event.target.value })} />
          <TextField label="Sĩ số tối thiểu" inputMode="numeric" value={draft.minStudents} error={errors.minStudents}
            onChange={(event) => set({ minStudents: event.target.value })} />
          <TextField label="Giá gợi ý (VND)" required inputMode="numeric" value={draft.suggestedPrice}
            error={errors.suggestedPrice} onChange={(event) => set({ suggestedPrice: event.target.value })} />
        </div>
        <CatalogField label="Mục tiêu đầu ra" required error={errors.learningOutcomes}>
          {(field) => <textarea {...field} rows={3} maxLength={2000} value={draft.learningOutcomes}
            onChange={(event) => set({ learningOutcomes: event.target.value })} />}
        </CatalogField>
        <CatalogField label="Đề cương" required error={errors.syllabus} hint="Theo buổi hoặc theo tuần. Sĩ số tối đa được đặt khi tạo lớp.">
          {(field) => <textarea {...field} rows={7} maxLength={10000} value={draft.syllabus}
            onChange={(event) => set({ syllabus: event.target.value })} />}
        </CatalogField>
        <CatalogFormActions pending={pending} blocked={stale} submitLabel="Lưu" onCancel={close} />
      </form>
    </ManagementDialog>
  )
}

export function CoursesManagePage() {
  const { showToast } = useToast()
  const list = useCatalogList(listCourses, { status: '', sportId: undefined as number | undefined })
  const loadSports = useCallback((signal: AbortSignal) => listAll(listSports, signal), [])
  const sports = useManagementQuery(loadSports, { auxiliary: true })
  const sportList = sports.resource.status === 'ready' ? sports.resource.data : undefined
  const sportsError = sports.resource.status === 'error' ? sports.resource.message : undefined
  const form = useFormInstance<{ courseId?: number }>()
  const [syllabus, setSyllabus] = useState<CourseDto>()
  const [confirm, setConfirm] = useState<{ course: CourseDto; action: 'discontinue' | 'reopen' | 'delete' }>()
  const write = useCatalogMutation()

  // Page-level writes end here and leave any open form alone; a form closes only itself.
  function saved(title: string) {
    write.clearError()
    showToast({ variant: 'success', title })
    list.reload()
  }

  const apply = (course: CourseDto, action: 'discontinue' | 'reopen' | 'delete') => void write.run(async () => {
    try {
      if (action === 'delete') await deleteCourse(course.id)
      else if (action === 'reopen') await reopenCourse(course.id)
      else await discontinueCourse(course.id)
      saved(
        action === 'delete'
          ? 'Đã xóa khóa học'
          : action === 'reopen'
            ? 'Đã mở lại khóa học'
            : 'Đã ngừng mở khóa học',
      )
    } catch (failure) {
      list.reload()
      throw failure
    }
  })

  return (
    <>
      <ManagementHeading title="Khóa Học"
        action={<Button onClick={() => form.open({})}>Tạo khóa học</Button>} />
      <div className="rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-3.5 backdrop-blur-md">
        <CatalogFilterBar label="Tìm khóa học" placeholder="Tìm theo tên khóa hoặc môn…" searchText={list.searchText}
          onSearchText={list.setSearchText} onSubmit={list.submitSearch} onClear={list.clear}>
          <Select aria-label="Lọc theo môn" className={managementControl} value={list.query.sportId ?? ''}
            onChange={(event) => list.setFilter({ sportId: event.target.value ? Number(event.target.value) : undefined })}>
            <option value="">Tất cả môn</option>
            {sportList?.map((sport) => <option key={sport.id} value={sport.id}>{sport.name}</option>)}
          </Select>
          <Select aria-label="Trạng thái khóa học" className={managementControl} value={list.query.status}
            onChange={(event) => list.setFilter({ status: event.target.value })}>
            <option value="">Tất cả trạng thái</option>
            <option value="ACTIVE">Hoạt động</option>
            <option value="DISCONTINUED">Ngừng mở</option>
          </Select>
        </CatalogFilterBar>
      </div>
      {sportsError && (
        <InlineBanner variant="warning" title="Chưa tải được danh sách môn" description={sportsError}
          actionLabel="Thử lại" onAction={sports.retry} />
      )}
      <CatalogWriteError message={write.error} />
      <ManagementTable label="Danh mục khóa học" headers={columns} busy={list.resource.status === 'loading'}
        footer={<ManagementPagination page={list.query.page} totalCount={list.data?.totalCount} onPage={list.setPage} />}>
        {list.data?.items.length ? list.data.items.map((course) => (
          <tr key={course.id} className={managementRow}>
            <td className={`${managementCell} min-w-[200px] max-w-[300px]`}>
              <span className="block break-words font-semibold text-text-primary">{course.name}</span>
              <span className="block whitespace-nowrap text-xs text-text-muted">{course.sportName} · {levelLabel(course)}</span>
            </td>
            <td className={`${managementCell} whitespace-nowrap`}>
              <span className="block whitespace-nowrap">{course.standardSessions} buổi</span>
              <span className="block whitespace-nowrap tabular-nums text-xs text-text-muted">{formatVnd(course.suggestedPrice)}</span>
            </td>
            <td className={`${managementCell} whitespace-nowrap`}>
              <span className="block whitespace-nowrap">Tối thiểu {course.minStudents ?? '—'}</span>
              <span className="block whitespace-nowrap text-xs text-text-muted">{course.classCount} lớp</span>
            </td>
            <td className={`${managementCell} min-w-[200px] max-w-[360px] leading-[1.5]`}>
              <span className="line-clamp-2 text-text-secondary">{course.learningOutcomes}</span>
            </td>
            <td className={`${managementCell} whitespace-nowrap`}>
              <StatusDot tone={course.status === 'ACTIVE' ? 'success' : 'muted'} textClassName="whitespace-nowrap text-text-secondary"
                label={course.status === 'ACTIVE' ? 'Hoạt động' : 'Ngừng mở'} />
            </td>
            <td className={`${managementCell} whitespace-nowrap text-right`}>
              <TableActionGroup>
                <TableIconAction
                  label={`Đề cương ${course.name}`}
                  aria-label={`Đề cương ${course.name}`}
                  icon={<BookOpen className="h-4 w-4" aria-hidden="true" />}
                  onClick={() => setSyllabus(course)}
                />
                <TableIconAction
                  label={`Sửa khóa ${course.name}`}
                  aria-label={`Sửa khóa ${course.name}`}
                  icon={<Pencil className="h-4 w-4" aria-hidden="true" />}
                  onClick={() => form.open({ courseId: course.id })}
                />
                {course.status === 'ACTIVE' ? (
                  <TableIconAction
                    label={`Ngừng mở khóa ${course.name}`}
                    aria-label={`Ngừng mở khóa ${course.name}`}
                    disabled={write.pending}
                    icon={<PauseCircle className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => setConfirm({ course, action: 'discontinue' })}
                  />
                ) : (
                  <TableIconAction
                    label={`Mở lại khóa ${course.name}`}
                    aria-label={`Mở lại khóa ${course.name}`}
                    tone="accent"
                    disabled={write.pending}
                    icon={<PlayCircle className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => setConfirm({ course, action: 'reopen' })}
                  />
                )}
                <TableIconAction
                  label={`Xóa khóa ${course.name}`}
                  aria-label={`Xóa khóa ${course.name}`}
                  tone="danger"
                  disabled={write.pending}
                  icon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                  onClick={() => setConfirm({ course, action: 'delete' })}
                />
              </TableActionGroup>
            </td>
          </tr>
        )) : (
          <ManagementTableState columns={columns.length} resource={list.resource}
            unavailable="Danh mục khóa học chưa khả dụng." onRetry={list.reload}
            empty={list.isFiltered ? 'Không có khóa học phù hợp với bộ lọc.' : 'Chưa có khóa học nào.'}
            onClear={list.isFiltered ? list.clear : undefined} />
        )}
      </ManagementTable>
      {form.current && (() => {
        const { key, value } = form.current
        return (
          <CourseFormDialog key={key} courseId={value.courseId} sports={sportList} sportsError={sportsError}
            onRetrySports={sports.retry} onClose={() => form.close(key)} onOutdated={list.reload}
            onSaved={(title) => { form.close(key); saved(title) }} />
        )
      })()}
      <Drawer
        open={Boolean(syllabus)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setSyllabus(undefined)
        }}
        side="right"
        eyebrow={syllabus ? `${syllabus.sportName} · ${levelLabel(syllabus)}` : undefined}
        title={syllabus?.name ?? ''}
        description={
          syllabus
            ? `${syllabus.standardSessions} buổi chuẩn · Học phí gợi ý ${formatVnd(syllabus.suggestedPrice)}`
            : undefined
        }
        footer={
          <Button type="button" variant="secondary" onClick={() => setSyllabus(undefined)}>
            Đóng
          </Button>
        }
      >
        {syllabus && (
          <div className="flex flex-col gap-4 text-sm">
            <section className="rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-4 backdrop-blur-md">
              <h3 className="mb-1.5 font-sans text-[11px] font-semibold uppercase tracking-[0.06em] text-brand-orange">
                Mục tiêu đầu ra
              </h3>
              <p className="whitespace-pre-wrap break-words leading-[1.6] text-text-secondary">
                {syllabus.learningOutcomes}
              </p>
            </section>
            <section className="rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-4 backdrop-blur-md">
              <h3 className="mb-1.5 font-sans text-[11px] font-semibold uppercase tracking-[0.06em] text-brand-orange">
                Đề cương chi tiết
              </h3>
              <p className="whitespace-pre-wrap break-words leading-[1.65] text-text-secondary">
                {syllabus.syllabus}
              </p>
            </section>
          </div>
        )}
      </Drawer>
      {confirm && (confirm.action === 'delete' ? (
        <CatalogConfirm title={`Xóa khóa ${confirm.course.name}?`}
          description="Chỉ xóa được khóa chưa từng có lớp. Khóa đã có lớp hãy chuyển sang Ngừng mở."
          confirmLabel="Xóa khóa học" onCancel={() => setConfirm(undefined)}
          onConfirm={() => { apply(confirm.course, 'delete'); setConfirm(undefined) }} />
      ) : confirm.action === 'reopen' ? (
        <CatalogConfirm eyebrow="XÁC NHẬN MỞ LẠI KHÓA HỌC" tone="primary" title={`Mở lại khóa ${confirm.course.name}?`}
          description="Khóa học sẽ hoạt động trở lại để tạo lớp mới. Môn học của khóa cần đang ở trạng thái sử dụng."
          confirmLabel="Mở lại" onCancel={() => setConfirm(undefined)}
          onConfirm={() => { apply(confirm.course, 'reopen'); setConfirm(undefined) }} />
      ) : (
        <CatalogConfirm eyebrow="XÁC NHẬN THAY ĐỔI TRẠNG THÁI" title={`Ngừng mở khóa ${confirm.course.name}?`}
          description="Khóa sẽ không tạo được lớp mới. Các lớp đang có không bị ảnh hưởng."
          confirmLabel="Ngừng mở" onCancel={() => setConfirm(undefined)}
          onConfirm={() => { apply(confirm.course, 'discontinue'); setConfirm(undefined) }} />
      ))}
    </>
  )
}
