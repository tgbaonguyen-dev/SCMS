import { useEffect, useMemo, useState } from 'react'
import { Star } from 'lucide-react'
import heroCoachesPhoto from '@/assets/images/hero-coaches.jpg'
import { LoadErrorState } from '@/components/feedback/LoadErrorState'
import { Button } from '@/components/ui/Button'
import { CardGridSkeleton } from '@/components/ui/Skeleton'
import { AthleticPageHero, ScrollProgressBar } from '@/components/ui/motion/ScrollCraft'
import { SpotlightCard } from '@/components/ui/motion/SpotlightCard'
import { ROUTES } from '@/config/routes'
import {
  getPublicCoachesApi,
  getPublicLandingApi,
  type PublicCoachCardItem,
} from '@/features/catalog/api/publicApi'
import {
  getCoachDisplayOrder,
  resolveCoachAvatar,
} from '@/features/catalog/utils/coachAvatar'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { PublicLayout } from '@/layouts/PublicLayout/PublicLayout'
import { isAbortError, toLoadFailure, type LoadFailure } from '@/utils/loadError'

const NO_COACHES: PublicCoachCardItem[] = []

export interface CoachesPageProps {
  onNavigate: (path: string, state?: Record<string, string>) => void
}

/**
 * Screen: P05 · Danh sách Huấn luyện viên | UC19, FR-1.19 | Figma: 03 · Website Screens (25:4)
 */
export function CoachesPage({ onNavigate }: CoachesPageProps) {
  const { openClasses } = useMemberPortal()
  const [page, setPage] = useState(1)
  const pageSize = 10
  // The answer is tagged with the query it belongs to; a failed read is an error, never "no coaches".
  const [read, setRead] = useState<
    | { key: string; status: 'ready'; coaches: PublicCoachCardItem[]; totalCount: number }
    | { key: string; status: 'error'; failure: LoadFailure }
    | null
  >(null)
  const [reloadKey, setReloadKey] = useState(0)

  const [sportOptions, setSportOptions] = useState<Array<{ id: string; name: string }>>([])
  const [sportsFailed, setSportsFailed] = useState(false)
  const [selectedSportId, setSelectedSportId] = useState<string>('')
  const queryKey = `${selectedSportId}|${page}`

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setSportsFailed(false)
      void getPublicLandingApi(controller.signal)
        .then((landing) => {
          if (!controller.signal.aborted && landing.featuredSports.length > 0) {
            setSportOptions(landing.featuredSports.map((s) => ({ id: s.id, name: s.name })))
          }
        })
        .catch((error: unknown) => {
          if (!controller.signal.aborted && !isAbortError(error)) setSportsFailed(true)
        })
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [reloadKey])

  useEffect(() => {
    const controller = new AbortController()
    const key = queryKey
    const timer = window.setTimeout(() => {
      setRead(null)
      void getPublicCoachesApi(
        {
          sportId: selectedSportId || undefined,
          page,
          pageSize,
        },
        controller.signal,
      )
        .then((res) => {
          if (controller.signal.aborted) return
          setRead({ key, status: 'ready', coaches: res.items ?? [], totalCount: res.totalCount ?? 0 })
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted || isAbortError(error)) return
          setRead({ key, status: 'error', failure: toLoadFailure(error) })
        })
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [page, queryKey, reloadKey, selectedSportId])

  const currentRead = read?.key === queryKey ? read : null
  const isLoading = currentRead === null
  const coaches = currentRead?.status === 'ready' ? currentRead.coaches : NO_COACHES
  const totalCount = currentRead?.status === 'ready' ? currentRead.totalCount : 0

  const sortedCoaches = useMemo(() => {
    return [...coaches].sort((a, b) => getCoachDisplayOrder(a) - getCoachDisplayOrder(b))
  }, [coaches])

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))

  return (
    <PublicLayout activeNav="coaches" onNavigate={onNavigate}>
      <ScrollProgressBar />

      <AthleticPageHero
        imageSrc={heroCoachesPhoto}
        imageAlt="Đội ngũ Huấn luyện viên Kinetra Sports Center"
        imagePosition="center 62%"
        title="ĐỘI NGŨ HUẤN LUYỆN VIÊN"
        accentSubtitle="CHỨNG CHỈ & HỒ SƠ CHUYÊN MÔN"
      />

      {/* Coaches Directory Vertical Stack (Figma 25:35) */}
      <section className="px-6 py-[48px] lg:px-[80px]">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-[24px]">
          <div className="flex flex-wrap items-center gap-[8px]">
            <button
              type="button"
              onClick={() => {
                setSelectedSportId('')
                setPage(1)
              }}
              className={`cursor-pointer whitespace-nowrap rounded-[3px] border px-[16px] py-[8px] font-sans text-[12px] tracking-[0.36px] uppercase transition-colors ${
                selectedSportId === ''
                  ? 'border-brand-orange bg-brand-orange text-text-inverse font-semibold'
                  : 'border-border-subtle bg-bg-elevated font-semibold text-text-secondary hover:border-border-strong hover:text-text-primary'
              }`}
            >
              Tất cả
            </button>
            {sportOptions.map((sport) => {
              const active = selectedSportId === sport.id
              return (
                <button
                  key={sport.id}
                  type="button"
                  onClick={() => {
                    setSelectedSportId(sport.id)
                    setPage(1)
                  }}
                  className={`cursor-pointer whitespace-nowrap rounded-[3px] border px-[16px] py-[8px] font-sans text-[12px] tracking-[0.36px] uppercase transition-colors ${
                    active
                      ? 'border-brand-orange bg-brand-orange text-text-inverse font-semibold'
                      : 'border-border-subtle bg-bg-elevated font-semibold text-text-secondary hover:border-border-strong hover:text-text-primary'
                  }`}
                >
                  {sport.name}
                </button>
              )
            })}
          </div>
          {sportsFailed ? (
            <div role="alert" className="flex flex-wrap items-center gap-3 font-sans text-[13px] text-text-secondary">
              <span>Không tải được danh sách môn học để lọc.</span>
              <Button type="button" variant="secondary" onClick={() => setReloadKey((key) => key + 1)}>
                Thử lại
              </Button>
            </div>
          ) : null}
          {currentRead?.status === 'error' ? (
            <LoadErrorState
              title="Không thể tải danh sách Huấn luyện viên"
              message={currentRead.failure.message}
              onRetry={() => setReloadKey((key) => key + 1)}
            />
          ) : isLoading ? (
            <CardGridSkeleton count={3} columns={2} label="Đang tải danh sách Huấn luyện viên..." />
          ) : sortedCoaches.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-[4px] border border-border-subtle bg-bg-surface p-[36px] text-center">
              <p className="font-sans text-[14px] text-text-secondary">
                Chưa có Huấn luyện viên phù hợp với bộ môn đã chọn.
              </p>
              {selectedSportId && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setSelectedSportId('')
                    setPage(1)
                  }}
                >
                  XEM TẤT CẢ HLV
                </Button>
              )}
            </div>
          ) : (
            sortedCoaches.map((coach, idx) => {
              const coachClasses = openClasses.filter(
                (c) => c.coachId === coach.id || coach.openClassIds.includes(c.id),
              )
              const showRating = coach.reviewCount >= 3 && coach.avgRating !== null
              const coachNum = String((page - 1) * pageSize + idx + 1).padStart(2, '0')

              return (
                <div key={coach.id}>
                  <SpotlightCard className="group rounded-[4px] border border-border-default bg-[#0c0c0e] transition-colors duration-200 hover:border-brand-orange/55">
                    <article className="flex flex-col md:flex-row">
                      <div className="h-[250px] w-full shrink-0 overflow-hidden bg-[#141416] md:h-auto md:w-[290px]">
                        <img
                          src={resolveCoachAvatar(coach)}
                          alt={coach.fullName}
                          className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
                        />
                      </div>

                      <div className="flex flex-1 flex-col justify-between gap-[20px] p-[28px]">
                        <div className="flex flex-col gap-[10px]">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[3px] bg-brand-orange font-display text-[15px] font-bold tabular-nums text-text-inverse">
                                {coachNum}
                              </span>
                              <h2 className="font-display text-[26px] font-bold italic uppercase leading-[1.15] text-text-primary sm:text-[30px]">
                                {coach.fullName}
                              </h2>
                            </div>
                            {showRating ? (
                              <span className="inline-flex items-center gap-1.5 font-sans text-[13px] font-semibold tabular-nums text-brand-orange">
                                <Star aria-hidden="true" className="h-3.5 w-3.5 fill-brand-orange" />
                                <span>
                                  {coach.avgRating?.toFixed(1)} / 5.0 ({coach.reviewCount} đánh giá)
                                </span>
                              </span>
                            ) : (
                              <span className="font-sans text-[12px] text-text-muted">
                                Chưa đủ đánh giá
                              </span>
                            )}
                          </div>
                          <p className="font-sans text-[13.5px] font-medium text-text-secondary">
                            {coach.yearsExperience} năm kinh nghiệm · {coach.certifications}
                          </p>
                          <p className="mt-[4px] font-sans text-[14px] leading-[1.6] text-text-secondary">
                            {coach.bio}
                          </p>
                        </div>

                        <div className="flex flex-col justify-between gap-4 border-t border-border-divider pt-[16px] sm:flex-row sm:items-end">
                          <div className="flex flex-col gap-[4px]">
                            <span className="font-sans text-[11px] font-semibold uppercase tracking-[0.4px] text-text-muted">
                              Các lớp đang phụ trách
                            </span>
                            {coachClasses.length > 0 ? (
                              <ul className="flex flex-col gap-[2px] font-sans text-[13px] text-text-primary">
                                {coachClasses.slice(0, 3).map((cls) => (
                                  <li key={cls.id}>{cls.name}</li>
                                ))}
                              </ul>
                            ) : (
                              <span className="font-sans text-[13px] text-text-muted">
                                Hiện chưa có lớp mở mới trong kỳ này
                              </span>
                            )}
                          </div>

                          <Button
                            type="button"
                            variant="secondary"
                            data-testid="view-coach-profile"
                            onClick={() => onNavigate(ROUTES.PUBLIC.COACH_DETAIL, { coachId: coach.id })}
                          >
                            Xem hồ sơ
                          </Button>
                        </div>
                      </div>
                    </article>
                  </SpotlightCard>
                </div>
              )
            })
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-end gap-[10px] pt-[8px]">
              <Button
                type="button"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Trang trước
              </Button>
              <span className="font-sans text-[13px] text-text-secondary">
                Trang {page} / {totalPages}
              </span>
              <Button
                type="button"
                variant="secondary"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Trang sau
              </Button>
            </div>
          )}
        </div>
      </section>
    </PublicLayout>
  )
}
