import { returnToList } from '@/hooks/useListState'
import { useCallback, useState } from 'react'
import { ArrowLeft, ClipboardList } from 'lucide-react'
import { usePortalPermissionCheck } from '@/app/router/portalPermissionsContext'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementFilters } from '@/components/management/ManagementTable'
import { Button } from '@/components/ui/Button'
import { canAccessPortalRoute, internalRoutes } from '@/config/portalAccess'
import { ROUTES } from '@/config/routes'
import { USER_ROLE, type LogoutReason } from '@/features/auth/types/auth.types'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { getClass } from '@/features/scheduling/api/classManagementApi'
import { ClassFactList } from '@/features/scheduling/components/ClassFactList'
import { ClassSessionsTable } from '@/features/scheduling/components/ClassSessionsTable'
import { CoachRosterTable } from '@/features/scheduling/components/CoachRosterTable'
import type { ClassDetail, ClassSession } from '@/features/scheduling/types/classManagement.types'
import { formatWeekdays, shortTime, statusTone } from '@/features/scheduling/utils/classSchedule'
import { getClassMessagesApi, getCoachReviewSummaryApi } from '@/features/training/api/staffTrainingApi'
import { ClassMessageList } from '@/features/training/components/ClassMessageList'
import { CoachRatingStrip } from '@/features/training/components/CoachRatingStrip'
import { SendClassMessageModal } from '@/features/training/components/SendClassMessageModal'
import { CoachPortalLayout } from '@/layouts/DashboardLayout/CoachPortalLayout'
import { formatDateVn } from '@/utils/date'
import { CLASS_STATUS_META, getEnumMeta } from '@/utils/enumLabels'

type Tab = 'roster' | 'sessions' | 'messages'

/**
 * Screen: C02 · Lớp của tôi (chi tiết) | UC34
 * Mount with `key={classId}` so nothing of one class survives into another.
 */
export function CoachClassDetailPage({ classId, coachId, onNavigate, onLoggedOut }: {
  classId: number
  /** The signed-in Coach. */
  coachId: number
  onNavigate: (path: string) => void
  onLoggedOut: (reason: LogoutReason) => void
}) {
  const { permissions, hasPermission } = usePortalPermissionCheck()
  const [tab, setTab] = useState<Tab>('roster')
  const [composing, setComposing] = useState(false)

  const load = useCallback((signal: AbortSignal) => getClass(classId, signal), [classId])
  const { resource, retry } = useManagementQuery(load)
  const record = resource.status === 'ready' ? resource.data : undefined
  const isOwner = record?.coachId === coachId

  // Ratings belong to the class's own Coach. Only this class is read: setting it beside the all-classes
  // average would let the ratings of a group below the minimum be worked out by subtraction.
  const loadRating = useCallback((signal: AbortSignal) => getCoachReviewSummaryApi(classId, signal), [classId])
  const rating = useManagementQuery(isOwner && hasPermission('review.view_own') ? loadRating : undefined, { auxiliary: true })

  const canMessage = hasPermission('message.send')
  const loadMessages = useCallback((signal: AbortSignal) => getClassMessagesApi(classId, { page: 1, pageSize: 20 }, signal), [classId])
  const messages = useManagementQuery(canMessage ? loadMessages : undefined, { auxiliary: true })
  const messagePage = messages.resource.status === 'ready' ? messages.resource.data : undefined

  const opens = (path: string) => {
    const route = internalRoutes.find((entry) => entry.path === path)
    return route !== undefined && canAccessPortalRoute(route, USER_ROLE.Coach, permissions)
  }
  // A substitute sees member details on teaching days only; the server decides and sends them or not.
  const released = record?.roster.some((item) => item.aiConsent != null) ?? false
  const canCompose = record !== undefined && isOwner && canMessage && record.roster.length > 0
    && record.status !== 'DRAFT' && record.status !== 'CANCELLED' && record.status !== 'FINISHED'
  const status = record ? getEnumMeta(CLASS_STATUS_META, record.status) : undefined

  const sessionAction = (session: ClassSession) =>
    (isOwner || session.coachId === coachId) && session.status !== 'CANCELLED' && session.status !== 'DRAFT' ? (
      <Button variant="secondary" className="whitespace-nowrap px-3 py-2" aria-label={`Điểm danh buổi ${session.seqNo}`}
        onClick={() => onNavigate(`${ROUTES.COACH.SESSIONS}?classId=${classId}&sessionId=${session.id}`)}>
        Điểm danh
      </Button>
    ) : <span className="text-text-muted">—</span>

  return (
    <CoachPortalLayout activeNav="classes" title={record?.name ?? 'Chi Tiết Lớp'}
      onNavigate={onNavigate} onLoggedOut={onLoggedOut}
      headerAction={canCompose ? <Button data-testid="compose-class-message" onClick={() => setComposing(true)}>Gửi thông báo / bài tập</Button> : undefined}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={() => returnToList(ROUTES.COACH.CLASSES, onNavigate)}>
            <ArrowLeft className="size-4" aria-hidden="true" />
            Quay lại lớp của tôi
          </Button>
          {record && opens(ROUTES.COACH.PLANS) && (
            <Button variant="secondary" onClick={() => onNavigate(`${ROUTES.COACH.PLANS}?classId=${classId}`)}>
              <ClipboardList className="size-4" aria-hidden="true" />
              Kế hoạch tập
            </Button>
          )}
        </div>
        {resource.status === 'loading' && (
          <div
            role="status"
            className="flex items-center gap-2.5 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 px-4 py-3 text-sm text-text-muted backdrop-blur-md"
          >
            <span className="size-2 animate-pulse rounded-full bg-brand-orange/80" aria-hidden="true" />
            Đang tải lớp học…
          </div>
        )}
        {resource.status === 'error' && (
          <InlineBanner variant="error" title="Không tải được lớp học" description={resource.message}
            actionLabel="Thử lại" onAction={retry} />
        )}
        {record && status && (
          <>
            <section
              aria-label="Thông tin lớp"
              className="flex flex-col gap-4 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-5 backdrop-blur-md"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-3.5">
                <StatusDot tone={statusTone(status)} textClassName="font-medium text-text-primary" label={status.label} />
                <p className="font-sans text-xs font-medium tabular-nums text-text-secondary">
                  {summary(record)}
                </p>
              </div>
              <ClassFactList facts={[
                ['Môn & khóa học', `${record.sportName} · ${record.courseName}`],
                ['Huấn luyện viên phụ trách', record.coachName],
                ['Lịch học', `${formatWeekdays(record.daysOfWeek)} · ${shortTime(record.startTime)}–${shortTime(record.endTime)}`],
                ['Thời gian', `${formatDateVn(record.startDate)} – ${formatDateVn(record.endDate)}`],
              ]} />
              {record.cancelReason && <InlineBanner variant="warning" title="Lý do hủy lớp" description={record.cancelReason} />}
            </section>
            {rating.resource.status === 'ready' && rating.resource.data.reviewCount > 0 && <CoachRatingStrip summary={rating.resource.data} testIdPrefix="c02" />}
            {rating.resource.status === 'error' && (
              <InlineBanner variant="warning" title="Chưa tải được đánh giá" description={rating.resource.message}
                actionLabel="Thử lại" onAction={rating.retry} />
            )}
            {!isOwner && record.roster.length > 0 && !released && (
              <InlineBanner variant="info" title="Bạn đang dạy thay lớp này"
                description="Mục tiêu tập luyện và thông tin sức khỏe của học viên chỉ hiển thị trong ngày bạn dạy." />
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <ManagementFilters<Tab> label="Nội dung lớp" value={tab} onChange={setTab} options={[
                { value: 'roster', label: `Học viên (${record.roster.length})` },
                { value: 'sessions', label: `Buổi học (${record.sessions.length})` },
                ...(canMessage ? [{
                  value: 'messages' as const,
                  label: messagePage ? `Tin đã gửi (${messagePage.totalCount})` : 'Tin đã gửi',
                }] : []),
              ]} />
            </div>
            {tab === 'roster' && (
              <CoachRosterTable roster={record.roster} permissionsKnown={permissions !== undefined}
                canViewInjury={hasPermission('injury.view')} canViewHealth={hasPermission('health.view')}
                onOpenProfile={(isOwner || released) && opens(ROUTES.COACH.MEMBER_PROFILE)
                  ? (memberId) => onNavigate(`${ROUTES.COACH.MEMBER_PROFILE}?classId=${classId}&memberId=${memberId}`)
                  : undefined} />
            )}
            {tab === 'sessions' && (
              <ClassSessionsTable sessions={record.sessions}
                action={opens(ROUTES.COACH.SESSIONS) ? sessionAction : undefined} />
            )}
            {tab === 'messages' && canMessage && (
              <>
                {messages.resource.status === 'loading' && (
                  <div
                    role="status"
                    className="flex items-center gap-2.5 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 px-4 py-3 text-sm text-text-muted backdrop-blur-md"
                  >
                    <span className="size-2 animate-pulse rounded-full bg-brand-orange/80" aria-hidden="true" />
                    Đang tải tin nhắn…
                  </div>
                )}
                {messages.resource.status === 'error' && (
                  <InlineBanner variant="error" title="Không tải được tin nhắn" description={messages.resource.message}
                    actionLabel="Thử lại" onAction={messages.retry} />
                )}
                {messagePage && <ClassMessageList messages={messagePage.items} totalCount={messagePage.totalCount} />}
              </>
            )}
          </>
        )}
      </div>
      {record && composing && canCompose && (
        <SendClassMessageModal classId={record.id} className={record.name} classStatus={record.status} roster={record.roster}
          onClose={() => setComposing(false)}
          onSent={() => { setComposing(false); messages.retry() }} />
      )}
    </CoachPortalLayout>
  )
}

function summary(record: ClassDetail): string {
  const held = record.sessions.filter((session) => session.status !== 'CANCELLED')
  const completed = held.filter(session => session.status === 'COMPLETED').length
  return `${record.roster.length} học viên đã thanh toán · Đã hoàn thành ${completed}/${held.length} buổi · ${record.roomName}`
}
