import { useEffect, useMemo, useState } from 'react'
import coachAvatarDefault from '@/assets/images/coach-avatar-default.png'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/config/routes'
import {
  getPublicCoachesApi,
  type PublicCoachCardItem,
} from '@/features/catalog/api/publicApi'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { PublicLayout } from '@/layouts/PublicLayout/PublicLayout'

export interface CoachesPageProps {
  onNavigate: (path: string, state?: Record<string, string>) => void
}

const SPORT_CHIPS = ['Tất cả', 'Boxing', 'Yoga', 'Bơi lội', 'HIIT', 'Pilates', 'Cầu lông'] as const

/**
 * Screen: P05 · Danh sách Huấn luyện viên | UC19, FR-1.19 | Figma: 03 · Website Screens (25:4)
 */
export function CoachesPage({ onNavigate }: CoachesPageProps) {
  const { openClasses } = useMemberPortal()
  const [coaches, setCoaches] = useState<PublicCoachCardItem[]>([])
  const [selectedSport, setSelectedSport] = useState<string>('Tất cả')

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void getPublicCoachesApi({ page: 1, pageSize: 50 }, controller.signal)
        .then((res) => setCoaches(res.items ?? []))
        .catch(() => setCoaches([]))
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [])

  const filteredCoaches = useMemo(
    () =>
      selectedSport === 'Tất cả'
        ? coaches
        : coaches.filter((c) =>
            c.sports.some((s) => s.toLowerCase().includes(selectedSport.toLowerCase())),
          ),
    [coaches, selectedSport],
  )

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
            {SPORT_CHIPS.map((sport) => {
              const active = selectedSport === sport
              return (
                <button
                  key={sport}
                  type="button"
                  onClick={() => setSelectedSport(sport)}
                  className={`cursor-pointer rounded-[4px] border px-[16px] py-[8px] font-sans text-[12px] font-semibold tracking-[0.36px] uppercase transition-colors ${
                    active
                      ? 'border-brand-orange bg-bg-elevated text-brand-orange'
                      : 'border-border-subtle bg-bg-elevated text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {sport}
                </button>
              )
            })}
          </div>
        </div>
      </section>

      {/* Coaches Directory Grid (Figma 25:35) */}
      <section className="px-6 py-[64px] lg:px-[80px]">
        <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-[24px] md:grid-cols-2">
          {filteredCoaches.map((coach) => {
            const coachClasses = openClasses.filter((c) => coach.openClassIds.includes(c.id))
            const showRating = coach.reviewCount >= 3 && coach.avgRating !== null

            return (
              <article
                key={coach.id}
                className="flex flex-col justify-between gap-[20px] rounded-[4px] border border-border-strong bg-[#0d0d0d] p-[26px]"
              >
                <div className="flex flex-col gap-[16px] sm:flex-row sm:items-start">
                  <img
                    src={coachAvatarDefault}
                    alt={coach.fullName}
                    className="h-[96px] w-[96px] shrink-0 rounded-[4px] object-cover"
                  />
                  <div className="flex flex-1 flex-col gap-[6px]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-sans text-[11px] font-semibold tracking-[0.44px] text-brand-orange uppercase">
                        {coach.indexTag}
                      </span>
                      {showRating ? (
                        <span className="rounded-[3px] border border-brand-orange/40 bg-brand-orange/10 px-2.5 py-0.5 font-sans text-[12px] font-semibold text-brand-orange">
                          ★ {coach.avgRating?.toFixed(1)} / 5.0 ({coach.reviewCount} đánh giá)
                        </span>
                      ) : (
                        <span className="font-sans text-[11px] text-text-muted">
                          Chưa đủ 3 lượt đánh giá (FR-1.19)
                        </span>
                      )}
                    </div>

                    <h2 className="font-display text-[24px] font-bold uppercase text-text-primary">
                      {coach.fullName}
                    </h2>
                    <p className="font-sans text-[13px] font-medium text-text-primary">
                      {coach.yearsExperience} năm kinh nghiệm · {coach.certifications}
                    </p>
                    <p className="font-sans text-[13px] leading-[1.6] text-text-secondary">
                      {coach.bio}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col justify-between gap-3 border-t border-border-divider pt-[14px] sm:flex-row sm:items-center">
                  <span className="font-sans text-[12px] font-medium text-text-muted">
                    {coachClasses.length > 0
                      ? `Đang mở ${coachClasses.length} lớp học trong kỳ này`
                      : 'Hiện chưa có lớp mở mới'}
                  </span>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => onNavigate(ROUTES.PUBLIC.COACH_DETAIL, { coachId: coach.id })}
                  >
                    XEM HỒ SƠ &amp; LỚP ĐANG MỞ
                  </Button>
                </div>
              </article>
            )
          })}
        </div>
      </section>
    </PublicLayout>
  )
}
