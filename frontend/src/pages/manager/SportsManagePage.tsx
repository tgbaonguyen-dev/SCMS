import { useCallback, useState, type ChangeEvent, type FormEvent } from 'react'
import { StatusFilter } from '@/components/management/StatusFilter'
import { dateSort, numberSort, textSort } from '@/features/catalog/sorting'
import { PauseCircle, Pencil, PlayCircle, Trash2 } from 'lucide-react'
import { StatusDot } from '@/components/domain/StatusDot'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import {
  ManagementHeading,
  ManagementPagination,
  ManagementTable,
  ManagementTableState,
  TableActionGroup,
  TableIconAction,
} from '@/components/management/ManagementTable'
import { managementCell, managementRow } from '@/components/management/managementPresentation'
import { ViewToggle, type ListView } from '@/components/management/ViewToggle'
import { RoomImage } from '@/features/catalog/components/RoomImage'
import { ZoomableImage } from '@/features/catalog/components/ZoomableImage'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/TextField'
import { createSport, deleteSport, getSport, listSports, updateSport } from '@/features/catalog/api/catalogApi'
import { CatalogConfirm } from '@/features/catalog/components/CatalogConfirm'
import { CatalogField, CatalogFilterBar, CatalogFormActions, CatalogStaleRecord, CatalogWriteError } from '@/features/catalog/components/CatalogControls'
import { CatalogRecordDialog } from '@/features/catalog/components/CatalogRecordDialog'
import { useCatalogList } from '@/features/catalog/hooks/useCatalogList'
import { useCatalogMutation } from '@/features/catalog/hooks/useCatalogMutation'
import { useFormInstance } from '@/features/catalog/hooks/useFormInstance'
import { isOutdated, sameSportContent, toSportInput } from '@/features/catalog/schemas/catalogRecords'
import { validateSport, type FieldErrors, type SportDraft } from '@/features/catalog/schemas/catalogValidation'
import type { SportDto } from '@/features/catalog/types/catalog.types'
import { useToast } from '@/hooks/useToast'
import { ApiError } from '@/lib/http/httpClient'
import {
  IMAGE_UPLOAD_ACCEPT,
  resolveUploadedImageUrl,
  uploadImageApi,
} from '@/lib/uploads/imageUpload'
import { formatDateVn } from '@/utils/date'
import { HoverText } from '@/components/management/HoverText'

const columns = ['Môn học', { label: 'Mô tả', className: 'hidden lg:table-cell' }, { label: 'Khóa học', align: 'right', className: 'hidden w-32 whitespace-nowrap sm:table-cell' }, { label: 'Cập nhật', className: 'hidden w-32 whitespace-nowrap xl:table-cell' }, { label: 'Trạng thái', className: 'w-44' }, { label: 'Thao tác', align: 'right', className: 'w-40' }] as const

interface SportFormProps {
  onClose: () => void
  onSaved: (message: string) => void
  /** The list behind the dialog no longer matches the server. */
  onOutdated: () => void
}

/** Create when `sportId` is absent; otherwise edit, starting from the sport's latest detail. */
function SportFormDialog({ sportId, ...props }: SportFormProps & { sportId?: number }) {
  return sportId === undefined ? <SportForm {...props} /> : <SportEditDialog sportId={sportId} {...props} />
}

function SportEditDialog({ sportId, ...props }: SportFormProps & { sportId: number }) {
  const load = useCallback((signal: AbortSignal) => getSport(sportId, signal), [sportId])
  return (
    <CatalogRecordDialog title="Sửa môn học" load={load} onClose={props.onClose} onOutdated={props.onOutdated}>
      {(sport) => <SportForm sport={sport} {...props} />}
    </CatalogRecordDialog>
  )
}

function SportForm({ sport, onClose, onSaved, onOutdated }: SportFormProps & {
  sport?: SportDto
}) {
  const [stale, setStale] = useState(false)
  const [draft, setDraft] = useState<SportDraft>({
    name: sport?.name ?? '',
    description: sport?.description ?? '',
    imageUrl: sport?.imageUrl ?? '',
  })
  const [errors, setErrors] = useState<FieldErrors<keyof SportDraft>>({})
  const [uploadingImage, setUploadingImage] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const { pending, error, run } = useCatalogMutation()
  const set = (patch: Partial<SportDraft>) => setDraft((previous) => ({ ...previous, ...patch }))
  const close = () => { if (!pending && !uploadingImage) onClose() }

  async function handleImageUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || uploadingImage || pending) return
    setUploadError('')
    setUploadingImage(true)
    try {
      const uploaded = await uploadImageApi(file, 'sports')
      set({ imageUrl: uploaded.url })
      setErrors((prev) => ({ ...prev, imageUrl: undefined }))
    } catch (failure) {
      setUploadError(
        failure instanceof ApiError ? failure.message : 'Không thể tải ảnh môn học lên.',
      )
    } finally {
      setUploadingImage(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (uploadingImage) return
    const result = validateSport(draft, sport?.imageUrl)
    setErrors(result.errors ?? {})
    if (!result.value) return
    const input = result.value
    void run(async () => {
      if (!sport) {
        await createSport(input)
        onSaved('Đã thêm môn học')
        return
      }
      try {
        const latest = await getSport(sport.id)
        if (!sameSportContent(latest, sport)) {
          setStale(true)
          onOutdated()
          return
        }
        // No status in the body: a status changed elsewhere stays as it is.
        await updateSport(sport.id, input)
        onSaved('Đã cập nhật môn học')
      } catch (failure) {
        if (isOutdated(failure)) onOutdated()
        throw failure
      }
    })
  }

  return (
    <ManagementDialog size="standard" title={sport ? 'Sửa môn học' : 'Thêm môn học'} onClose={close}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <CatalogWriteError message={error} />
        {stale && <CatalogStaleRecord />}
        <TextField label="Tên môn học" required value={draft.name} maxLength={150} error={errors.name}
          onChange={(event) => set({ name: event.target.value })} />
        <CatalogField label="Mô tả" error={errors.description}>
          {(field) => <textarea {...field} rows={4} maxLength={2000} value={draft.description}
            onChange={(event) => set({ description: event.target.value })} />}
        </CatalogField>
        <div className="flex flex-col gap-2">
          <TextField label="Đường dẫn ảnh" type="text" value={draft.imageUrl} maxLength={1000}
            placeholder="/uploads/sports/… hoặc https://…" error={errors.imageUrl}
            onChange={(event) => set({ imageUrl: event.target.value })} />
          <div className="flex flex-wrap items-center gap-3">
            <label
              className={`inline-flex h-[36px] items-center justify-center rounded-[6px] border border-white/[0.12] bg-white/[0.04] px-3 text-xs font-semibold uppercase tracking-[0.32px] text-text-primary transition-colors ${
                pending || uploadingImage
                  ? 'cursor-not-allowed opacity-60'
                  : 'cursor-pointer hover:border-brand-orange/70 hover:bg-white/[0.07]'
              }`}
            >
              {uploadingImage ? 'Đang tải ảnh…' : 'Tải ảnh lên'}
              <input
                type="file"
                accept={IMAGE_UPLOAD_ACCEPT}
                disabled={pending || uploadingImage}
                onChange={(event) => void handleImageUpload(event)}
                className="hidden"
              />
            </label>
            <span className="text-xs text-text-muted">JPG, PNG hoặc WEBP, tối đa 5 MB.</span>
          </div>
          {uploadError && <p role="alert" className="text-xs text-status-danger">{uploadError}</p>}
          {draft.imageUrl.trim() && (
            <img
              src={resolveUploadedImageUrl(draft.imageUrl.trim())}
              alt="Xem trước ảnh môn học"
              className="h-24 w-40 rounded-[6px] border border-white/[0.08] object-cover"
            />
          )}
        </div>
        <CatalogFormActions pending={pending || uploadingImage} blocked={stale} submitLabel="Lưu" onCancel={close} />
      </form>
    </ManagementDialog>
  )
}


const SPORT_LOCAL = {
  searchText: (sport: SportDto) => sport.name,
  sorts: [
    textSort<SportDto>('name-asc', 'Tên A → Z', (sport) => sport.name),
    textSort<SportDto>('name-desc', 'Tên Z → A', (sport) => sport.name, 'desc'),
    numberSort<SportDto>('courses-desc', 'Nhiều khóa học nhất', (sport) => sport.courseCount, 'desc'),
    numberSort<SportDto>('courses-asc', 'Ít khóa học nhất', (sport) => sport.courseCount),
    dateSort<SportDto>('updated-desc', 'Cập nhật mới nhất', (sport) => sport.updatedAt, 'desc'),
    dateSort<SportDto>('updated-asc', 'Cập nhật cũ nhất', (sport) => sport.updatedAt, 'asc'),
    dateSort<SportDto>('newest', 'Mới tạo gần đây', (sport) => sport.createdAt),
  ],
  columnSorts: {
    'Môn học': { asc: 'name-asc', desc: 'name-desc' },
    'Khóa học': { asc: 'courses-asc', desc: 'courses-desc', first: 'desc' as const },
    'Cập nhật': { asc: 'updated-asc', desc: 'updated-desc', first: 'desc' as const },
  },
}

export function SportsManagePage() {
  const { showToast } = useToast()
  const list = useCatalogList(listSports, { status: '' }, SPORT_LOCAL)
  const form = useFormInstance<{ sportId?: number }>()
  const [confirm, setConfirm] = useState<{ sport: SportDto; action: 'deactivate' | 'delete' }>()
  const [selected, setSelected] = useState<SportDto>()
  const write = useCatalogMutation()
  const [view, setView] = useState<ListView>('table')

  // Page-level writes end here and leave any open form alone; a form closes only itself.
  function saved(title: string) {
    write.clearError()
    showToast({ variant: 'success', title })
    list.reload()
  }

  // After any failed write the row may be outdated (or the outcome unknown), so read the list again.
  const writeThenRefresh = (task: () => Promise<void>) => void write.run(async () => {
    try {
      await task()
    } catch (failure) {
      list.reload()
      throw failure
    }
  })

  // The row only identifies the sport: the body comes from its latest detail, with status replaced.
  const setStatus = (sport: SportDto, status: SportDto['status']) => writeThenRefresh(async () => {
    const latest = await getSport(sport.id)
    if (latest.status === status) {
      saved('Môn học đã ở trạng thái này, không cần thay đổi')
      return
    }
    await updateSport(latest.id, { ...toSportInput(latest), status })
    saved(status === 'ACTIVE' ? 'Môn học đã được sử dụng lại' : 'Đã ngừng sử dụng môn học')
  })

  const remove = (sport: SportDto) => writeThenRefresh(async () => {
    await deleteSport(sport.id)
    saved('Đã xóa môn học')
  })

  const actionsFor = (sport: SportDto) => (
    <TableActionGroup className="max-sm:gap-0">
                <TableIconAction
                  label={`Sửa môn ${sport.name}`}
                  aria-label={`Sửa môn ${sport.name}`}
                  icon={<Pencil className="h-4 w-4" aria-hidden="true" />}
                  onClick={() => form.open({ sportId: sport.id })}
                />
                {sport.status === 'ACTIVE' ? (
                  <TableIconAction
                    label={`Ngừng sử dụng môn ${sport.name}`}
                    aria-label={`Ngừng sử dụng môn ${sport.name}`}
                    disabled={write.pending}
                    icon={<PauseCircle className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => setConfirm({ sport, action: 'deactivate' })}
                  />
                ) : (
                  <TableIconAction
                    label={`Sử dụng lại môn ${sport.name}`}
                    aria-label={`Sử dụng lại môn ${sport.name}`}
                    tone="accent"
                    disabled={write.pending}
                    icon={<PlayCircle className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => setStatus(sport, 'ACTIVE')}
                  />
                )}
                <TableIconAction
                  label={`Xóa môn ${sport.name}`}
                  aria-label={`Xóa môn ${sport.name}`}
                  tone="danger"
                  disabled={write.pending}
                  icon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                  onClick={() => setConfirm({ sport, action: 'delete' })}
                />
              </TableActionGroup>
  )

  return (
    <>
      <ManagementHeading title="Môn Học"
        action={<div className="flex flex-wrap gap-2">
          <ViewToggle value={view} onChange={setView} />
          <Button onClick={() => form.open({})}>Thêm môn học</Button>
        </div>} />
      <CatalogFilterBar label="Tìm môn học" placeholder="Tìm theo tên môn…" searchText={list.searchText}
          onSearchText={list.setSearchText} onSubmit={list.submitSearch} onClear={list.clear} isFiltered={list.isFiltered} resultCount={list.data?.totalCount} sort={list.toolbarSort && { ...list.toolbarSort, inHeaders: view === 'table' }} instant>
<StatusFilter label="Trạng thái môn học" value={list.query.status} onChange={(status) => list.setFilter({ status })}
            options={[{ value: 'ACTIVE', label: 'Đang sử dụng' }, { value: 'INACTIVE', label: 'Ngừng sử dụng' }]} />
        </CatalogFilterBar>
      <CatalogWriteError message={write.error} />
      {view === 'grid' && list.data?.items.length ? (
        <>
          <ul aria-label="Danh sách môn học dạng lưới" className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3 min-[90rem]:grid-cols-4">
            {list.data.items.map((sport) => (
              <li key={sport.id} className="min-w-0">
                <article className="flex h-full flex-col overflow-hidden rounded-xl border border-border-default bg-bg-card transition-colors hover:border-white/[0.16]">
                  <ZoomableImage src={sport.imageUrl ?? undefined} title={sport.name} className="aspect-[16/10] w-full" />
                  <div className="flex min-w-0 grow flex-col gap-2.5 p-4">
                    <button type="button" aria-label={`Chi tiết môn ${sport.name}`} onClick={() => setSelected(sport)}
                      className="line-clamp-2 text-left text-base font-semibold text-text-primary hover:text-brand-orange hover:underline">
                      {sport.name}
                    </button>
                    <span className="text-xs tabular-nums text-text-muted">{sport.courseCount} khóa học</span>
                    <StatusDot tone={sport.status === 'ACTIVE' ? 'success' : 'muted'} textClassName="whitespace-normal text-text-secondary"
                      label={sport.status === 'ACTIVE' ? 'Đang sử dụng' : 'Ngừng sử dụng'} />
                    <div className="mt-auto flex justify-end border-t border-white/[0.07] pt-3">{actionsFor(sport)}</div>
                  </div>
                </article>
              </li>
            ))}
          </ul>
          <div className="overflow-hidden rounded-xl border border-border-default bg-bg-card">
            <ManagementPagination page={list.query.page} pageSize={list.query.pageSize} totalCount={list.data.totalCount} onPage={list.setPage} />
          </div>
        </>
      ) : (
      <ManagementTable label="Danh sách môn học" headers={columns} columnSorts={list.columnSorts} sort={list.tableSort} busy={list.resource.status === 'loading'}
        footer={<ManagementPagination page={list.query.page} pageSize={list.query.pageSize} totalCount={list.data?.totalCount} onPage={list.setPage} onPageSize={list.setPageSize} />}>
        {list.data?.items.length ? list.data.items.map((sport) => (
          <tr key={sport.id} className={managementRow}>
            <td className={`${managementCell} min-w-24 lg:min-w-48`}>
              <div className="flex items-center gap-3">
                <ZoomableImage src={sport.imageUrl ?? undefined} title={sport.name} className="h-12 w-[4.5rem] rounded-md" />
                <div className="min-w-0">
                  <button type="button" className="text-left font-semibold text-text-primary hover:text-brand-orange hover:underline"
                    aria-label={`Chi tiết môn ${sport.name}`} onClick={() => setSelected(sport)}>
                    {sport.name}
                  </button>
                </div>
              </div>
            </td>
            <td className={`${managementCell} hidden max-w-xs lg:table-cell`}>
              <HoverText text={sport.description ?? ''} emptyLabel="Chưa có mô tả" />
            </td>
            <td className={`${managementCell} hidden whitespace-nowrap text-right tabular-nums sm:table-cell`}>{sport.courseCount}</td>
            <td className={`${managementCell} hidden whitespace-nowrap tabular-nums xl:table-cell`}>{formatDateVn(sport.updatedAt)}</td>
            <td className={managementCell}>
              <StatusDot tone={sport.status === 'ACTIVE' ? 'success' : 'muted'} textClassName="whitespace-normal text-text-secondary"
                label={sport.status === 'ACTIVE' ? 'Đang sử dụng' : 'Ngừng sử dụng'} />
            </td>
            <td className={`${managementCell} whitespace-nowrap text-right max-sm:px-2`}>
              {actionsFor(sport)}
            </td>
          </tr>
        )) : (
          <ManagementTableState columns={columns.length} resource={list.resource}
            unavailable="Danh sách môn học chưa khả dụng." onRetry={list.reload}
            empty={list.isFiltered ? 'Không có môn học phù hợp với bộ lọc.' : 'Chưa có môn học nào.'}
            onClear={list.isFiltered ? list.clear : undefined} />
        )}
      </ManagementTable>
      )}
      {form.current && (() => {
        const { key, value } = form.current
        return (
          <SportFormDialog key={key} sportId={value.sportId} onClose={() => form.close(key)}
            onOutdated={list.reload} onSaved={(title) => { form.close(key); saved(title) }} />
        )
      })()}
      {selected && (
        <ManagementDialog size="standard" title={selected.name} onClose={() => setSelected(undefined)}>
          <RoomImage key={selected.imageUrl ?? ''} src={selected.imageUrl ?? undefined} alt={`Ảnh môn ${selected.name}`} className="mb-4 aspect-[16/7] w-full rounded-lg" />
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-text-muted">Trạng thái</dt><dd>{selected.status === 'ACTIVE' ? 'Đang sử dụng' : 'Ngừng sử dụng'}</dd></div>
            <div><dt className="text-text-muted">Khóa học</dt><dd className="tabular-nums">{selected.courseCount}</dd></div>
          </dl>
          <h3 className="mt-6 text-section-heading font-semibold">Mô tả</h3>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm text-text-secondary">{selected.description || 'Chưa có mô tả.'}</p>
        </ManagementDialog>
      )}
      {confirm && (confirm.action === 'delete' ? (
        <CatalogConfirm title={`Xóa môn ${confirm.sport.name}?`}
          description="Chỉ xóa được môn chưa có khóa học. Môn đã có khóa học hãy chuyển sang Ngừng sử dụng."
          confirmLabel="Xóa môn" onCancel={() => setConfirm(undefined)}
          onConfirm={() => { remove(confirm.sport); setConfirm(undefined) }} />
      ) : (
        <CatalogConfirm eyebrow="XÁC NHẬN THAY ĐỔI TRẠNG THÁI" title={`Ngừng sử dụng môn ${confirm.sport.name}?`}
          description="Môn sẽ không chọn được cho khóa học mới hoặc phòng. Khóa học, lớp và phòng hiện có không thay đổi."
          confirmLabel="Ngừng sử dụng" onCancel={() => setConfirm(undefined)}
          onConfirm={() => { setStatus(confirm.sport, 'INACTIVE'); setConfirm(undefined) }} />
      ))}
    </>
  )
}
