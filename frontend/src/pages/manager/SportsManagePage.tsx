import { useCallback, useState, type ChangeEvent, type FormEvent } from 'react'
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
import { managementCell, managementControl, managementRow } from '@/components/management/managementPresentation'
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
import { Select } from '@/components/ui/Select'

const columns = ['Tên môn học', 'Số khóa học', 'Trạng thái', 'Thao tác']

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
      {(sport, reload) => <SportForm sport={sport} onReload={reload} {...props} />}
    </CatalogRecordDialog>
  )
}

function SportForm({ sport, onReload, onClose, onSaved, onOutdated }: SportFormProps & {
  sport?: SportDto
  onReload?: () => void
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
    <ManagementDialog title={sport ? 'Sửa môn học' : 'Thêm môn học'} onClose={close}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <CatalogWriteError message={error} />
        {stale && onReload && <CatalogStaleRecord onReload={onReload} />}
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

export function SportsManagePage() {
  const { showToast } = useToast()
  const list = useCatalogList(listSports, { status: '' })
  const form = useFormInstance<{ sportId?: number }>()
  const [confirm, setConfirm] = useState<{ sport: SportDto; action: 'deactivate' | 'delete' }>()
  const write = useCatalogMutation()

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

  return (
    <>
      <ManagementHeading title="Môn Học"
        action={<Button onClick={() => form.open({})}>Thêm môn học</Button>} />
      <div className="rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-3.5 backdrop-blur-md">
        <CatalogFilterBar label="Tìm môn học" placeholder="Tìm theo tên môn…" searchText={list.searchText}
          onSearchText={list.setSearchText} onSubmit={list.submitSearch} onClear={list.clear}>
          <Select aria-label="Trạng thái môn học" className={managementControl} value={list.query.status}
            onChange={(event) => list.setFilter({ status: event.target.value })}>
            <option value="">Tất cả trạng thái</option>
            <option value="ACTIVE">Đang sử dụng</option>
            <option value="INACTIVE">Ngừng sử dụng</option>
          </Select>
        </CatalogFilterBar>
      </div>
      <CatalogWriteError message={write.error} />
      <ManagementTable label="Danh sách môn học" headers={columns} busy={list.resource.status === 'loading'}
        footer={<ManagementPagination page={list.query.page} totalCount={list.data?.totalCount} onPage={list.setPage} />}>
        {list.data?.items.length ? list.data.items.map((sport) => (
          <tr key={sport.id} className={managementRow}>
            <td className={`${managementCell} min-w-[200px] max-w-[360px] leading-[1.5]`}>
              <span className="block whitespace-nowrap font-semibold text-text-primary">{sport.name}</span>
              {sport.description && <span className="block truncate text-xs text-text-muted">{sport.description}</span>}
            </td>
            <td className={`${managementCell} whitespace-nowrap tabular-nums`}>{sport.courseCount} khóa học</td>
            <td className={`${managementCell} whitespace-nowrap`}>
              <StatusDot tone={sport.status === 'ACTIVE' ? 'success' : 'muted'} textClassName="whitespace-nowrap text-text-secondary"
                label={sport.status === 'ACTIVE' ? 'Đang sử dụng' : 'Ngừng sử dụng'} />
            </td>
            <td className={`${managementCell} whitespace-nowrap text-right`}>
              <TableActionGroup>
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
            </td>
          </tr>
        )) : (
          <ManagementTableState columns={columns.length} resource={list.resource}
            unavailable="Danh sách môn học chưa khả dụng." onRetry={list.reload}
            empty={list.isFiltered ? 'Không có môn học phù hợp với bộ lọc.' : 'Chưa có môn học nào.'}
            onClear={list.isFiltered ? list.clear : undefined} />
        )}
      </ManagementTable>
      {form.current && (() => {
        const { key, value } = form.current
        return (
          <SportFormDialog key={key} sportId={value.sportId} onClose={() => form.close(key)}
            onOutdated={list.reload} onSaved={(title) => { form.close(key); saved(title) }} />
        )
      })()}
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
