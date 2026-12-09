import { useCallback, useState, type FormEvent } from 'react'
import { PauseCircle, Pencil, PlayCircle, Trash2 } from 'lucide-react'
import { motion } from 'motion/react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { managementControl } from '@/components/management/managementPresentation'
import {
  ManagementHeading,
  ManagementPagination,
  TableActionGroup,
  TableIconAction,
} from '@/components/management/ManagementTable'
import { Button } from '@/components/ui/Button'
import { CardGridSkeleton } from '@/components/ui/Skeleton'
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
      <ManagementHeading title="Gói Thành Viên"
        action={<Button onClick={() => setAction({ kind: 'create' })}>Tạo gói thành viên</Button>} />
      <form className="flex max-w-lg gap-2" onSubmit={submitSearch}>
        <input className={`${managementControl} w-full`} type="search" aria-label="Tìm gói thành viên"
          placeholder="Tìm theo tên gói…" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} />
        <Button variant="secondary" type="submit">Tìm</Button>
      </form>
      {notice && <p role="status" className="text-sm text-status-success">{notice}</p>}
      {resource.status === 'loading' && (
        <CardGridSkeleton count={3} columns={3} label="Đang tải danh mục gói…" />
      )}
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
          {data.items.map((plan, index) => {
            const safePrice = Number.isSafeInteger(plan.price)
            const perDayCost = safePrice
              ? Math.round(plan.price / Math.max(1, plan.durationDays))
              : null

            return (
              <motion.article
                key={plan.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: Math.min(index * 0.04, 0.24) }}
                className="relative flex h-full min-w-0 flex-col overflow-hidden rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 backdrop-blur-md transition-colors hover:border-white/[0.16]"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-1 right-3 select-none font-display text-[56px] font-bold leading-none tabular-nums text-white/[0.04]"
                >
                  {plan.durationDays}D
                </span>

                <div className="relative flex flex-1 flex-col gap-4 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="min-w-0 break-words font-display text-[17px] font-bold uppercase text-text-primary">
                      {plan.name}
                    </h2>
                    <span
                      className={`shrink-0 rounded-[4px] border px-2 py-0.5 font-sans text-[11px] font-semibold ${
                        plan.isActive
                          ? 'border-emerald-500/25 bg-emerald-500/[0.08] text-emerald-400'
                          : 'border-white/[0.08] bg-white/[0.04] text-zinc-400'
                      }`}
                    >
                      {plan.isActive ? 'Đang bán' : 'Ngừng bán'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 divide-x divide-white/[0.07] rounded-[6px] border border-white/[0.07] bg-white/[0.02]">
                    <div className="px-3 py-2">
                      <p className="font-sans text-[11px] text-text-muted">Thời hạn</p>
                      <p className="mt-0.5 font-sans text-[13px] font-semibold tabular-nums text-text-primary">
                        {plan.durationDays} ngày
                      </p>
                    </div>
                    <div className="px-3 py-2">
                      <p className="font-sans text-[11px] text-text-muted">Đã bán</p>
                      <p className="mt-0.5 font-sans text-[13px] font-semibold tabular-nums text-text-primary">
                        {plan.soldCount} lượt
                      </p>
                    </div>
                  </div>

                  {plan.description && (
                    <p className="line-clamp-2 break-words font-sans text-[13px] leading-relaxed text-text-secondary">
                      {plan.description}
                    </p>
                  )}
                </div>

                <div className="mt-auto flex items-center justify-between gap-3 border-t border-dashed border-white/[0.12] px-5 py-4">
                  <div className="min-w-0">
                    <p className="truncate font-display text-[24px] font-bold leading-tight tabular-nums text-brand-orange">
                      {safePrice ? formatVnd(plan.price) : 'Giá vượt phạm vi hiển thị'}
                    </p>
                    {perDayCost !== null && (
                      <p className="mt-0.5 font-sans text-[11.5px] tabular-nums text-text-muted">
                        ~{formatVnd(perDayCost)}/ngày
                      </p>
                    )}
                  </div>

                  <div className="shrink-0">
                    <TableActionGroup>
                      <TableIconAction
                        label="Chỉnh sửa"
                        aria-label="Chỉnh sửa"
                        icon={<Pencil className="h-4 w-4" aria-hidden="true" />}
                        onClick={() => setAction({ kind: 'edit', plan })}
                      />
                      <TableIconAction
                        label={plan.isActive ? 'Ngừng bán' : 'Bán lại'}
                        aria-label={plan.isActive ? 'Ngừng bán' : 'Bán lại'}
                        tone={plan.isActive ? 'default' : 'accent'}
                        icon={
                          plan.isActive ? (
                            <PauseCircle className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <PlayCircle className="h-4 w-4" aria-hidden="true" />
                          )
                        }
                        onClick={() => setAction({ kind: 'sale', plan })}
                      />
                      {plan.soldCount === 0 && (
                        <TableIconAction
                          label="Xóa"
                          aria-label="Xóa"
                          tone="danger"
                          icon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                          onClick={() => setAction({ kind: 'delete', plan })}
                        />
                      )}
                    </TableActionGroup>
                  </div>
                </div>
              </motion.article>
            )
          })}
        </div>
        {(page > 1 || data.totalCount > MANAGEMENT_PAGE_SIZE) &&
          <ManagementPagination page={page} totalCount={data.totalCount} onPage={setPage} />}
      </>}
      {action &&
        <MembershipPlanDialog action={action} onClose={() => setAction(undefined)} onSaved={saved} onRefresh={retry} />}
    </>
  )
}
