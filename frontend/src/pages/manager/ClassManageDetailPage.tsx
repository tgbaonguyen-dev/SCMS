import { usePortalPermissionCheck } from '@/app/router/portalPermissionsContext'
import { PaginatedRows } from '@/components/management/PaginatedRows'
import { AddSession } from '@/features/scheduling/components/AddSession'
import { useCallback, useState } from 'react'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { UserRound } from 'lucide-react'
import { ManagementFilters, ManagementHeading, ManagementTable, TableActionGroup, TableIconAction } from '@/components/management/ManagementTable'
import { managementCell, managementRow } from '@/components/management/managementPresentation'
import { Button } from '@/components/ui/Button'
import { DetailPanelSkeleton } from '@/components/ui/Skeleton'
import { ROUTES } from '@/config/routes'
import { CatalogWriteError } from '@/features/catalog/components/CatalogControls'
import { useCatalogMutation } from '@/features/catalog/hooks/useCatalogMutation'
import { useFormInstance } from '@/features/catalog/hooks/useFormInstance'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { deleteDraftClass, getClass, listActiveCoaches, openClass } from '@/features/scheduling/api/classManagementApi'
import { ClassFactList } from '@/features/scheduling/components/ClassFactList'
import { CancelClassPanel, ChangeCoachPanel, EditClassPanel } from '@/features/scheduling/components/ClassPanels'
import { ClassSessionsTable } from '@/features/scheduling/components/ClassSessionsTable'
import { ClassTrainingLinks } from '@/features/scheduling/components/ClassTrainingLinks'
import { SchedulingConfirm } from '@/features/scheduling/components/SchedulingConfirm'
import { useTrainingLinks } from '@/features/scheduling/hooks/useTrainingLinks'
import type { ClassDetail } from '@/features/scheduling/types/classManagement.types'
import { formatWeekdays, shortTime, statusTone, translateClosureTypes } from '@/features/scheduling/utils/classSchedule'
import { useToast } from '@/hooks/useToast'
import { formatVnd } from '@/utils/currency'
import { formatDateVn, todayIsoVn } from '@/utils/date'
import { CLASS_STATUS_META, formatGenderVn, getEnumMeta } from '@/utils/enumLabels'

type Tab = 'sessions' | 'roster' | 'syllabus' | 'training'
type DialogKind = 'edit' | 'coach' | 'cancel'

export function ClassManageDetailPage({ classId, onNavigate }: { classId: number; onNavigate: (path: string) => void }) {
  const { showToast } = useToast()
  const { hasPermission } = usePortalPermissionCheck()
  const load = useCallback((signal: AbortSignal) => getClass(classId, signal), [classId])
  const { resource, retry } = useManagementQuery(load)
  const coaches = useManagementQuery(listActiveCoaches, { auxiliary: true })
  const [tab, setTab] = useState<Tab>('sessions')
  const dialog = useFormInstance<{ kind: DialogKind }>()
  const [confirm, setConfirm] = useState<'open' | 'delete'>()
  const write = useCatalogMutation()
  const [panelBusy, setPanelBusy] = useState(false)
  const trainingLinks = useTrainingLinks()
  const profileLink = trainingLinks.find((link) => link.path === ROUTES.COACH.MEMBER_PROFILE)
  const locked = write.pending || panelBusy
  const record = resource.status === 'ready' ? resource.data : undefined

  function saved(message: string) {
    write.clearError()
    showToast({ variant: 'success', title: message })
    retry()
  }

  const apply = (action: 'open' | 'delete') => void write.run(async () => {
    try {
      if (action === 'delete') {
        await deleteDraftClass(classId)
        showToast({ variant: 'success', title: 'Đã xóa lớp nháp' })
        onNavigate(ROUTES.MANAGER.CLASSES)
        return
      }
      await openClass(classId)
      saved('Đã mở đăng ký lớp')
    } catch (failure) {
      retry()
      throw failure
    }
  })

  const status = record ? getEnumMeta(CLASS_STATUS_META, record.status) : undefined

  return (
    <>
      <ManagementHeading
        title={record?.name ?? 'Chi tiết lớp học'}
        description={record ? `${record.sportName} · ${record.courseName}` : undefined}
      />
      {dialog.current && (() => {
        const { key, value } = dialog.current
        const common = {
          classId,
          onClose: () => dialog.close(key),
          onBusy: setPanelBusy,
          onOutdated: retry,
          onSaved: (message: string) => { dialog.close(key); saved(message) },
        }
        if (value.kind === 'edit') return <EditClassPanel key={key} {...common} />
        if (value.kind === 'cancel') return <CancelClassPanel key={key} {...common} />
        return (
          <ChangeCoachPanel key={key} {...common}
            coaches={coaches.resource.status === 'ready' ? coaches.resource.data : undefined}
            coachesError={coaches.resource.status === 'error' ? coaches.resource.message : undefined}
            onRetryCoaches={coaches.retry} />
        )
      })()}
      <CatalogWriteError message={write.error && translateClosureTypes(write.error)} />
      {resource.status === 'loading' && (
        <DetailPanelSkeleton sections={2} label="Đang tải lớp học…" />
      )}
      {resource.status === 'error' && (
        <InlineBanner variant="error" title="Không tải được lớp học" description={resource.message}
          actionLabel="Thử lại" onAction={retry} />
      )}
      {record && status && (
        <>
          <section aria-label="Thông tin lớp" className="flex flex-col gap-5 rounded-[8px] border border-border-default bg-bg-card p-[22px] backdrop-blur-md">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-4">
              <StatusDot tone={statusTone(status)} textClassName="text-text-primary" label={status.label} />
              <div className="flex flex-wrap gap-2">
                {record.status === 'DRAFT' && (
                  <>
                    <Button disabled={locked} onClick={() => setConfirm('open')}>Mở đăng ký</Button>
                    <Button variant="secondary" disabled={locked} onClick={() => dialog.open({ kind: 'edit' })}>Sửa thông tin</Button>
                  </>
                )}
                {record.status === 'OPEN' && (
                  <Button variant="secondary" disabled={locked} onClick={() => dialog.open({ kind: 'edit' })}>Tăng sức chứa</Button>
                )}
                {['DRAFT', 'OPEN', 'ONGOING'].includes(record.status) && (
                  <Button variant="secondary" disabled={locked} onClick={() => dialog.open({ kind: 'coach' })}>Đổi HLV</Button>
                )}
                {record.status === 'OPEN' && (
                  <Button variant="ghost" disabled={locked} onClick={() => dialog.open({ kind: 'cancel' })}>Hủy lớp</Button>
                )}
                {record.status === 'DRAFT' && (
                  <Button variant="ghost" disabled={locked} onClick={() => setConfirm('delete')}>Xóa lớp nháp</Button>
                )}
              </div>
            </div>
            <ClassFacts record={record} />
            {record.cancelReason && (
              <InlineBanner variant="warning" title="Lý do hủy lớp" description={record.cancelReason} />
            )}
          </section>
          <ManagementFilters<Tab> label="Nội dung lớp" value={tab} onChange={setTab} options={[
            { value: 'sessions', label: `Buổi học (${record.sessions.length})` },
            { value: 'roster', label: `Học viên (${record.roster.length})` },
            { value: 'syllabus', label: 'Đề cương' },
            ...(trainingLinks.length ? [{ value: 'training' as const, label: 'Đào tạo' }] : []),
          ]} />
          {tab === 'sessions' && <AddSession key={record.id} record={record} coaches={coaches.resource.status === 'ready' ? coaches.resource.data : undefined} onSaved={saved} />}
          {tab === 'sessions' && <ClassSessionsTable sessions={record.sessions} action={hasPermission('schedule.view_all') && record.status !== 'DRAFT' ? session => (
            <Button variant="secondary" onClick={() => onNavigate(
              `${ROUTES.MANAGER.SCHEDULE}?classId=${record.id}&sessionId=${session.id}&day=${todayIsoVn(new Date(session.startsAt))}`
            )}>Xem trên lịch</Button>
          ) : undefined} />}
          {tab === 'roster' && (
            <RosterTable record={record} onOpenProfile={profileLink
              ? (memberId) => onNavigate(`${profileLink.path}?classId=${record.id}&memberId=${memberId}`)
              : undefined} />
          )}
          {tab === 'training' && <ClassTrainingLinks classId={record.id} links={trainingLinks} onNavigate={onNavigate} />}
          {tab === 'syllabus' && (
            <section className="flex flex-col gap-5 rounded-[8px] border border-border-default bg-bg-card p-[22px] text-sm backdrop-blur-md">
              <div>
                <h2 className="mb-1.5 font-sans text-[15px] font-bold tracking-[-0.01em] text-text-primary">Mục tiêu đầu ra</h2>
                <p className="whitespace-pre-wrap break-words leading-relaxed text-text-secondary">{record.learningOutcomes || 'Chưa có nội dung.'}</p>
              </div>
              <div className="border-t border-white/[0.07] pt-4">
                <h2 className="mb-1.5 font-sans text-[15px] font-bold tracking-[-0.01em] text-text-primary">Đề cương</h2>
                <p className="whitespace-pre-wrap break-words leading-relaxed text-text-secondary">{record.syllabus || 'Chưa có nội dung.'}</p>
              </div>
            </section>
          )}
        </>
      )}

      {record && confirm === 'open' && (
        <SchedulingConfirm eyebrow="XÁC NHẬN MỞ ĐĂNG KÝ" tone="primary" title={`Mở đăng ký ${record.name}?`}
          description="Lớp hiển thị công khai và nhận đăng ký. Sau khi mở, lớp không sửa được giá và không giảm được sĩ số."
          confirmLabel="Mở đăng ký" onCancel={() => setConfirm(undefined)}
          onConfirm={() => { setConfirm(undefined); apply('open') }} />
      )}
      {record && confirm === 'delete' && (
        <SchedulingConfirm title={`Xóa lớp nháp ${record.name}?`}
          description="Lớp nháp cùng các buổi học dự kiến sẽ bị gỡ khỏi danh sách."
          confirmLabel="Xóa lớp" onCancel={() => setConfirm(undefined)}
          onConfirm={() => { setConfirm(undefined); apply('delete') }} />
      )}
    </>
  )
}

function ClassFacts({ record }: { record: ClassDetail }) {
  const paid = record.roster.length
  const facts: [string, string][] = [
    ['Huấn luyện viên', record.coachName],
    ['Phòng tập', record.roomName],
    ['Lịch học', `${formatWeekdays(record.daysOfWeek)} · ${shortTime(record.startTime)}–${shortTime(record.endTime)}`],
    ['Thời gian', `${formatDateVn(record.startDate)} – ${formatDateVn(record.endDate)}`],
    ['Học phí', record.price === 0 ? 'Miễn phí' : formatVnd(record.price)],
    ['Sĩ số tối đa', `${record.maxStudents} học viên`],
    ['Đã thanh toán', `${paid} học viên`],
    ['Chờ thanh toán', `${Math.max(0, record.enrolledCount - paid)} học viên`],
  ]
  return <ClassFactList facts={facts} />
}

function RosterTable({ record, onOpenProfile }: { record: ClassDetail; onOpenProfile?: (memberId: number) => void }) {
  // The server omits health fields entirely for viewers who may not read them.
  const showHealth = record.roster.some((item) => item.hasHealthFlag != null || item.injuryNote != null)
  const headers = ['Học viên', 'Mã HV', 'Giới tính & tuổi', 'Mục tiêu tập luyện', ...(showHealth ? ['Lưu ý sức khỏe'] : []),
    ...(onOpenProfile ? [{ label: 'Thao tác', align: 'right' as const }] : [])]
  return (
    <PaginatedRows rows={record.roster}
      searchText={(item) => `${item.memberName} ${item.memberCode} ${item.trainingGoal ?? ''}`} searchLabel="Tìm học viên"
      sorts={[
        { key: 'name', label: 'Học viên A → Z', compare: (a, b) => a.memberName.localeCompare(b.memberName, 'vi') },
        { key: 'name-desc', label: 'Học viên Z → A', compare: (a, b) => b.memberName.localeCompare(a.memberName, 'vi') },
        { key: 'code', label: 'Mã HV tăng dần', compare: (a, b) => a.memberCode.localeCompare(b.memberCode) },
        { key: 'code-desc', label: 'Mã HV giảm dần', compare: (a, b) => b.memberCode.localeCompare(a.memberCode) },
      ]} sortInHeaders>
      {(pageRows) => (
        <ManagementTable label="Học viên đã thanh toán" headers={headers} columnSorts={{
          'Học viên': { asc: 'name', desc: 'name-desc' },
          'Mã HV': { asc: 'code', desc: 'code-desc' },
        }}>
          {record.roster.length ? pageRows.map((item) => (
            <tr key={item.enrollmentId} className={managementRow}>
              <td className={`${managementCell} font-semibold text-text-primary`}>{item.memberName}</td>
              <td className={`${managementCell} whitespace-nowrap tabular-nums`}>{item.memberCode}</td>
              <td className={`${managementCell} whitespace-nowrap tabular-nums`}>
                {formatGenderVn(item.gender)}{item.age != null ? ` · ${item.age} tuổi` : ''}
              </td>
              <td className={managementCell}><span className="block max-w-[260px] break-words">{item.trainingGoal || '—'}</span></td>
              {showHealth && (
                <td className={managementCell}>
                  <span className="block max-w-[260px] break-words">
                    {item.injuryNote || (item.hasHealthFlag ? 'Có lưu ý sức khỏe' : '—')}
                  </span>
                </td>
              )}
              {onOpenProfile && (
                <td className={`${managementCell} text-right`}>
                  <TableActionGroup>
                    <TableIconAction label={`Hồ sơ tập luyện của ${item.memberName}`}
                      icon={<UserRound className="h-4 w-4" aria-hidden="true" />}
                      onClick={() => onOpenProfile(item.memberId)} />
                  </TableActionGroup>
                </td>
              )}
            </tr>
          )) : (
            <tr className={managementRow}><td colSpan={headers.length} className="px-4 py-8">Chưa có học viên đã thanh toán.</td></tr>
          )}
        </ManagementTable>
      )}
    </PaginatedRows>
  )
}
