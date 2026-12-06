import { useEffect, useMemo, useState } from 'react'
import { StatusDot } from '@/components/domain/StatusDot'
import { Button } from '@/components/ui/Button'
import { env } from '@/config/env'
import { ROUTES } from '@/config/routes'
import { USER_ROLE, type LogoutReason } from '@/features/auth/types/auth.types'
import { getPublicLandingApi } from '@/features/catalog/api/publicApi'
import {
  getPublicClassesApi,
  mapPublicClassDtoToUi,
} from '@/features/scheduling/api/schedulingApi'
import { CLASS_LEVEL, type OpenClassItem } from '@/features/scheduling/types/scheduling.types'
import { useAuth } from '@/hooks/useAuth'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { MemberPortalLayout } from '@/layouts/DashboardLayout/MemberPortalLayout'
import { PublicLayout } from '@/layouts/PublicLayout/PublicLayout'
import { formatVnd } from '@/utils/currency'
import { formatDateVn } from '@/utils/date'

export interface CatalogPageProps {
  initialSport?: string
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

const STATUS_FILTERS = [
  { id: 'all', label: 'Trạng thái: Tất cả' },
  { id: 'available', label: 'Còn chỗ' },
  { id: 'almost_full', label: 'Sắp đầy' },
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
  const badge = (cls.seatBadge ?? '').toUpperCase()
  const isFull = badge === 'FULL' || remaining <= 0
  if (isFull) {
    return {
      tone: 'danger',
      label: `Đã đầy · ${cls.enrolledCount}/${cls.capacity}`,
      isFull: true,
      isAlmostFull: false,
    }
  }
  const isAlmostFull =
    badge === 'ALMOST_FULL' || (!badge && cls.capacity > 0 && remaining / cls.capacity <= 0.2)
  if (isAlmostFull) {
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

function mapLevelFilterToApi(level: string): string | undefined {
  switch (level) {
    case CLASS_LEVEL.Basic:
      return 'BEGINNER'
    case CLASS_LEVEL.Intermediate:
      return 'INTERMEDIATE'
    case CLASS_LEVEL.Advanced:
      return 'ADVANCED'
    default:
      return undefined
  }
}

/**
 * Screen: P02 · Danh sách Lớp & Gói thành viên | UC09, UC19, UC27
 */
export function CatalogPage({ initialSport = 'Tất cả', onNavigate, onLoggedOut }: CatalogPageProps) {
  const { session, isAuthenticated } = useAuth()
  const { openClasses, plans, enrollments } = useMemberPortal()

  const isMember = isAuthenticated && session?.user.role === USER_ROLE.Member
  const isStaff = isAuthenticated && session?.user.role !== USER_ROLE.Member

  const [activeTab, setActiveTab] = useState<'classes' | 'plans'>('classes')
  const [selectedSport, setSelectedSport] = useState<string>(initialSport)
  const [selectedCourseId, setSelectedCourseId] = useState<string>('')
  const [selectedLevel, setSelectedLevel] = useState<string>('all')
  const [selectedStatus, setSelectedStatus] = useState<string>('all')
  const [fromDate, setFromDate] = useState<string>('')
  const [toDate, setToDate] = useState<string>('')
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState(1)
  const pageSize = 9

  const [sportOptions, setSportOptions] = useState<Array<{ id?: string; name: string }>>([])
  const [serverClasses, setServerClasses] = useState<OpenClassItem[] | null>(null)
  const [serverTotalCount, setServerTotalCount] = useState<number>(0)
  const [isLoadingClasses, setIsLoadingClasses] = useState(false)

  // Load dynamic sports from /api/public/landing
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
          // fallback to sports derived from openClasses
        })
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [])

  // Merge dynamic sports from landing API and loaded classes
  const dynamicSports = useMemo(() => {
    const byName = new Map<string, { id?: string; name: string }>()
    for (const s of sportOptions) {
      byName.set(s.name.toLowerCase(), s)
    }
    for (const cls of openClasses) {
      const key = cls.sportName.toLowerCase()
      if (!byName.has(key)) {
        byName.set(key, { id: cls.sportId, name: cls.sportName })
      } else if (!byName.get(key)?.id && cls.sportId) {
        byName.set(key, { id: cls.sportId, name: cls.sportName })
      }
    }
    return Array.from(byName.values())
  }, [openClasses, sportOptions])

  const selectedSportObj = useMemo(
    () =>
      selectedSport === 'Tất cả'
        ? undefined
        : dynamicSports.find((s) => s.name.toLowerCase() === selectedSport.toLowerCase()),
    [dynamicSports, selectedSport],
  )

  const courseOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string; sportName: string }>()
    for (const cls of openClasses) {
      if (!cls.courseId) continue
      if (selectedSport !== 'Tất cả' && cls.sportName.toLowerCase() !== selectedSport.toLowerCase()) {
        continue
      }
      if (!map.has(cls.courseId)) {
        map.set(cls.courseId, {
          id: cls.courseId,
          name: cls.courseName,
          sportName: cls.sportName,
        })
      }
    }
    return Array.from(map.values())
  }, [openClasses, selectedSport])

  // Server-side filtered & paginated class list
  useEffect(() => {
    if (env.useMockApi) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setIsLoadingClasses(true)
      void getPublicClassesApi(
        {
          sportId: selectedSportObj?.id,
          courseId: selectedCourseId || undefined,
          level: mapLevelFilterToApi(selectedLevel),
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
          page,
          pageSize,
        },
        controller.signal,
      )
        .then((res) => {
          if (!controller.signal.aborted) {
            setServerClasses((res.items ?? []).map(mapPublicClassDtoToUi))
            setServerTotalCount(res.totalCount ?? 0)
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setServerClasses(null)
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setIsLoadingClasses(false)
        })
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [fromDate, page, selectedCourseId, selectedLevel, selectedSportObj?.id, toDate])

  const enrolledClassIds = useMemo(
    () => new Set(enrollments.filter((e) => e.status === 'Enrolled').map((e) => e.classId)),
    [enrollments],
  )

  const sourceClasses = serverClasses ?? openClasses

  const filteredClasses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return sourceClasses.filter((cls) => {
      if (
        selectedSport !== 'Tất cả' &&
        !selectedSportObj?.id &&
        cls.sportName.toLowerCase() !== selectedSport.toLowerCase()
      ) {
        return false
      }
      if (selectedCourseId && cls.courseId && cls.courseId !== selectedCourseId) return false
      if (selectedLevel !== 'all' && cls.level !== selectedLevel) return false
      if (fromDate && cls.startDateIso < fromDate) return false
      if (toDate && cls.startDateIso > toDate) return false

      const cap = getCapacityStatus(cls)
      if (selectedStatus === 'available' && cap.isFull) return false
      if (selectedStatus === 'almost_full' && !cap.isAlmostFull) return false
      if (selectedStatus === 'free' && cls.priceVnd > 0) return false
      if (selectedStatus === 'full' && !cap.isFull) return false

      if (
        q &&
        !cls.name.toLowerCase().includes(q) &&
        !cls.sportName.toLowerCase().includes(q) &&
        !cls.coachName.toLowerCase().includes(q) &&
        !cls.courseName.toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
  }, [
    fromDate,
    searchQuery,
    selectedCourseId,
    selectedLevel,
    selectedSport,
    selectedSportObj?.id,
    selectedStatus,
    sourceClasses,
    toDate,
  ])

  const totalClassesCount = serverClasses !== null ? serverTotalCount : openClasses.length
  const totalPages = Math.max(1, Math.ceil(totalClassesCount / pageSize))

  const resetFilters = () => {
    setSelectedSport('Tất cả')
    setSelectedCourseId('')
    setSelectedLevel('all')
    setSelectedStatus('all')
    setFromDate('')
    setToDate('')
    setSearchQuery('')
    setPage(1)
  }

  const content = (
    <div className="flex flex-col gap-[24px]">
      {/* Intro & Mode Tabs (Figma 3:224) */}
      <div className="flex flex-col gap-[14px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[24px] backdrop-blur-[8px]">
        <p className="font-sans text-[12px] font-semibold tracking-[0.48px] text-brand-orange uppercase">
          Đăng ký độc lập · Không yêu cầu gói thành viên (BR-1)
        </p>
        <p className="max-w-[780px] font-sans text-[14px] leading-[1.55] text-text-secondary">
          Lọc lớp theo bộ môn, khóa học, cấp độ, ngày khai giảng và tình trạng chỗ trống. Mỗi môn
          học tối đa 1 lớp đang học hoặc sắp học (BR-9). Thanh toán VietQR tự động xác nhận trong
          15 phút.
        </p>

        <div className="flex flex-wrap items-center gap-[28px] border-t border-border-subtle pt-[14px]">
          <button
            type="button"
            onClick={() => setActiveTab('classes')}
            className={`relative cursor-pointer pb-[8px] font-sans text-[12px] font-semibold tracking-[0.36px] uppercase transition-colors ${
              activeTab === 'classes'
                ? 'text-text-primary'
                : 'text-text-muted hover:text-text-secondary'
            }`}
          >
            LỚP HỌC THEO KHÓA ({totalClassesCount})
            {activeTab === 'classes' ? (
              <span className="absolute inset-x-0 bottom-0 h-[2px] bg-brand-orange" />
            ) : null}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('plans')}
            className={`relative cursor-pointer pb-[8px] font-sans text-[12px] font-semibold tracking-[0.36px] uppercase transition-colors ${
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
          {/* Filter Bar */}
          <div className="flex flex-col gap-[14px] rounded-[4px] border border-border-strong bg-[#0a0a0a] px-[18px] py-[16px]">
            <div className="flex flex-wrap items-center gap-[8px]">
              <button
                type="button"
                onClick={() => {
                  setSelectedSport('Tất cả')
                  setSelectedCourseId('')
                  setPage(1)
                }}
                className={`cursor-pointer rounded-[4px] border px-[14px] py-[8px] font-sans text-[12px] font-semibold tracking-[0.36px] uppercase transition-colors ${
                  selectedSport === 'Tất cả'
                    ? 'border-brand-orange bg-bg-elevated text-brand-orange'
                    : 'border-border-subtle bg-bg-elevated text-text-secondary hover:border-border-strong hover:text-text-primary'
                }`}
              >
                Tất cả
              </button>
              {dynamicSports.map((sport) => {
                const active = selectedSport.toLowerCase() === sport.name.toLowerCase()
                return (
                  <button
                    key={sport.name}
                    type="button"
                    onClick={() => {
                      setSelectedSport(sport.name)
                      setSelectedCourseId('')
                      setPage(1)
                    }}
                    className={`cursor-pointer rounded-[4px] border px-[14px] py-[8px] font-sans text-[12px] font-semibold tracking-[0.36px] uppercase transition-colors ${
                      active
                        ? 'border-brand-orange bg-bg-elevated text-brand-orange'
                        : 'border-border-subtle bg-bg-elevated text-text-secondary hover:border-border-strong hover:text-text-primary'
                    }`}
                  >
                    {sport.name}
                  </button>
                )
              })}
            </div>

            <div className="grid grid-cols-1 gap-[10px] sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm tên lớp, HLV..."
                className="h-[38px] w-full rounded-[4px] border border-border-strong bg-bg-elevated px-[12px] font-sans text-[13px] text-text-primary placeholder:text-text-muted focus:border-brand-orange focus:outline-none"
              />

              <select
                aria-label="Lọc theo khóa học"
                value={selectedCourseId}
                onChange={(e) => {
                  setSelectedCourseId(e.target.value)
                  setPage(1)
                }}
                className="h-[38px] rounded-[4px] border border-border-strong bg-bg-elevated px-[12px] font-sans text-[13px] text-text-secondary focus:border-brand-orange focus:outline-none"
              >
                <option value="">Khóa học: Tất cả</option>
                {courseOptions.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Lọc theo cấp độ"
                value={selectedLevel}
                onChange={(e) => {
                  setSelectedLevel(e.target.value)
                  setPage(1)
                }}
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

              <input
                type="date"
                aria-label="Khai giảng từ ngày"
                title="Khai giảng từ ngày"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value)
                  setPage(1)
                }}
                className="h-[38px] rounded-[4px] border border-border-strong bg-bg-elevated px-[10px] font-sans text-[13px] text-text-primary [color-scheme:dark] focus:border-brand-orange focus:outline-none"
              />

              <input
                type="date"
                aria-label="Khai giảng đến ngày"
                title="Khai giảng đến ngày"
                value={toDate}
                min={fromDate || undefined}
                onChange={(e) => {
                  setToDate(e.target.value)
                  setPage(1)
                }}
                className="h-[38px] rounded-[4px] border border-border-strong bg-bg-elevated px-[10px] font-sans text-[13px] text-text-primary [color-scheme:dark] focus:border-brand-orange focus:outline-none"
              />
            </div>
          </div>

          {/* Class Grid */}
          {isLoadingClasses ? (
            <p className="py-[40px] text-center font-sans text-[14px] text-text-secondary">
              Đang tải danh sách lớp học...
            </p>
          ) : filteredClasses.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[40px] text-center">
              <p className="font-display text-[18px] font-bold text-text-primary uppercase">
                Không tìm thấy lớp học phù hợp
              </p>
              <p className="font-sans text-[14px] text-text-secondary">
                Hãy thử đổi bộ lọc môn học, khóa học, ngày khai giảng hoặc xóa từ khóa tìm kiếm.
              </p>
              <Button type="button" variant="secondary" onClick={resetFilters}>
                XÓA BỘ LỌC
              </Button>
            </div>
          ) : (
            <>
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
                          {cls.totalSessions > 0 ? `${cls.totalSessions} buổi · ` : ''}
                          {cls.courseName}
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
                            <p className="font-sans text-[11px] font-medium text-text-muted">
                              Trọn khóa học
                            </p>
                          </div>

                          <Button
                            type="button"
                            variant={cap.isFull ? 'secondary' : 'primary'}
                            onClick={() =>
                              onNavigate(ROUTES.PUBLIC.CLASS_DETAIL, { classId: cls.id })
                            }
                          >
                            {cap.isFull ? 'XEM GỢI Ý' : 'XEM CHI TIẾT'}
                          </Button>
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>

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
            </>
          )}
        </>
      ) : (
        /* Plans Tab */
        <div className="grid grid-cols-1 gap-[20px] md:grid-cols-3">
          {plans.map((plan) => (
            <article
              key={plan.id}
              className="flex flex-col justify-between gap-[18px] rounded-[4px] border border-border-strong bg-[rgba(12,12,12,0.92)] p-[24px]"
            >
              <div className="flex flex-col gap-[10px]">
                <span className="font-sans text-[12px] font-semibold tracking-[0.48px] text-brand-orange uppercase">
                  {plan.badge ?? 'TỰ TẬP HẠ TẦNG'}
                </span>
                <h2 className="font-display text-[24px] font-bold text-text-primary">
                  {plan.name}
                </h2>
                <p className="font-display text-[30px] font-bold text-text-primary">
                  {formatVnd(plan.priceVnd)}
                </p>
                <p className="font-sans text-[13px] leading-[1.55] text-text-secondary">
                  {plan.description}
                </p>
              </div>
              {isStaff ? (
                <p className="rounded-[3px] border border-border-subtle bg-bg-surface px-3 py-2 text-center font-sans text-[12px] text-text-muted">
                  Nhân sự chỉ xem bảng giá (UC19)
                </p>
              ) : (
                <Button
                  type="button"
                  variant="primary"
                  fullWidth
                  onClick={() =>
                    isMember
                      ? onNavigate(ROUTES.MEMBER.MEMBERSHIP_CHECKOUT, { planId: plan.id })
                      : onNavigate(ROUTES.AUTH.LOGIN, {
                          returnTo: `${ROUTES.MEMBER.MEMBERSHIP_CHECKOUT}?planId=${encodeURIComponent(plan.id)}`,
                        })
                  }
                >
                  CHỌN GÓI NÀY
                </Button>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  )

  if (isMember) {
    return (
      <MemberPortalLayout
        activeNav="classes"
        title="KHÁM PHÁ & ĐĂNG KÝ LỚP"
        subtitle="Chọn lớp học theo bộ môn, cấp độ, lịch khai giảng hoặc xem bảng giá gói thành viên tự tập."
        onNavigate={onNavigate}
        onLoggedOut={onLoggedOut}
      >
        {content}
      </MemberPortalLayout>
    )
  }

  return (
    <PublicLayout activeNav="classes" onNavigate={onNavigate}>
      <section className="mx-auto max-w-[1320px] px-6 py-[44px] lg:px-[80px]">
        <div className="mb-[28px] flex flex-col gap-[8px]">
          <p className="font-sans text-[12px] font-semibold tracking-[0.48px] text-brand-orange uppercase">
            Danh mục công khai · Cập nhật sĩ số trực tiếp
          </p>
          <h1 className="font-display text-[34px] font-bold uppercase leading-[1.15] text-text-primary sm:text-[42px]">
            KHÁM PHÁ LỚP HỌC &amp; GÓI TẬP
          </h1>
        </div>
        {content}
      </section>
    </PublicLayout>
  )
}
