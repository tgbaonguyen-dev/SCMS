import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/config/routes'
import {
  getPublicCoachesApi,
  getPublicLandingApi,
  type PublicCoachCardItem,
} from '@/features/catalog/api/publicApi'
import {
  formatOrderedCoachTag,
  getCoachDisplayOrder,
  resolveCoachAvatar,
} from '@/features/catalog/utils/coachAvatar'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { PublicLayout } from '@/layouts/PublicLayout/PublicLayout'

export interface CoachesPageProps {
  onNavigate: (path: string, state?: Record<string, string>) => void
}

/**
 * Screen: P05 · Danh sách Huấn luyện viên | UC19, FR-1.19 | Figma: 03 · Website Screens (25:4)
 */
export function CoachesPage({ onNavigate }: CoachesPageProps) {
  const { openClasses } = useMemberPortal()
  const [coaches, setCoaches] = useState<PublicCoachCardItem[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [page, setPage] = useState(1)
  const pageSize = 10
  const [isLoading, setIsLoading] = useState(true)

  const [sportOptions, setSportOptions] = useState<Array<{ id: string; name: string }>>([])
  const [selectedSportId, setSelectedSportId] = useState<string>('')

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void getPublicLandingApi(controller.signal)
        .then((landing) => {
          if (!controller.signal.aborted && landing.featuredSports.length > 0) {
            setSportOptions(landing.featuredSports.map((s) => ({ id: s.id, name: s.name })))
          }
        })
        .catch(() => {
          // ignore
        })
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setIsLoading(true)
      void getPublicCoachesApi(
        {
          sportId: selectedSportId || undefined,
          page,
          pageSize,
        },
        controller.signal,
      )
        .then((res) => {
          if (!controller.signal.aborted) {
            setCoaches(res.items ?? [])
            setTotalCount(res.totalCount ?? 0)
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setCoaches([])
            setTotalCount(0)
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setIsLoading(false)
        })
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [page, selectedSportId])

  const sortedCoaches = useMemo(() => {
    return [...coaches].sort((a, b) => getCoachDisplayOrder(a) - getCoachDisplayOrder(b))
  }, [coaches])

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))

  return (
    <PublicLayout activeNav="coaches" onNavigate={onNavigate}>
      {/* Coaches Header (Figma 25:29) */}
      <section className="border-b border-border-divider bg-[#0b0b0b] px-6 py-[56px] lg:px-[80px]">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-[16px]">
          <p className="font-sans text-[12px] font-semibold tracking-[0.48px] text-brand-orange uppercase">
            Chứng chỉ quốc gia &amp; quốc tế · Đánh giá công khai minh bạch
          </p>
          <h1 className="font-display text-[36px] font-bold leading-[1.2] uppercase sm:text-[44px]">
            <span className="text-brand-orange">ĐỘI NGŨ</span> HUẤN LUYỆN VIÊN KINETRA
          </h1>
          <p className="max-w-[780px] font-sans text-[15px] leading-[1.6] text-text-secondary">
            Mỗi huấn luyện viên phụ trách giảng dạy theo đề cương chuẩn hóa. Điểm đánh giá trung bình
            công khai khi có tối thiểu 3 lượt đánh giá từ học viên hoàn thành khóa học (FR-1.19).
          </p>

          <div className="flex flex-wrap items-center gap-[8px] pt-2">
            <button
              type="button"
              onClick={() => {
                setSelectedSportId('')
                setPage(1)
              }}
              className={`cursor-pointer rounded-[4px] border px-[16px] py-[8px] font-sans text-[12px] font-semibold tracking-[0.36px] uppercase transition-colors ${
                selectedSportId === ''
                  ? 'border-brand-orange bg-bg-elevated text-brand-orange'
                  : 'border-border-subtle bg-bg-elevated text-text-secondary hover:text-text-primary'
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
                  className={`cursor-pointer rounded-[4px] border px-[16px] py-[8px] font-sans text-[12px] font-semibold tracking-[0.36px] uppercase transition-colors ${
                    active
                      ? 'border-brand-orange bg-bg-elevated text-brand-orange'
                      : 'border-border-subtle bg-bg-elevated text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {sport.name}
                </button>
              )
            })}
          </div>
        </div>
      </section>

      {/* Coaches Directory Vertical Stack (Figma 25:35) */}
      <section className="px-6 py-[56px] lg:px-[80px]">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-[24px]">
          {isLoading ? (
            <p className="py-[28px] text-center font-sans text-[14px] text-text-secondary">
              Đang tải danh sách Huấn luyện viên...
            </p>
          ) : sortedCoaches.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-[4px] border border-border-default bg-bg-surface p-[36px] text-center">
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
              const orderedTag = formatOrderedCoachTag(
                coach.indexTag,
                (page - 1) * pageSize + idx,
              )

              return (
                <article
                  key={coach.id}
                  className="flex flex-col overflow-hidden rounded-[4px] border border-border-strong bg-[#0d0d0d] md:flex-row"
                >
                  <div className="h-[240px] w-full shrink-0 overflow-hidden bg-[#141414] md:h-auto md:w-[290px]">
                    <img
                      src={resolveCoachAvatar(coach)}
                      alt={coach.fullName}
                      className="h-full w-full object-cover"
                    />
                  </div>

                  <div className="flex flex-1 flex-col justify-between gap-[20px] p-[28px]">
                    <div className="flex flex-col gap-[8px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-sans text-[11px] font-semibold tracking-[0.44px] text-brand-orange uppercase">
                          {orderedTag}
                        </span>
                        {showRating ? (
                          <span className="font-sans text-[13px] font-semibold text-text-primary">
                            {coach.avgRating?.toFixed(1)} / 5.0 · {coach.reviewCount} lượt đánh giá
                          </span>
                        ) : (
                          <span className="font-sans text-[11px] text-text-muted">
                            Chưa đủ 3 lượt đánh giá (FR-1.19)
                          </span>
                        )}
                      </div>

                      <h2 className="font-display text-[28px] font-bold uppercase leading-[1.15] text-text-primary sm:text-[32px]">
                        {coach.fullName}
                      </h2>
                      <p className="font-sans text-[13px] font-medium text-text-secondary">
                        {coach.yearsExperience} năm kinh nghiệm huấn luyện · {coach.certifications}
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
                        onClick={() => onNavigate(ROUTES.PUBLIC.COACH_DETAIL, { coachId: coach.id })}
                      >
                        XEM LỊCH LỚP
                      </Button>
                    </div>
                  </div>
                </article>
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
