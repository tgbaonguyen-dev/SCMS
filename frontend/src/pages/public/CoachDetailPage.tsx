import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { StatusDot } from '@/components/domain/StatusDot'
import { LoadErrorState } from '@/components/feedback/LoadErrorState'
import { Button } from '@/components/ui/Button'
import { DetailPanelSkeleton } from '@/components/ui/Skeleton'
import { SpotlightCard } from '@/components/ui/motion/SpotlightCard'
import { ROUTES } from '@/config/routes'
import {
  getPublicCoachDetailApi,
  type PublicCoachCardItem,
} from '@/features/catalog/api/publicApi'
import { resolveCoachAvatar } from '@/features/catalog/utils/coachAvatar'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { PublicLayout } from '@/layouts/PublicLayout/PublicLayout'
import { formatVnd } from '@/utils/currency'
import { formatDateVn } from '@/utils/date'
import { isAbortError, toLoadFailure, type LoadFailure } from '@/utils/loadError'

export interface CoachDetailPageProps {
  coachId?: string
  onNavigate: (path: string, state?: Record<string, string>) => void
}

/**
 * Screen: P05 · Hồ sơ Huấn luyện viên công khai | UC19, FR-1.19
 * Note: Never exposes coach email, phone, or student roster (UC19 business rules).
 */
export function CoachDetailPage({ coachId, onNavigate }: CoachDetailPageProps) {
  const { openClasses } = useMemberPortal()
  // The answer is tagged with the coach it was asked for: a late answer never shows another coach, and a failed
  // read (network, HTTP 5xx) offers a retry instead of looking like a coach that does not exist.
  const [read, setRead] = useState<
    | { coachId: string; status: 'ready'; coach: PublicCoachCardItem | null }
    | { coachId: string; status: 'error'; failure: LoadFailure }
    | null
  >(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    if (!coachId) return
    const requested = coachId
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setRead(null)
      void getPublicCoachDetailApi(requested, controller.signal)
        .then((res) => {
          if (!controller.signal.aborted) setRead({ coachId: requested, status: 'ready', coach: res })
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted || isAbortError(error)) return
          const failure = toLoadFailure(error)
          setRead(
            failure.kind === 'not-found'
              ? { coachId: requested, status: 'ready', coach: null }
              : { coachId: requested, status: 'error', failure },
          )
        })
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [coachId, reloadKey])

  const currentRead = coachId && read?.coachId === coachId ? read : null
  const coach = currentRead?.status === 'ready' ? currentRead.coach : null
  const isLoading = Boolean(coachId) && currentRead === null

  if (isLoading) {
    return (
      <PublicLayout activeNav="coaches" onNavigate={onNavigate}>
        <div className="mx-auto max-w-[1280px] px-6 py-[48px] lg:px-[80px]">
          <DetailPanelSkeleton sections={3} label="Đang tải hồ sơ huấn luyện viên..." />
        </div>
      </PublicLayout>
    )
  }

  if (currentRead?.status === 'error') {
    return (
      <PublicLayout activeNav="coaches" onNavigate={onNavigate}>
        <div className="mx-auto max-w-[1280px] px-6 py-[48px] lg:px-[80px]">
          <LoadErrorState
            title="Không thể tải hồ sơ huấn luyện viên"
            message={currentRead.failure.message}
            onRetry={() => setReloadKey((key) => key + 1)}
            secondaryActionLabel="QUAY LẠI DANH SÁCH HLV"
            onSecondaryAction={() => onNavigate(ROUTES.PUBLIC.COACHES)}
          />
        </div>
      </PublicLayout>
    )
  }

  if (!coach) {
    return (
      <PublicLayout activeNav="coaches" onNavigate={onNavigate}>
        <div className="mx-auto flex max-w-[1280px] flex-col items-center gap-4 px-6 py-[64px] text-center lg:px-[80px]">
          <p className="font-sans text-[15px] text-text-secondary">
            Không tìm thấy hồ sơ huấn luyện viên.
          </p>
          <Button type="button" variant="secondary" onClick={() => onNavigate(ROUTES.PUBLIC.COACHES)}>
            QUAY LẠI DANH SÁCH HLV
          </Button>
        </div>
      </PublicLayout>
    )
  }

  const showRating = coach.reviewCount >= 3 && coach.avgRating !== null
  const coachOpenClasses =
    coach.openClasses && coach.openClasses.length > 0
      ? coach.openClasses
      : openClasses.filter(
          (cls) => coach.openClassIds.includes(cls.id) || cls.coachName === coach.fullName,
        )

  return (
    <PublicLayout activeNav="coaches" onNavigate={onNavigate}>
      <div className="mx-auto flex max-w-[1280px] flex-col gap-[28px] px-6 py-[48px] lg:px-[80px]">
        {/* Coach Hero Card */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        >
          <SpotlightCard
            spotlightColor="rgba(255, 122, 0, 0.16)"
            className="rounded-[4px] border border-white/[0.12] bg-[rgba(14,14,16,0.9)] p-[28px] md:p-[36px]"
          >
            <section className="flex flex-col gap-[24px] md:flex-row md:items-center">
              <img
                src={resolveCoachAvatar(coach)}
                alt={coach.fullName}
                className="h-[140px] w-[140px] shrink-0 rounded-[4px] border border-border-strong object-cover object-top"
              />

              <div className="flex flex-1 flex-col gap-[10px]">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="whitespace-nowrap font-sans text-[12px] font-semibold tracking-[0.48px] text-brand-orange uppercase">
                    {coach.indexTag}
                  </span>
                  {showRating ? (
                    <span className="whitespace-nowrap rounded-[3px] border border-brand-orange/40 bg-brand-orange/15 px-3 py-1 font-sans text-[12px] font-semibold text-brand-orange">
                      ★ {coach.avgRating?.toFixed(1)} / 5.0 ({coach.reviewCount} lượt đánh giá ẩn danh)
                    </span>
                  ) : (
                    <span className="whitespace-nowrap rounded-[3px] border border-border-subtle bg-bg-surface px-3 py-1 font-sans text-[12px] text-text-muted">
                      Điểm đánh giá ẩn đến khi đủ 3 lượt
                    </span>
                  )}
                </div>

                <h1 className="font-display text-[32px] font-bold uppercase text-text-primary sm:text-[38px]">
                  {coach.fullName}
                </h1>

                <p className="font-sans text-[14px] font-medium text-text-primary">
                  {coach.yearsExperience} năm kinh nghiệm · {coach.certifications}
                </p>

                <p className="max-w-[780px] font-sans text-[14px] leading-[1.6] text-text-secondary">
                  {coach.bio}
                </p>

                <div className="flex flex-wrap gap-2 pt-1">
                  {coach.sports.map((sport) => (
                    <span
                      key={sport}
                      className="whitespace-nowrap rounded-[3px] border border-border-strong bg-bg-elevated px-3 py-1 font-sans text-[12px] font-semibold text-text-secondary uppercase"
                    >
                      Chuyên môn: {sport}
                    </span>
                  ))}
                </div>
              </div>
            </section>
          </SpotlightCard>
        </motion.div>

        {/* Open Classes Taught by Coach (UC19 Alt 3) */}
        <section className="flex flex-col gap-[18px]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-[24px] font-bold uppercase text-text-primary">
              LỚP ĐANG MỞ CỦA HLV {coach.fullName} ({coachOpenClasses.length})
            </h2>
            <Button
              type="button"
              variant="secondary"
              className="shrink-0 whitespace-nowrap"
              onClick={() => onNavigate(ROUTES.PUBLIC.CLASSES)}
            >
              TẤT CẢ LỚP HỌC
            </Button>
          </div>

          {coachOpenClasses.length === 0 ? (
            <div className="rounded-[4px] border border-border-divider bg-[#0d0d0d] p-[28px]">
              <p className="font-sans text-[14px] text-text-secondary">
                Hiện huấn luyện viên chưa có lớp mở đăng ký mới trong tuần này. Bạn có thể xem các
                lớp đang mở khác của trung tâm.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-[20px] md:grid-cols-2">
              {coachOpenClasses.map((cls, idx) => {
                const seatsLeft = Math.max(0, cls.capacity - cls.enrolledCount)
                const isFull = seatsLeft <= 0
                return (
                  <motion.div
                    key={cls.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.28,
                      delay: Math.min(idx, 6) * 0.05,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  >
                    <SpotlightCard className="h-full rounded-[4px] border border-border-strong bg-[#0d0d0d] p-[24px] transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-orange/55">
                      <div className="flex h-full flex-col justify-between gap-[14px]">
                        <div className="flex flex-col gap-[8px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-sans text-[12px] font-semibold tracking-[0.48px] text-text-muted uppercase">
                              {cls.sportName} · {cls.level}
                            </span>
                            <StatusDot
                              tone={isFull ? 'danger' : 'success'}
                              label={isFull ? 'Đã đầy chỗ' : `Còn ${seatsLeft}/${cls.capacity} chỗ`}
                            />
                          </div>
                          <h3 className="font-display text-[21px] font-bold text-text-primary">
                            {cls.name}
                          </h3>
                          <p className="font-sans text-[13px] text-text-secondary">
                            {cls.scheduleRuleLabel} · {cls.roomName} · Khai giảng{' '}
                            {formatDateVn(cls.startDateIso)}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-3 border-t border-border-divider pt-[12px]">
                          <span className="whitespace-nowrap font-display text-[24px] font-bold tabular-nums text-text-primary">
                            {cls.priceVnd === 0 ? '0 ₫' : formatVnd(cls.priceVnd)}
                          </span>
                          <Button
                            type="button"
                            variant={isFull ? 'secondary' : 'primary'}
                            className="shrink-0 whitespace-nowrap"
                            onClick={() => onNavigate(ROUTES.PUBLIC.CLASS_DETAIL, { classId: cls.id })}
                          >
                            {isFull ? 'XEM LỚP ĐẦY' : 'XEM & ĐĂNG KÝ'}
                          </Button>
                        </div>
                      </div>
                    </SpotlightCard>
                  </motion.div>
                )
              })}
            </div>
          )}
        </section>
      </div>
    </PublicLayout>
  )
}
