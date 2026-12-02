import { useMemo, useState } from 'react'
import { StatusDot } from '@/components/domain/StatusDot'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/config/routes'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import { CLASS_LEVEL, type OpenClassItem } from '@/features/scheduling/types/scheduling.types'
import { useAuth } from '@/hooks/useAuth'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { MemberPortalLayout } from '@/layouts/DashboardLayout/MemberPortalLayout'
import { formatVnd } from '@/utils/currency'
import { formatDateVn } from '@/utils/date'
import boltIcon from '@/assets/icons/kinetra-bolt.svg'

export interface CatalogPageProps {
  initialSport?: string
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

const SPORT_FILTERS = ['Tất cả', 'Boxing', 'Yoga', 'Bơi lội', 'HIIT', 'Pilates'] as const
const STATUS_FILTERS = [
  { id: 'all', label: 'Trạng thái: Tất cả' },
  { id: 'available', label: 'Còn chỗ' },
  { id: 'almost_full', label: 'Sắp đầy (≤20%)' },
  { id: 'free', label: 'Miễn phí (0 ₫)' },
  { id: 'full', label: 'Đã đầy chỗ' },
] as const

function getCapacityStatus(cls: OpenClassItem): {
  tone: 'success' | 'warning' | 'danger'
  label: string
  isFull: boolean
  isAlmostFull: boolean
} {
  const remaining = Math.max(0, cls.capacity - cls.enrolledCount)
  if (remaining <= 0) {
    return {
      tone: 'danger',
      label: `Đã đầy · ${cls.enrolledCount}/${cls.capacity}`,
      isFull: true,
      isAlmostFull: false,
    }
  }
  const ratio = remaining / cls.capacity
  if (ratio <= 0.2) {
    return {
      tone: 'warning',
      label: `Sắp đầy · ${remaining}/${cls.capacity}`,
      isFull: false,
      isAlmostFull: true,
    }
  }
  return {
    tone: 'success',
    label: `Còn ${remaining}/${cls.capacity} chỗ`,
    isFull: false,
    isAlmostFull: false,
  }
}

/**
 * Screen: P02 · Danh sách Lớp & Gói thành viên | UC09, UC27 | Figma: 03 · Website Screens (3:198)
 */
export function CatalogPage({ initialSport = 'Tất cả', onNavigate, onLoggedOut }: CatalogPageProps) {
  const { isAuthenticated } = useAuth()
  const { openClasses, plans, enrollments } = useMemberPortal()

  const [activeTab, setActiveTab] = useState<'classes' | 'plans'>('classes')
  const [selectedSport, setSelectedSport] = useState<string>(initialSport)
  const [selectedLevel, setSelectedLevel] = useState<string>('all')
  const [selectedStatus, setSelectedStatus] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')

  const enrolledClassIds = useMemo(
    () => new Set(enrollments.filter((e) => e.status === 'Enrolled').map((e) => e.classId)),
    [enrollments],
  )

  const filteredClasses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return openClasses.filter((cls) => {
      if (selectedSport !== 'Tất cả' && cls.sportName !== selectedSport) return false
      if (selectedLevel !== 'all' && cls.level !== selectedLevel) return false

      const cap = getCapacityStatus(cls)
      if (selectedStatus === 'available' && cap.isFull) return false
      if (selectedStatus === 'almost_full' && !cap.isAlmostFull) return false
      if (selectedStatus === 'free' && cls.priceVnd > 0) return false
      if (selectedStatus === 'full' && !cap.isFull) return false

      if (
        q &&
        !cls.name.toLowerCase().includes(q) &&
        !cls.sportName.toLowerCase().includes(q) &&
        !cls.coachName.toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
  }, [openClasses, searchQuery, selectedLevel, selectedSport, selectedStatus])

  const content = (
    <div className="flex flex-col gap-[24px]">
      {/* Intro & Mode Tabs (Figma 3:224) */}
      <div className="flex flex-col gap-[14px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[24px] backdrop-blur-[8px]">
        <p className="font-sans text-[12px] font-semibold tracking-[0.48px] text-brand-orange uppercase">
          Đăng ký độc lập · Không yêu cầu gói thành viên (BR-1)
        </p>
        <p className="max-w-[780px] font-sans text-[14px] leading-[1.55] text-text-secondary">
          Lọc lớp theo bộ môn, cấp độ và tình trạng chỗ trống. Mỗi môn học tối đa 1 lớp đang học
          hoặc sắp học (BR-9). Thanh toán VietQR tự động xác nhận trong 15 phút.
        </p>

        <div className="flex flex-wrap items-center gap-[28px] border-t border-border-subtle pt-[14px]">
          <button
            type="button"
            onClick={() => setActiveTab('classes')}
            className={`relative pb-[8px] font-sans text-[12px] font-semibold tracking-[0.36px] uppercase transition-colors ${
              activeTab === 'classes'
                ? 'text-text-primary'
                : 'text-text-muted hover:text-text-secondary'
            }`}
          >
            LỚP HỌC THEO KHÓA ({openClasses.length})
            {activeTab === 'classes' ? (
              <span className="absolute inset-x-0 bottom-0 h-[2px] bg-brand-orange" />
            ) : null}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('plans')}
            className={`relative pb-[8px] font-sans text-[12px] font-semibold tracking-[0.36px] uppercase transition-colors ${
              activeTab === 'plans'
                ? 'text-text-primary'
                : 'text-text-muted hover:text-text-secondary'
            }`}
          >
            GÓI THÀNH VIÊN ({plans.length})
            {activeTab === 'plans' ? (
              <span className="absolute inset-x-0 bottom-0 h-[2px] bg-brand-orange" />
            ) : null}
          </button>
        </div>
      </div>

      {activeTab === 'classes' ? (
        <>
          {/* Filter Bar (Figma 3:236) */}
          <div className="flex flex-col gap-[14px] rounded-[4px] border border-border-strong bg-[#0a0a0a] px-[18px] py-[14px] xl:flex-row xl:items-center xl:justify-between">
            <div className="flex flex-wrap items-center gap-[8px]">
              {SPORT_FILTERS.map((sport) => {
                const active = selectedSport === sport
                return (
                  <button
                    key={sport}
                    type="button"
                    onClick={() => setSelectedSport(sport)}
                    className={`rounded-[4px] border px-[14px] py-[8px] font-sans text-[12px] font-semibold tracking-[0.36px] uppercase transition-colors ${
                      active
                        ? 'border-brand-orange bg-bg-elevated text-brand-orange'
                        : 'border-border-subtle bg-bg-elevated text-text-secondary hover:border-border-strong hover:text-text-primary'
                    }`}
                  >
                    {sport}
                  </button>
                )
              })}
            </div>

            <div className="flex flex-wrap items-center gap-[10px]">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm tên lớp, HLV..."
                className="h-[38px] w-full rounded-[4px] border border-border-strong bg-bg-elevated px-[12px] font-sans text-[13px] text-text-primary placeholder:text-text-muted focus:border-brand-orange focus:outline-none sm:w-[190px]"
              />

              <select
                aria-label="Lọc theo cấp độ"
                value={selectedLevel}
                onChange={(e) => setSelectedLevel(e.target.value)}
                className="h-[38px] rounded-[4px] border border-border-strong bg-bg-elevated px-[12px] font-sans text-[13px] text-text-secondary focus:border-brand-orange focus:outline-none"
              >
                <option value="all">Cấp độ: Tất cả</option>
                <option value={CLASS_LEVEL.Basic}>{CLASS_LEVEL.Basic}</option>
                <option value={CLASS_LEVEL.Intermediate}>{CLASS_LEVEL.Intermediate}</option>
                <option value={CLASS_LEVEL.Advanced}>{CLASS_LEVEL.Advanced}</option>
              </select>

              <select
                aria-label="Lọc theo trạng thái"
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="h-[38px] rounded-[4px] border border-border-strong bg-bg-elevated px-[12px] font-sans text-[13px] text-text-secondary focus:border-brand-orange focus:outline-none"
              >
                {STATUS_FILTERS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Class Grid (Figma 3:257) */}
          {filteredClasses.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[40px] text-center">
              <p className="font-display text-[18px] font-bold text-text-primary uppercase">
                Không tìm thấy lớp học phù hợp
              </p>
              <p className="font-sans text-[14px] text-text-secondary">
                Hãy thử đổi bộ lọc môn học, cấp độ hoặc xóa từ khóa tìm kiếm.
              </p>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setSelectedSport('Tất cả')
                  setSelectedLevel('all')
                  setSelectedStatus('all')
                  setSearchQuery('')
                }}
              >
                XÓA BỘ LỌC
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-[20px] md:grid-cols-2 xl:grid-cols-3">
              {filteredClasses.map((cls) => {
                const cap = getCapacityStatus(cls)
                const isEnrolled = enrolledClassIds.has(cls.id)

                return (
                  <article
                    key={cls.id}
                    className="flex flex-col justify-between gap-[16px] rounded-[4px] border border-border-strong bg-[rgba(12,12,12,0.92)] p-[24px] transition-colors hover:border-[rgba(255,122,0,0.55)]"
                  >
                    <div className="flex flex-col gap-[12px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-sans text-[12px] font-semibold tracking-[0.48px] text-text-muted uppercase">
                          {cls.sportName} · {cls.level}
                        </span>
                        <StatusDot
                          tone={cap.tone}
                          label={cap.label}
                          textClassName={
                            cap.tone === 'warning'
                              ? 'text-brand-orange'
                              : cap.tone === 'danger'
                                ? 'text-status-danger'
                                : 'text-text-secondary'
                          }
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-[21px] font-bold leading-[1.25] text-text-primary">
                          {cls.name}
                        </h2>
                        {cls.priceVnd === 0 ? (
                          <span className="rounded-[3px] border border-[rgba(34,197,94,0.4)] bg-[rgba(34,197,94,0.12)] px-[8px] py-[2px] font-sans text-[11px] font-semibold tracking-[0.4px] text-status-success uppercase">
                            MIỄN PHÍ
                          </span>
                        ) : null}
                        {isEnrolled ? (
                          <span className="rounded-[3px] border border-[rgba(255,122,0,0.45)] bg-[rgba(255,122,0,0.12)] px-[8px] py-[2px] font-sans text-[11px] font-semibold tracking-[0.4px] text-brand-orange uppercase">
                            ĐÃ ĐĂNG KÝ
                          </span>
                        ) : null}
                      </div>

                      <p className="line-clamp-2 font-sans text-[13px] leading-[1.55] text-text-secondary">
                        {cls.totalSessions} buổi · {cls.outcome}
                      </p>

                      <div className="flex flex-col gap-[4px] font-sans text-[13px] font-medium leading-[1.5]">
                        <p className="text-text-primary">
                          Coach {cls.coachName} · {cls.scheduleRuleLabel}
                        </p>
                        <p className="text-text-secondary">
                          {cls.roomName} · Khai giảng {formatDateVn(cls.startDateIso)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col gap-[14px]">
                      <div className="h-px w-full bg-border-subtle" />
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p
                            className={`font-display text-[24px] font-bold leading-[1.2] ${
                              cap.isFull
                                ? 'text-text-muted'
                                : cls.priceVnd === 0
                                  ? 'text-status-success'
                                  : 'text-text-primary'
                            }`}
                          >
                            {cls.priceVnd === 0 ? '0 ₫' : formatVnd(cls.priceVnd)}
                          </p>
                          <p className="font-sans text-[11px] text-text-muted">
                            Trọn khóa {cls.totalSessions} buổi
                          </p>
                        </div>

                        <Button
                          type="button"
                          variant={cap.isFull ? 'secondary' : 'primary'}
                          onClick={() =>
                            onNavigate(ROUTES.PUBLIC.CLASS_DETAIL, { classId: cls.id })
                          }
                        >
                          {cap.isFull ? 'XEM LỚP ĐẦY' : isEnrolled ? 'XEM CHI TIẾT' : 'ĐĂNG KÝ LỚP'}
                        </Button>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </>
      ) : (
        /* Membership Plans Tab */
        <div className="grid grid-cols-1 gap-[20px] md:grid-cols-3">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className="flex flex-col justify-between gap-[16px] rounded-[4px] border border-border-strong bg-[rgba(12,12,12,0.92)] p-[24px]"
            >
              <div className="flex flex-col gap-[10px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-sans text-[12px] font-semibold tracking-[0.48px] text-text-muted uppercase">
                    TỰ TẬP {plan.durationDays} NGÀY
                  </span>
                  {plan.badge ? (
                    <span className="rounded-[3px] border border-brand-orange/40 bg-brand-orange/15 px-[8px] py-[2px] font-sans text-[11px] font-semibold text-brand-orange uppercase">
                      {plan.badge}
                    </span>
                  ) : null}
                </div>
                <h2 className="font-display text-[24px] font-bold text-text-primary uppercase">
                  {plan.name}
                </h2>
                <p className="font-display text-[30px] font-bold text-brand-orange">
                  {formatVnd(plan.priceVnd)}
                </p>
                <p className="font-sans text-[13px] leading-[1.55] text-text-secondary">
                  {plan.description}
                </p>
              </div>
              <Button
                type="button"
                variant="primary"
                fullWidth
                onClick={() =>
                  isAuthenticated
                    ? onNavigate(ROUTES.MEMBER.MEMBERSHIP_CHECKOUT, { planId: plan.id })
                    : onNavigate(ROUTES.AUTH.LOGIN)
                }
              >
                {isAuthenticated ? 'CHỌN MUA GÓI NÀY' : 'ĐĂNG NHẬP ĐỂ MUA'}
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  )

  if (isAuthenticated) {
    return (
      <MemberPortalLayout
        activeNav="classes"
        title="KHÁM PHÁ & ĐĂNG KÝ LỚP"
        subtitle="Danh sách lớp học đang mở đăng ký theo khóa và các gói thành viên tự tập tại Kinetra."
        onNavigate={onNavigate}
        onLoggedOut={onLoggedOut}
      >
        {content}
      </MemberPortalLayout>
    )
  }

  return (
    <div className="min-h-screen bg-[#080808] text-text-primary">
      <header className="flex h-[76px] items-center justify-between border-b border-border-subtle px-[24px] lg:px-[64px]">
        <button
          type="button"
          onClick={() => onNavigate(ROUTES.PUBLIC.CLASSES)}
          className="flex items-center gap-[8px]"
        >
          <img src={boltIcon} alt="" className="h-[20px] w-[20px]" />
          <span className="font-display text-[22px] font-bold text-text-primary">Kinetra</span>
        </button>
        <div className="flex items-center gap-[12px]">
          <Button type="button" variant="secondary" onClick={() => onNavigate(ROUTES.AUTH.LOGIN)}>
            ĐĂNG NHẬP
          </Button>
          <Button type="button" variant="primary" onClick={() => onNavigate(ROUTES.AUTH.REGISTER)}>
            ĐĂNG KÝ NGAY
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-[1320px] px-[24px] py-[36px] lg:px-[64px]">
        <h1 className="mb-[20px] font-display text-[36px] font-bold uppercase text-text-primary">
          <span className="text-brand-orange">LỚP HỌC</span> & GÓI THÀNH VIÊN
        </h1>
        {content}
      </main>
    </div>
  )
}
