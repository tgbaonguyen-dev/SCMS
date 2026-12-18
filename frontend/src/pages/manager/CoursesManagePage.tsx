import { useCallback, useState, type FormEvent } from 'react'
import { ToolbarField } from '@/components/management/ToolbarControls'
import { StatusFilter } from '@/components/management/StatusFilter'
import { dateSort, numberSort, textSort } from '@/features/catalog/sorting'
import { BookOpen, PauseCircle, Pencil, PlayCircle, Trash2 } from 'lucide-react'
import { StatusBadge } from '@/components/domain/StatusBadge'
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
import { Select } from '@/components/ui/Select'

// The table must fit without scrolling from 1280px; the least used column, the minimum class size, shows from 2xl
// and stays in the edit form. Counts sit left-aligned under their headers, like every other column.
const columns = ['Khóa học', 'Môn', 'Cấp độ', 'Số buổi', { label: 'Sĩ số tối thiểu', className: 'hidden 2xl:table-cell' }, 'Số lớp', 'Trạng thái', { label: 'Thao tác', align: 'right' }] as const
const levelTone = { BASIC: 'info', INTERMEDIATE: 'orange', ADVANCED: 'danger' } as const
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
      {(course) => <CourseForm course={course} {...props} />}
    </CatalogRecordDialog>
  )
}

function CourseForm({ course, sports, sportsError, onRetrySports, onClose, onSaved, onOutdated }: CourseFormProps & {
  course?: CourseDto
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
    <ManagementDialog size="wide" title={course ? 'Sửa khóa học' : 'Tạo khóa học'} onClose={close}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <CatalogWriteError message={error} />
        {stale && <CatalogStaleRecord />}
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
        </div>
        <CatalogField label="Mục tiêu đầu ra" required error={errors.learningOutcomes}>
          {(field) => <textarea {...field} rows={3} maxLength={2000} value={draft.learningOutcomes}
            onChange={(event) => set({ learningOutcomes: event.target.value })} />}
        </CatalogField>
        <CatalogField label="Đề cương" required error={errors.syllabus} hint="Dùng # cho tiêu đề, - cho từng mục và **chữ đậm** để nhấn mạnh.">
          {(field) => <textarea {...field} rows={7} maxLength={10000} value={draft.syllabus}
            onChange={(event) => set({ syllabus: event.target.value })} />}
        </CatalogField>
        {draft.syllabus && <section aria-label="Xem trước đề cương" className="rounded-lg border border-border-default bg-bg-surface p-3 text-sm">
          <p className="mb-2 font-medium text-text-secondary">Xem trước đề cương</p>
          <Syllabus text={draft.syllabus} />
        </section>}
        <CatalogFormActions pending={pending} blocked={stale} submitLabel="Lưu" onCancel={close} />
      </form>
    </ManagementDialog>
  )
}


const LEVEL_RANK: Record<string, number> = { BASIC: 1, INTERMEDIATE: 2, ADVANCED: 3 }

const COURSE_LOCAL = {
  clientKeys: ['level'],
  matches: (course: CourseDto, filters: Record<string, string>) =>
    !filters.level || (filters.level === 'NONE' ? !course.level : course.level === filters.level),
  searchText: (course: CourseDto) => `${course.name} ${course.sportName} ${levelLabel(course)}`,
  sorts: [
    textSort<CourseDto>('name-asc', 'Tên khóa A → Z', (course) => course.name),
    textSort<CourseDto>('name-desc', 'Tên khóa Z → A', (course) => course.name, 'desc'),
    textSort<CourseDto>('sport-asc', 'Môn A → Z', (course) => course.sportName),
    textSort<CourseDto>('sport-desc', 'Môn Z → A', (course) => course.sportName, 'desc'),
    numberSort<CourseDto>('level-asc', 'Cấp độ: Cơ bản → Nâng cao', (course) => LEVEL_RANK[course.level ?? ''] ?? null),
    numberSort<CourseDto>('level-desc', 'Cấp độ: Nâng cao → Cơ bản', (course) => LEVEL_RANK[course.level ?? ''] ?? null, 'desc'),
    numberSort<CourseDto>('classes-desc', 'Nhiều lớp nhất', (course) => course.classCount, 'desc'),
    numberSort<CourseDto>('classes-asc', 'Ít lớp nhất', (course) => course.classCount),
    numberSort<CourseDto>('sessions-desc', 'Nhiều buổi nhất', (course) => course.standardSessions, 'desc'),
    numberSort<CourseDto>('sessions-asc', 'Ít buổi nhất', (course) => course.standardSessions),
    numberSort<CourseDto>('min-students-asc', 'Sĩ số tối thiểu thấp → cao', (course) => course.minStudents),
    numberSort<CourseDto>('min-students-desc', 'Sĩ số tối thiểu cao → thấp', (course) => course.minStudents, 'desc'),
    dateSort<CourseDto>('newest', 'Mới tạo gần đây', (course) => course.createdAt),
  ],
  columnSorts: {
    'Khóa học': { asc: 'name-asc', desc: 'name-desc' },
    Môn: { asc: 'sport-asc', desc: 'sport-desc' },
    'Cấp độ': { asc: 'level-asc', desc: 'level-desc' },
    'Số buổi': { asc: 'sessions-asc', desc: 'sessions-desc', first: 'desc' as const },
    'Sĩ số tối thiểu': { asc: 'min-students-asc', desc: 'min-students-desc' },
    'Số lớp': { asc: 'classes-asc', desc: 'classes-desc', first: 'desc' as const },
  },
}

export function CoursesManagePage() {
  const { showToast } = useToast()
  const list = useCatalogList(listCourses, { status: '', level: '', sportId: undefined as number | undefined }, COURSE_LOCAL)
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
      <CatalogFilterBar label="Tìm khóa học" placeholder="Tìm theo tên khóa hoặc môn…" searchText={list.searchText}
          onSearchText={list.setSearchText} onSubmit={list.submitSearch} onClear={list.clear} isFiltered={list.isFiltered} resultCount={list.data?.totalCount} sort={list.toolbarSort} instant>
          <ToolbarField label="Môn">
<Select aria-label="Lọc theo môn" className={managementControl} value={list.query.sportId ?? ''}
            onChange={(event) => list.setFilter({ sportId: event.target.value ? Number(event.target.value) : undefined })}>
            <option value="">Tất cả môn</option>
            {sportList?.map((sport) => <option key={sport.id} value={sport.id}>{sport.name}</option>)}
          </Select>
</ToolbarField>
<StatusFilter label="Cấp độ khóa học" title="Cấp độ" value={list.query.level} onChange={(level) => list.setFilter({ level })}
            options={[...Object.entries(COURSE_LEVELS).map(([value, label]) => ({ value, label })), { value: 'NONE', label: 'Chưa phân cấp' }]} />
<StatusFilter label="Trạng thái khóa học" value={list.query.status} onChange={(status) => list.setFilter({ status })}
            options={[{ value: 'ACTIVE', label: 'Hoạt động' }, { value: 'DISCONTINUED', label: 'Ngừng mở' }]} />
        </CatalogFilterBar>
      {sportsError && (
        <InlineBanner variant="warning" title="Chưa tải được danh sách môn" description={sportsError}
          actionLabel="Thử lại" onAction={sports.retry} />
      )}
      <CatalogWriteError message={write.error} />
      <ManagementTable label="Danh mục khóa học" stickyActions headers={columns} columnSorts={list.columnSorts} sort={list.tableSort} busy={list.resource.status === 'loading'}
        footer={<ManagementPagination page={list.query.page} pageSize={list.query.pageSize} totalCount={list.data?.totalCount} onPage={list.setPage} onPageSize={list.setPageSize} />}>
        {list.data?.items.length ? list.data.items.map((course) => (
          <tr key={course.id} className={managementRow}>
            <td className={`${managementCell} min-w-40 break-words font-semibold text-text-primary`}>{course.name}</td>
            <td className={`${managementCell} whitespace-nowrap`}>{course.sportName}</td>
            <td className={`${managementCell} whitespace-nowrap`}>
              <StatusBadge tone={course.level ? levelTone[course.level] ?? 'muted' : 'muted'}>{levelLabel(course)}</StatusBadge>
            </td>
            <td className={`${managementCell} whitespace-nowrap tabular-nums`}>{course.standardSessions}</td>
            <td className={`${managementCell} hidden whitespace-nowrap tabular-nums 2xl:table-cell`}>{course.minStudents ?? '—'}</td>
            <td className={`${managementCell} whitespace-nowrap tabular-nums text-text-primary`}>{course.classCount}</td>
            <td className={managementCell}>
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
      {syllabus && (
        <ManagementDialog size="wide" title={syllabus.name} onClose={() => setSyllabus(undefined)}
          description={`${syllabus.sportName} · ${levelLabel(syllabus)} · ${syllabus.standardSessions} buổi chuẩn · ${syllabus.classCount} lớp đã mở`}>
          <div className="flex flex-col gap-4 text-sm">
            <section className="rounded-[8px] border border-border-default bg-bg-card p-4 backdrop-blur-md">
              <h3 className="mb-1.5 font-sans text-xs font-semibold uppercase tracking-[0.06em] text-brand-orange">
                Mục tiêu đầu ra
              </h3>
              <p className="whitespace-pre-wrap break-words leading-[1.6] text-text-secondary">
                {syllabus.learningOutcomes}
              </p>
            </section>
            <section className="rounded-[8px] border border-border-default bg-bg-card p-4 backdrop-blur-md">
              <h3 className="mb-1.5 font-sans text-xs font-semibold uppercase tracking-[0.06em] text-brand-orange">
                Đề cương chi tiết
              </h3>
              <Syllabus text={syllabus.syllabus} />
            </section>
          </div>
          <div className="mt-4 flex justify-end">
            <Button variant="secondary" onClick={() => setSyllabus(undefined)}>Đóng</Button>
          </div>
        </ManagementDialog>
      )}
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

function Syllabus({ text }: { text: string }) {
  return <div className="space-y-2 break-words py-2 text-sm leading-relaxed text-text-secondary">
    {text.split(/\r?\n/).map((line, index) => {
      const parts = line.replace(/^(#{1,4}|[-*])\s+/, '').split(/(\*\*.+?\*\*)/g)
      const content = parts.map((part, i) => part.startsWith('**') && part.endsWith('**')
        ? <strong key={i}>{part.slice(2, -2)}</strong> : part)
      if (/^#{1,4}\s/.test(line)) return <h4 key={index} className="pt-2 text-base font-semibold text-text-primary">{content}</h4>
      if (/^[-*]\s/.test(line)) return <ul key={index} className="list-disc pl-5"><li>{content}</li></ul>
      return <p key={index}>{content}</p>
    })}
  </div>
}
