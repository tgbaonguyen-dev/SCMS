import { useCallback, useState, type FormEvent } from 'react'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Select'
import { TextField } from '@/components/ui/TextField'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { httpRequest } from '@/lib/http/httpClient'
import { useCatalogMutation } from '../hooks/useCatalogMutation'
import { CatalogField, CatalogWriteError } from './CatalogControls'

const catalogs = {
  'room-types': { label: 'Loại phòng', max: 150, target: 'phòng' },
  'equipment-units': { label: 'Đơn vị tính', max: 50, target: 'thiết bị' },
}

type Catalog = keyof typeof catalogs
interface Option { id: number; name: string }

function useOptions(catalog: Catalog) {
  const load = useCallback(async (signal: AbortSignal) => {
    const items = await httpRequest<Option[]>(`/api/${catalog}`, { signal })
    if (!Array.isArray(items) || !items.every(item => Number.isInteger(item?.id) && typeof item.name === 'string' && item.name.trim())) {
      throw new Error('Dữ liệu danh mục không hợp lệ.')
    }
    return items
  }, [catalog])
  return useManagementQuery(load, { auxiliary: true })
}

function LoadError({ message, retry }: { message: string; retry: () => void }) {
  return <div role="alert" className="flex items-center justify-between gap-2 text-sm text-status-danger">
    {message}
    <Button type="button" variant="secondary" onClick={retry}>Thử lại</Button>
  </div>
}

export function CatalogSelect({ catalog, value, error, onChange }: {
  catalog: Catalog
  value: string
  error?: string
  onChange: (value: string) => void
}) {
  const { resource, retry } = useOptions(catalog)
  const { label } = catalogs[catalog]
  if (resource.status === 'error') return <LoadError message={resource.message} retry={retry} />
  const items = resource.status === 'ready' ? resource.data : []
  const hint = resource.status === 'ready' && items.length === 0
    ? `Danh mục trống. Hãy thêm mục trong “${label}” trước khi tạo mới.`
    : undefined
  return (
    <CatalogField label={label} required error={error} hint={hint}>
      {field => (
        <Select {...field} required disabled={!items.length} value={value} onValueChange={onChange}
          options={[
            { value: '', label: resource.status === 'loading' ? 'Đang tải…' : `Chọn ${label.toLowerCase()}`, disabled: true },
            ...items.map(item => ({ value: item.name, label: item.name })),
          ]} />
      )}
    </CatalogField>
  )
}

export function CatalogButton({ catalog, onChanged }: { catalog: Catalog; onChanged: () => void }) {
  const [open, setOpen] = useState(false)
  return <>
    <Button variant="secondary" data-testid={catalog} onClick={() => setOpen(true)}>{catalogs[catalog].label}</Button>
    {open && <CatalogEditor catalog={catalog} onChanged={onChanged} onClose={() => setOpen(false)} />}
  </>
}

function CatalogEditor({ catalog, onChanged, onClose }: {
  catalog: Catalog
  onChanged: () => void
  onClose: () => void
}) {
  const { label, max, target } = catalogs[catalog]
  const { resource, retry } = useOptions(catalog)
  const { run, pending, error, clearError } = useCatalogMutation()
  const [name, setName] = useState('')
  const [editing, setEditing] = useState<Option>()
  const [deleting, setDeleting] = useState<Option>()
  const path = `/api/${catalog}`

  function reset() {
    setName('')
    setEditing(undefined)
    setDeleting(undefined)
    clearError()
  }

  function saved() {
    reset()
    retry()
    onChanged()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!name.trim() || deleting) return
    void run(async () => {
      await httpRequest<Option>(editing ? `${path}/${editing.id}` : path, {
        method: editing ? 'PUT' : 'POST', body: { name: name.trim() },
      })
      saved()
    })
  }

  return (
    <ManagementDialog title={label} onClose={() => { if (!pending) onClose() }}>
      <div className="flex h-full flex-col gap-4 text-sm">
        {deleting ? (
          <div className="grid gap-3">
            <p className="wrap-anywhere">Xóa “{deleting.name}” khỏi danh mục? Chỉ xóa được khi chưa có {target} sử dụng.</p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" disabled={pending} onClick={reset}>Hủy</Button>
              <Button disabled={pending} data-testid="confirm-option-delete" onClick={() => void run(async () => {
                await httpRequest<void>(`${path}/${deleting.id}`, { method: 'DELETE' })
                saved()
              })}>Xác nhận xóa</Button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="grid gap-3">
            <TextField label={`Tên ${label.toLowerCase()}`} required value={name} maxLength={max} disabled={pending}
              data-testid="option-name" onChange={event => { clearError(); setName(event.target.value) }} />
            <div className="flex flex-wrap items-center justify-end gap-2">
              {editing && <>
                <p className="mr-auto basis-full text-text-secondary">Đổi tên sẽ cập nhật mọi {target} đang sử dụng mục này.</p>
                <Button type="button" variant="secondary" disabled={pending} onClick={reset}>Hủy</Button>
              </>}
              <Button type="submit" data-testid="save-option" disabled={pending || !name.trim() || name.trim() === editing?.name}>
                {editing ? 'Lưu tên mới' : 'Thêm mới'}
              </Button>
            </div>
          </form>
        )}
        <CatalogWriteError message={error} />
        {resource.status === 'ready' && <p className="text-sm font-medium text-text-secondary">
          {label} hiện có ({resource.data.length})
        </p>}
        {resource.status === 'error' && <LoadError message={resource.message} retry={retry} />}
        {resource.status === 'loading' && <p role="status">Đang tải danh mục…</p>}
        {resource.status === 'ready' && !resource.data.length && <p>Danh mục chưa có dữ liệu.</p>}
        {resource.status === 'ready' && (
          <ul className="min-h-40 flex-1 divide-y divide-white/10 overflow-y-auto border-t border-white/10">
            {resource.data.map(item => (
              <li key={item.id} className="flex items-center gap-2 py-2">
                <span className="min-w-0 flex-1 wrap-anywhere first-letter:uppercase">{item.name}</span>
                <button type="button" aria-label={`Sửa ${item.name}`} data-testid={`edit-option-${item.id}`}
                  className="cursor-pointer p-2 hover:underline disabled:opacity-40" disabled={pending || !!deleting || !!editing}
                  onClick={() => { clearError(); setEditing(item); setName(item.name) }}>Sửa</button>
                <button type="button" aria-label={`Xóa ${item.name}`} data-testid={`delete-option-${item.id}`}
                  className="cursor-pointer p-2 text-status-danger hover:underline disabled:opacity-40" disabled={pending || !!deleting || !!editing}
                  onClick={() => { clearError(); setDeleting(item) }}>Xóa</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </ManagementDialog>
  )
}
