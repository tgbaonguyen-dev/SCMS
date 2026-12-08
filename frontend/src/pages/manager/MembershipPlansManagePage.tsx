import { useCallback, useState, type FormEvent } from 'react'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { managementControl } from '@/components/management/managementPresentation'
import { ManagementHeading, ManagementPagination } from '@/components/management/ManagementTable'
import { Button } from '@/components/ui/Button'
import { MANAGEMENT_PAGE_SIZE } from '@/features/management/managementQuery'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { listManagedMembershipPlans } from '@/features/membership/api/membershipPlanManagementApi'
import { MembershipPlanDialog, type MembershipPlanAction } from '@/features/membership/components/MembershipPlanDialog'
import { formatVnd } from '@/utils/currency'

export function MembershipPlansManagePage() {
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [action, setAction] = useState<MembershipPlanAction>()
  const [notice, setNotice] = useState('')
  const load = useCallback((signal: AbortSignal) => listManagedMembershipPlans({
    search, page, pageSize: MANAGEMENT_PAGE_SIZE,
  }, signal), [search, page])
  const { resource, retry } = useManagementQuery(load)
  const data = resource.status === 'ready' ? resource.data : undefined

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSearch(searchInput.trim())
    setPage(1)
  }

  function saved(message: string) {
    if (action?.kind === 'create') {
      setSearchInput('')
      setSearch('')
      setPage(1)
    } else if (action?.kind === 'delete' && (data?.items.length ?? 0) <= 1 && page > 1) {
      setPage(page - 1)
    }
    setAction(undefined)
    setNotice(message)
    retry()
  }

  return (
    <>
      <ManagementHeading title="Gói thành viên (Membership)"
        description="Gói theo thời hạn, cộng dồn tối đa 180 ngày khi mua mới và không tự động gia hạn."
        action={<Button onClick={() => setAction({ kind: 'create' })}>Tạo gói thành viên</Button>} />
      <form className="flex max-w-lg gap-2" onSubmit={submitSearch}>
        <input className={`${managementControl} w-full`} type="search" aria-label="Tìm gói thành viên"
          placeholder="Tìm theo tên gói…" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} />
        <Button variant="secondary" type="submit">Tìm</Button>
      </form>
      {notice && <p role="status" className="text-sm text-status-success">{notice}</p>}
      {resource.status === 'loading' && <p role="status" className="text-sm text-text-secondary">Đang tải danh mục gói…</p>}
      {resource.status === 'error' &&
        <InlineBanner variant="error" title="Không tải được danh mục gói" description={resource.message}
          actionLabel="Thử lại" onAction={retry} />}
      {data && <>
        {data.items.length === 0 && (
          <p role="status" className="text-sm text-text-secondary">
            {search ? 'Không tìm thấy gói phù hợp.' : 'Trang này chưa có gói thành viên.'}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data.items.map((plan) => (
            <article key={plan.id} className="flex min-w-0 flex-col gap-3 rounded border border-border-subtle bg-[#14171d]/80 backdrop-blur-sm p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h2 className="min-w-0 break-words font-display text-lg font-bold uppercase">{plan.name}</h2>
                <StatusDot tone={plan.isActive ? 'success' : 'muted'}
                  label={plan.isActive ? 'Đang bán' : 'Ngừng bán'} />
              </div>
              <p className="font-display text-[30px] font-bold text-brand-orange">
                {Number.isSafeInteger(plan.price) ? formatVnd(plan.price) : 'Giá vượt phạm vi hiển thị'}
              </p>
              <p className="text-sm">Thời hạn sử dụng {plan.durationDays} ngày</p>
              <p className="text-sm text-text-secondary">{plan.soldCount} bản ghi gói của học viên</p>
              {plan.description && <p className="whitespace-pre-wrap break-words text-sm text-text-secondary">{plan.description}</p>}
              <div className="mt-auto flex flex-wrap gap-2 pt-2">
                <Button variant="secondary" className="px-3" onClick={() => setAction({ kind: 'edit', plan })}>Chỉnh sửa</Button>
                <Button variant="secondary" className="px-3" onClick={() => setAction({ kind: 'sale', plan })}>
                  {plan.isActive ? 'Ngừng bán' : 'Bán lại'}
                </Button>
                {plan.soldCount === 0 && (
                  <Button variant="ghost" className="px-3 text-status-danger"
                    onClick={() => setAction({ kind: 'delete', plan })}>Xóa</Button>
                )}
              </div>
            </article>
          ))}
        </div>
        {(page > 1 || data.totalCount > MANAGEMENT_PAGE_SIZE) &&
          <ManagementPagination page={page} totalCount={data.totalCount} onPage={setPage} />}
      </>}
      <aside className="space-y-1 rounded border border-border-subtle bg-[#14171d]/80 backdrop-blur-sm p-4 text-sm text-text-secondary">
        <h2 className="font-display font-bold uppercase text-text-primary">Quy tắc áp dụng cho gói thành viên</h2>
        <p>Ngừng bán vẫn giữ gói trong danh mục quản lý. Có thể mở bán lại khi cần.</p>
        <p>Gói đã có bản ghi thành viên chỉ có thể ngừng bán. Giá và thời hạn của lượt mua trước được giữ nguyên.</p>
      </aside>
      {action &&
        <MembershipPlanDialog action={action} onClose={() => setAction(undefined)} onSaved={saved} onRefresh={retry} />}
    </>
  )
}
