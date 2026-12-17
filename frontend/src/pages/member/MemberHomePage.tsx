import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { AnimatedNumber } from '@/components/ui/AnimatedNumber'
import { KpiGridSkeleton, ListRowsSkeleton } from '@/components/ui/Skeleton'
import { ROUTES } from '@/config/routes'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { MemberPortalLayout } from '@/layouts/DashboardLayout/MemberPortalLayout'
import { addDaysIso, formatDateVn, startOfWeekIso, todayIsoVn } from '@/utils/date'

export interface MemberHomePageProps {
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

const DAY_LABELS: Record<number, string> = {
  1: 'Thứ 2',
  2: 'Thứ 3',
  3: 'Thứ 4',
  4: 'Thứ 5',
  5: 'Thứ 6',
  6: 'Thứ 7',
  7: 'Chủ nhật',
}

export function MemberHomePage({ onNavigate, onLoggedOut }: MemberHomePageProps) {
  const {
    membershipSummary,
    sessions,
    isLoadingPortalData,
    portalDataError,
    refreshPortalData,
  } = useMemberPortal()

  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])
  const weekStart = startOfWeekIso(todayIsoVn(new Date(now)))
  const weekEnd = addDaysIso(weekStart, 6)
  const upcomingSessions = sessions
    .filter(s => s.status === 'Scheduled' && Date.parse(`${s.dateIso}T${s.startTime}+07:00`) > now)
    .sort((a, b) => a.dateIso.localeCompare(b.dateIso) || a.startTime.localeCompare(b.startTime))
  const nextSession = upcomingSessions[0]
  const weekSessions = upcomingSessions.filter(s => s.dateIso >= weekStart && s.dateIso <= weekEnd)

  return (
    <MemberPortalLayout
      activeNav="home"
      title="Trang Chủ"
      subtitle=""
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      {portalDataError && (
        <InlineBanner
          variant="error"
          title="Không thể tải dữ liệu Cổng Học viên"
          description={portalDataError}
          actionLabel="Thử lại"
          onAction={() => {
            void refreshPortalData()
          }}
        />
      )}

      {isLoadingPortalData && sessions.length === 0 ? (
        <div className="flex flex-col gap-5">
          <KpiGridSkeleton count={2} />
          <ListRowsSkeleton rows={3} label="Đang tải lịch học..." />
        </div>
      ) : (
        <>
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="grid grid-cols-1 divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 backdrop-blur-md md:grid-cols-2 md:divide-x md:divide-y-0"
          >
            {/* Cell 1: Current Membership */}
            <div
              onClick={() => onNavigate(ROUTES.MEMBER.MEMBERSHIPS)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') onNavigate(ROUTES.MEMBER.MEMBERSHIPS)
              }}
              className="flex h-full cursor-pointer flex-col items-start gap-2.5 px-6 py-5 transition-colors hover:bg-white/[0.025] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-brand-orange/60"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="font-sans text-xs font-semibold tracking-[0.06em] text-text-muted uppercase">
                  Gói thành viên
                </span>
                <StatusDot
                  tone={membershipSummary.activePlanName ? 'success' : 'muted'}
                  label={membershipSummary.activePlanName ? 'Đang hiệu lực' : 'Chưa có gói'}
                />
              </div>
              <p className="font-display text-[22px] font-bold leading-[1.25] tabular-nums text-text-primary">
                {membershipSummary.activePlanName ?? 'Chưa có gói'}
              </p>
              <p className="font-sans text-[13px] font-medium leading-[1.5] tabular-nums text-text-secondary">
                {membershipSummary.chainEndDateIso ? (
                  <>
                    Đã thanh toán đến {formatDateVn(membershipSummary.chainEndDateIso)} (còn{' '}
                    <AnimatedNumber value={membershipSummary.remainingDays} /> ngày)
                  </>
                ) : (
                  'Xem các gói tập tự do'
                )}
              </p>
            </div>

            {/* Cell 2: Next Session */}
            <div
              onClick={() => onNavigate(ROUTES.MEMBER.SCHEDULE)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') onNavigate(ROUTES.MEMBER.SCHEDULE)
              }}
              className="flex h-full cursor-pointer flex-col items-start gap-2.5 px-6 py-5 transition-colors hover:bg-white/[0.025] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-brand-orange/60"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="font-sans text-xs font-semibold tracking-[0.06em] text-text-muted uppercase">
                  Buổi học sắp tới
                </span>
                <StatusDot
                  tone={nextSession ? 'orange' : 'muted'}
                  label={
                    nextSession
                      ? `${DAY_LABELS[nextSession.dayOfWeek] ?? ''} · ${formatDateVn(nextSession.dateIso)}`
                      : 'Trống lịch'
                  }
                />
              </div>
              <p className="font-display text-[22px] font-bold leading-[1.25] text-text-primary">
                {nextSession ? nextSession.className : 'Chưa có buổi sắp tới'}
              </p>
              <p className="font-sans text-[13px] font-medium leading-[1.5] tabular-nums text-text-secondary">
                {nextSession
                  ? `Buổi ${String(nextSession.sessionNumber).padStart(2, '0')} · ${nextSession.startTime}–${nextSession.endTime} · ${nextSession.roomName}`
                  : 'Khám phá các lớp đang mở để bắt đầu tập cùng Coach.'}
              </p>
              <p className="font-sans text-[12px] font-medium leading-[1.5] text-text-muted">
                {nextSession
                  ? `Coach ${nextSession.coachName}`
                  : 'Lịch sẽ tự cập nhật sau khi thanh toán lớp'}
              </p>
            </div>
          </motion.section>

          {/* Weekly Schedule Preview Table */}
          <section className="flex flex-col gap-4 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 px-6 py-5 backdrop-blur-md">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-[18px] font-bold tracking-[-0.01em] text-text-primary">
                Lịch học tuần này
              </h2>
              <button
                type="button"
                onClick={() => onNavigate(ROUTES.MEMBER.SCHEDULE)}
                className="shrink-0 cursor-pointer whitespace-nowrap font-sans text-[13px] font-medium text-brand-orange transition-opacity hover:opacity-85"
              >
                Xem toàn bộ lịch →
              </button>
            </div>

            {weekSessions.length === 0 ? (
              <p className="py-4 font-sans text-[14px] text-text-muted">
                Không còn buổi học nào sắp tới trong tuần này.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {weekSessions.map((ses) => (
                  <div
                    key={ses.id}
                    className="grid grid-cols-1 gap-2 py-3.5 font-sans text-[13px] sm:grid-cols-12 sm:items-center"
                  >
                    <span className="whitespace-nowrap font-semibold tabular-nums text-brand-orange sm:col-span-3">
                      {DAY_LABELS[ses.dayOfWeek]} · {formatDateVn(ses.dateIso).slice(0, 5)} ·{' '}
                      {ses.startTime}–{ses.endTime}
                    </span>
                    <span className="font-medium text-text-primary sm:col-span-4">
                      {ses.className} (Buổi {String(ses.sessionNumber).padStart(2, '0')})
                    </span>
                    <span className="text-text-secondary sm:col-span-3">
                      Coach {ses.coachName}
                      {ses.isSubstituteCoach ? ' (Dạy thay)' : ''}
                    </span>
                    <span className="text-text-muted sm:col-span-2 sm:text-right">{ses.roomName}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </MemberPortalLayout>
  )
}
