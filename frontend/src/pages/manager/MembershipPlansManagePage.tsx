import { useState } from 'react'
import { StatusFilter } from '@/components/management/StatusFilter'
import { dateSort, numberSort, textSort } from '@/features/catalog/sorting'
import { ListToolbar } from '@/components/management/ListToolbar'
import { useCatalogList } from '@/features/catalog/hooks/useCatalogList'
import { Eye, PauseCircle, Pencil, PlayCircle, Trash2 } from 'lucide-react'
import { motion } from 'motion/react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { StatusDot } from '@/components/domain/StatusDot'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import {
  ManagementHeading,
  ManagementPagination,
  ManagementTable,
  TableActionGroup,
  TableIconAction,
} from '@/components/management/ManagementTable'
import { managementCell, managementRow } from '@/components/management/managementPresentation'
import { ViewToggle, type ListView } from '@/components/management/ViewToggle'
import { Button } from '@/components/ui/Button'
import { CardGridSkeleton } from '@/components/ui/Skeleton'
import { listManagedMembershipPlans, type ManagedMembershipPlan } from '@/features/membership/api/membershipPlanManagementApi'
import { MembershipPlanDialog, type MembershipPlanAction } from '@/features/membership/components/MembershipPlanDialog'
import { formatVnd } from '@/utils/currency'
import { formatDateVn } from '@/utils/date'

const columns = [
  'Gói thành viên',
  { label: 'Thời hạn', className: 'w-32' },
  { label: 'Giá', align: 'right' as const, className: 'w-40' },
  { label: 'Đã bán', className: 'w-28' },
  { label: 'Trạng thái', className: 'w-36' },
  { label: 'Thao tác', align: 'right' as const, className: 'w-40' },
]

function priceText(plan: ManagedMembershipPlan) {
  return Number.isSafeInteger(plan.price) ? formatVnd(plan.price) : 'Giá vượt phạm vi hiển thị'
}


const PLAN_LOCAL = {
  clientKeys: ['status'],
  matches: (plan: ManagedMembershipPlan, filters: Record<string, string>) =>
    !filters.status || (filters.status === 'ON') === plan.isActive,
  searchText: (plan: ManagedMembershipPlan) => plan.name,
  sorts: [
    textSort<ManagedMembershipPlan>('name-asc', 'Tên A → Z', (plan) => plan.name),
    textSort<ManagedMembershipPlan>('name-desc', 'Tên Z → A', (plan) => plan.name, 'desc'),
    numberSort<ManagedMembershipPlan>('price-asc', 'Giá thấp → cao', (plan) => plan.price),
    numberSort<ManagedMembershipPlan>('price-desc', 'Giá cao → thấp', (plan) => plan.price, 'desc'),
    numberSort<ManagedMembershipPlan>('duration-asc', 'Thời hạn ngắn → dài', (plan) => plan.durationDays),
    numberSort<ManagedMembershipPlan>('duration-desc', 'Thời hạn dài → ngắn', (plan) => plan.durationDays, 'desc'),
    numberSort<ManagedMembershipPlan>('sold-desc', 'Bán chạy nhất', (plan) => plan.soldCount, 'desc'),
    numberSort<ManagedMembershipPlan>('sold-asc', 'Bán ít nhất', (plan) => plan.soldCount),
    dateSort<ManagedMembershipPlan>('newest', 'Mới tạo gần đây', (plan) => plan.createdAt),
  ],
  columnSorts: {
    'Gói thành viên': { asc: 'name-asc', desc: 'name-desc' },
    'Thời hạn': { asc: 'duration-asc', desc: 'duration-desc' },
    Giá: { asc: 'price-asc', desc: 'price-desc' },
    'Đã bán': { asc: 'sold-asc', desc: 'sold-desc', first: 'desc' as const },
  },
}

export function MembershipPlansManagePage() {
  const list = useCatalogList(listManagedMembershipPlans, { status: '' }, PLAN_LOCAL)
  const { data, resource, reload: retry, query } = list
  const [action, setAction] = useState<MembershipPlanAction>()
  const [notice, setNotice] = useState('')
  const [view, setView] = useState<ListView>('table')
  const [viewing, setViewing] = useState<ManagedMembershipPlan>()

  function saved(message: string) {
    if (action?.kind === 'create') list.clear()
    setAction(undefined)
    setNotice(message)
    retry()
  }

  return (
    <>
      <ManagementHeading title="Gói Thành Viên"
        action={<div className="flex flex-wrap gap-2">
          <ViewToggle value={view} onChange={setView} />
          <Button onClick={() => setAction({ kind: 'create' })}>Tạo gói thành viên</Button>
        </div>} />
      <ListToolbar label="Tìm gói thành viên" placeholder="Tìm theo tên gói…" searchText={list.searchText}
        onSearchText={list.setSearchText} onSubmit={list.submitSearch} onClear={list.clear} isFiltered={list.isFiltered} resultCount={list.data?.totalCount} sort={list.toolbarSort} instant>
<StatusFilter label="Trạng thái gói" value={query.status} onChange={(status) => list.setFilter({ status })}
            options={[{ value: 'ON', label: 'Đang bán' }, { value: 'OFF', label: 'Ngừng bán' }]} />
      </ListToolbar>
      {notice && <p role="status" className="text-sm text-status-success">{notice}</p>}
      {resource.status === 'loading' && view === 'grid' && (
        <CardGridSkeleton count={3} columns={3} label="Đang tải danh mục gói…" />
      )}
      {resource.status === 'error' &&
        <InlineBanner variant="error" title="Không tải được danh mục gói" description={resource.message}
          actionLabel="Thử lại" onAction={retry} />}
      {data && <>
        {data.items.length === 0 && (
          <p role="status" className="text-sm text-text-secondary">
            {list.isFiltered ? 'Không tìm thấy gói phù hợp.' : 'Trang này chưa có gói thành viên.'}
          </p>
        )}
        {view === 'table' && data.items.length > 0 && (
          <ManagementTable label="Danh sách gói thành viên" stickyActions headers={columns} columnSorts={list.columnSorts} sort={list.tableSort} busy={resource.status === 'loading'}
            footer={<ManagementPagination page={query.page} pageSize={query.pageSize} totalCount={data.totalCount}
              onPage={list.setPage} onPageSize={list.setPageSize} />}>
            {data.items.map((plan) => (
              <tr key={plan.id} className={managementRow}>
                <td className={`${managementCell} break-words font-semibold text-text-primary`}>{plan.name}</td>
                <td className={`${managementCell} whitespace-nowrap tabular-nums`}>{plan.durationDays} ngày</td>
                <td className={`${managementCell} whitespace-nowrap text-right tabular-nums text-text-primary`}>{priceText(plan)}</td>
                <td className={`${managementCell} whitespace-nowrap tabular-nums`}>{plan.soldCount} lượt</td>
                <td className={`${managementCell} whitespace-nowrap`}>
                  <StatusDot tone={plan.isActive ? 'success' : 'muted'} textClassName="whitespace-nowrap" label={plan.isActive ? 'Đang bán' : 'Ngừng bán'} />
                </td>
                <td className={`${managementCell} whitespace-nowrap text-right`}>
                  <TableActionGroup>
                    <TableIconAction
                      label={`Chi tiết gói ${plan.name}`}
                      aria-label={`Chi tiết gói ${plan.name}`}
                      icon={<Eye className="h-4 w-4" aria-hidden="true" />}
                      onClick={() => setViewing(plan)}
                    />
                    <TableIconAction
                      label="Chỉnh sửa"
                      aria-label={`Chỉnh sửa gói ${plan.name}`}
                      icon={<Pencil className="h-4 w-4" aria-hidden="true" />}
                      onClick={() => setAction({ kind: 'edit', plan })}
                    />
                    <TableIconAction
                      label={plan.isActive ? 'Ngừng bán' : 'Bán lại'}
                      aria-label={`${plan.isActive ? 'Ngừng bán' : 'Bán lại'} gói ${plan.name}`}
                      tone={plan.isActive ? 'default' : 'accent'}
                      icon={plan.isActive ? <PauseCircle className="h-4 w-4" aria-hidden="true" /> : <PlayCircle className="h-4 w-4" aria-hidden="true" />}
                      onClick={() => setAction({ kind: 'sale', plan })}
                    />
                    {plan.soldCount === 0 && (
                      <TableIconAction
                        label="Xóa"
                        aria-label={`Xóa gói ${plan.name}`}
                        tone="danger"
                        icon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                        onClick={() => setAction({ kind: 'delete', plan })}
                      />
                    )}
                  </TableActionGroup>
                </td>
              </tr>
            ))}
          </ManagementTable>
        )}
        {view === 'grid' && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data.items.map((plan, index) => {
            const safePrice = Number.isSafeInteger(plan.price)
            return (
              <motion.article
                key={plan.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: Math.min(index * 0.04, 0.24) }}
                className="relative flex h-full min-w-0 flex-col overflow-hidden rounded-[8px] border border-border-default bg-bg-card backdrop-blur-md transition-colors hover:border-white/[0.16]"
              >
                <div className="relative flex flex-1 flex-col gap-4 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="min-w-0 break-words font-sans text-[17px] font-bold uppercase text-text-primary">
                      {plan.name}
                    </h2>
                    <span
                      className={`shrink-0 rounded-[4px] border px-2 py-0.5 font-sans text-xs font-semibold ${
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
                      <p className="font-sans text-xs text-text-muted">Thời hạn</p>
                      <p className="mt-0.5 font-sans text-[13px] font-semibold tabular-nums text-text-primary">
                        {plan.durationDays} ngày
                      </p>
                    </div>
                    <div className="px-3 py-2">
                      <p className="font-sans text-xs text-text-muted">Đã bán</p>
                      <p className="mt-0.5 font-sans text-[13px] font-semibold tabular-nums text-text-primary">
                        {plan.soldCount} lượt
                      </p>
                    </div>
                  </div>

                  {plan.description && (
                    <p className="line-clamp-2 break-words text-sm text-text-secondary" title={plan.description}>
                      {plan.description}
                    </p>
                  )}
                </div>

                <div className="mt-auto flex items-center justify-between gap-3 border-t border-dashed border-white/[0.12] px-5 py-4">
                  <div className="min-w-0">
                    <p className="truncate font-sans text-[24px] font-bold leading-tight tabular-nums text-brand-orange">
                      {safePrice ? formatVnd(plan.price) : 'Giá vượt phạm vi hiển thị'}
                    </p>
                  </div>

                  <div className="shrink-0">
                    <TableActionGroup>
                      <TableIconAction
                        label={`Chi tiết gói ${plan.name}`}
                        aria-label={`Chi tiết gói ${plan.name}`}
                        icon={<Eye className="h-4 w-4" aria-hidden="true" />}
                        onClick={() => setViewing(plan)}
                      />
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
        </div>}
        {view === 'grid' && (
          <ManagementPagination page={query.page} pageSize={query.pageSize} totalCount={data.totalCount}
            onPage={list.setPage} onPageSize={list.setPageSize} />
        )}
      </>}
      {viewing && (
        <ManagementDialog title={viewing.name} compact onClose={() => setViewing(undefined)}
          footer={<Button type="button" variant="secondary" onClick={() => setViewing(undefined)}>Đóng</Button>}>
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Giá gói</p>
                <p className="mt-1 text-[1.75rem] font-semibold leading-none tabular-nums text-brand-orange">{priceText(viewing)}</p>
              </div>
              <StatusDot tone={viewing.isActive ? 'success' : 'muted'} label={viewing.isActive ? 'Đang bán' : 'Ngừng bán'} />
            </div>
            <dl className="grid grid-cols-2 overflow-hidden rounded-lg border border-border-default bg-bg-surface">
              <div className="px-4 py-3">
                <dt className="text-xs text-text-muted">Thời hạn</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums text-text-primary">{viewing.durationDays} ngày</dd>
              </div>
              <div className="border-l border-border-default px-4 py-3">
                <dt className="text-xs text-text-muted">Đã bán</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums text-text-primary">{viewing.soldCount} lượt</dd>
              </div>
            </dl>
            <section aria-labelledby="plan-description-heading">
              <h3 id="plan-description-heading" className="text-xs font-semibold uppercase tracking-wide text-text-muted">Quyền lợi và mô tả</h3>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-text-primary">{viewing.description || 'Chưa có mô tả.'}</p>
            </section>
            <p className="border-t border-border-divider pt-3 text-xs text-text-muted">
              Tạo ngày {formatDateVn(viewing.createdAt)} · Cập nhật {formatDateVn(viewing.updatedAt)}
            </p>
          </div>
        </ManagementDialog>
      )}
      {action &&
        <MembershipPlanDialog action={action} onClose={() => setAction(undefined)} onSaved={saved} onRefresh={retry} />}
    </>
  )
}
