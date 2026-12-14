import { useCallback, useEffect, useMemo, useState } from 'react'
import { Calendar, Clock, Eye, MapPin, UserCheck, UserRound } from 'lucide-react'
import { motion } from 'motion/react'
import heroClassesPhoto from '@/assets/images/hero-classes.jpg'
import { resolveSportBanner } from '@/features/catalog/utils/sportBanner'
import { MembershipPlanCards } from '@/components/domain/MembershipPlanCards'
import { LoadErrorState } from '@/components/feedback/LoadErrorState'
import { AnimatedVnd } from '@/components/ui/AnimatedNumber'
import { Button } from '@/components/ui/Button'
import { Drawer } from '@/components/ui/Drawer'
import { CardGridSkeleton } from '@/components/ui/Skeleton'
import { AthleticPageHero, ScrollProgressBar } from '@/components/ui/motion/ScrollCraft'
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
import { formatCoachLabel } from '@/utils/format'
import { isAbortError, toLoadFailure, type LoadFailure } from '@/utils/loadError'
import { Select } from '@/components/ui/Select'
import { DatePicker } from '@/components/ui/DatePicker'

export interface CatalogPageProps {
  initialSport?: string
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

const PAGE_SIZE = 9

/** One catalog read, tagged with the query it answers so an answer for an older query is never shown. */
type ClassRead =
  | { key: string; status: 'loading' }
  | { key: string; status: 'error'; failure: LoadFailure }
  | { key: string; status: 'ready'; items: OpenClassItem[]; totalCount: number; page: number; pageSize: number }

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
      return 'BASIC'
    case CLASS_LEVEL.Intermediate:
      return 'INTERMEDIATE'
    case CLASS_LEVEL.Advanced:
      return 'ADVANCED'
    default:
      return undefined
  }
}

function normalizeCoachName(raw: string): string {
  return raw.replace(/^(coach|hlv)\s+/i, '').trim()
}

function splitScheduleRule(label: string): { days: string; time: string | null } {
  const parts = label.split('·').map((part) => part.trim()).filter(Boolean)
  if (parts.length >= 2) {
    return { days: parts[0], time: parts.slice(1).join(' · ') }
  }
  return { days: label, time: null }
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
  const [fromDate, setFromDate] = useState<string>('')
  const [toDate, setToDate] = useState<string>('')
  const [page, setPage] = useState(1)
  const pageSize = PAGE_SIZE

  const [sportOptions, setSportOptions] = useState<Array<{ id?: string; name: string }>>([])
  const [sportsStatus, setSportsStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [classRead, setClassRead] = useState<ClassRead | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [previewClass, setPreviewClass] = useState<OpenClassItem | null>(null)

  // Load dynamic sports from /api/public/landing
  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setSportsStatus('loading')
      void getPublicLandingApi(controller.signal)
        .then((landing) => {
          if (controller.signal.aborted) return
          if (landing.featuredSports.length > 0) {
            setSportOptions(landing.featuredSports.map((s) => ({ id: s.id, name: s.name })))
          }
          setSportsStatus('ready')
        })
        .catch((error: unknown) => {
          // Sports derived from the portal's class list still work; only a pre-selected sport needs this answer.
          if (!controller.signal.aborted && !isAbortError(error)) setSportsStatus('error')
        })
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [reloadKey])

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

  const readItems = useMemo(
    () => (classRead?.status === 'ready' ? classRead.items : []),
    [classRead],
  )
  const courseOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string; sportName: string }>()
    for (const cls of [...openClasses, ...readItems]) {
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
  }, [openClasses, readItems, selectedSport])

  // Every filter below is sent to GET /api/public/classes (sportId, courseId, level, fromDate, toDate, page, pageSize),
  // so the whole open-class dataset is searched by the server and totalCount is the server's count.
  const sportUnresolved = selectedSport !== 'Tất cả' && !selectedSportObj?.id
  const apiQuery = useMemo(
    () => ({
      sportId: selectedSportObj?.id,
      courseId: selectedCourseId || undefined,
      level: mapLevelFilterToApi(selectedLevel),
      fromDate: fromDate || undefined,
      toDate: toDate || undefined,
      page,
      pageSize,
    }),
    [fromDate, page, pageSize, selectedCourseId, selectedLevel, selectedSportObj?.id, toDate],
  )
  const queryKey = JSON.stringify(apiQuery)

  useEffect(() => {
    if (env.useMockApi || sportUnresolved) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setClassRead({ key: queryKey, status: 'loading' })
      void getPublicClassesApi(apiQuery, controller.signal)
        .then((res) => {
          // A newer query aborted this one: its answer must not replace the newer result.
          if (controller.signal.aborted) return
          setClassRead({
            key: queryKey,
            status: 'ready',
            items: (res.items ?? []).map(mapPublicClassDtoToUi),
            totalCount: res.totalCount ?? 0,
            page: res.page ?? apiQuery.page,
            pageSize: res.pageSize || apiQuery.pageSize,
          })
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted || isAbortError(error)) return
          setClassRead({ key: queryKey, status: 'error', failure: toLoadFailure(error) })
        })
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [apiQuery, queryKey, reloadKey, sportUnresolved])

  const enrolledClassIds = useMemo(
    () => new Set(enrollments.filter((e) => e.status === 'Enrolled').map((e) => e.classId)),
    [enrollments],
  )

  // Mock mode only (demo data, no server): the same supported filters applied to the seed list.
  const mockRead = useMemo<ClassRead | null>(() => {
    if (!env.useMockApi) return null
    const filtered = openClasses.filter((cls) => {
      if (selectedSport !== 'Tất cả' && cls.sportName.toLowerCase() !== selectedSport.toLowerCase()) return false
      if (selectedCourseId && cls.courseId !== selectedCourseId) return false
      if (selectedLevel !== 'all' && cls.level !== selectedLevel) return false
      if (fromDate && cls.startDateIso < fromDate) return false
      if (toDate && cls.startDateIso > toDate) return false
      return true
    })
    return {
      key: queryKey,
      status: 'ready',
      items: filtered.slice((page - 1) * pageSize, page * pageSize),
      totalCount: filtered.length,
      page,
      pageSize,
    }
  }, [fromDate, openClasses, page, pageSize, queryKey, selectedCourseId, selectedLevel, selectedSport, toDate])

  // An answer that belongs to an older query counts as "loading", never as the current result.
  const currentRead: ClassRead | null = mockRead ?? (classRead?.key === queryKey ? classRead : null)
  const sportFailure =
    sportUnresolved && sportsStatus === 'error'
      ? toLoadFailure(null, 'Không tải được danh sách môn học để lọc theo môn.')
      : null
  const readyRead = currentRead?.status === 'ready' ? currentRead : null
  const filteredClasses = readyRead?.items ?? []
  const totalClassesCount = readyRead?.totalCount ?? 0
  const totalPages = Math.max(1, Math.ceil(totalClassesCount / (readyRead?.pageSize ?? pageSize)))
  const isLoadingClasses =
    !sportFailure && (sportUnresolved ? sportsStatus === 'loading' : !currentRead || currentRead.status === 'loading')

  // The server answered with a page past the end (the data shrank): go back to the last real page.
  useEffect(() => {
    if (readyRead && readyRead.items.length === 0 && readyRead.totalCount > 0 && page > totalPages) {
      const timer = window.setTimeout(() => setPage(totalPages), 0)
      return () => window.clearTimeout(timer)
    }
  }, [page, readyRead, totalPages])

  const retryClasses = useCallback(() => setReloadKey((key) => key + 1), [])

  const previewCap = previewClass ? getCapacityStatus(previewClass) : null
  const previewSeatsLeft = previewClass
    ? Math.max(0, previewClass.capacity - previewClass.enrolledCount)
    : 0

  const resetFilters = () => {
    setSelectedSport('Tất cả')
    setSelectedCourseId('')
    setSelectedLevel('all')
    setFromDate('')
    setToDate('')
    setPage(1)
  }

  const content = (
    <div className="flex flex-col gap-[24px]">
      {/* Mode Tabs */}
      <div className="flex flex-wrap items-center gap-[8px]" role="tablist" aria-label="Danh mục dịch vụ">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'classes'}
          onClick={() => setActiveTab('classes')}
          className={`cursor-pointer rounded-[4px] border px-[16px] py-[9px] font-sans text-[12px] tracking-[0.36px] uppercase transition-colors ${
            activeTab === 'classes'
              ? 'border-brand-orange bg-brand-orange text-text-inverse font-semibold'
              : 'border-border-subtle bg-bg-elevated font-semibold text-text-secondary hover:border-border-strong hover:text-text-primary'
          }`}
        >
          LỚP HỌC THEO KHÓA{readyRead ? ` (${totalClassesCount})` : ''}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'plans'}
          onClick={() => setActiveTab('plans')}
          className={`cursor-pointer rounded-[4px] border px-[16px] py-[9px] font-sans text-[12px] tracking-[0.36px] uppercase transition-colors ${
            activeTab === 'plans'
              ? 'border-brand-orange bg-brand-orange text-text-inverse font-semibold'
              : 'border-border-subtle bg-bg-elevated font-semibold text-text-secondary hover:border-border-strong hover:text-text-primary'
          }`}
        >
          GÓI THÀNH VIÊN ({plans.length})
        </button>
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
                className={`cursor-pointer rounded-[4px] border px-[14px] py-[8px] font-sans text-[12px] tracking-[0.36px] uppercase transition-colors ${
                  selectedSport === 'Tất cả'
                    ? 'border-brand-orange bg-brand-orange text-text-inverse font-semibold'
                    : 'border-border-subtle bg-bg-elevated font-semibold text-text-secondary hover:border-border-strong hover:text-text-primary'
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
                    className={`cursor-pointer rounded-[4px] border px-[14px] py-[8px] font-sans text-[12px] tracking-[0.36px] uppercase transition-colors ${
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

            <div className="grid grid-cols-1 gap-[10px] sm:grid-cols-2 xl:grid-cols-4">
              <Select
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
              </Select>

              <Select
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
              </Select>

              <DatePicker
 
 aria-label="Khai giảng từ ngày"
 title="Khai giảng từ ngày"
 value={fromDate}
 onChange={(e) => {
 setFromDate(e.target.value)
 setPage(1)
 }}
 className="h-[38px] rounded-[4px] border border-border-strong bg-bg-elevated px-[10px] font-sans text-[13px] text-text-primary [color-scheme:dark] focus:border-brand-orange focus:outline-none"
 />

              <DatePicker
 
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
          {sportFailure ? (
            <LoadErrorState
              title="Không thể tải danh sách môn học"
              message="Chưa xác định được môn học đã chọn nên chưa thể lọc lớp. Hãy thử lại."
              onRetry={retryClasses}
              secondaryActionLabel="XÓA BỘ LỌC"
              onSecondaryAction={resetFilters}
            />
          ) : currentRead?.status === 'error' ? (
            <LoadErrorState
              title="Không thể tải danh sách lớp học"
              message={currentRead.failure.message}
              onRetry={retryClasses}
              secondaryActionLabel="XÓA BỘ LỌC"
              onSecondaryAction={resetFilters}
            />
          ) : isLoadingClasses ? (
            <CardGridSkeleton count={6} columns={3} label="Đang tải danh sách lớp học..." />
          ) : filteredClasses.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[40px] text-center">
              <p className="font-display text-[18px] font-bold text-text-primary uppercase">
                Không tìm thấy lớp học phù hợp
              </p>
              <p className="font-sans text-[14px] text-text-secondary">
                Hãy thử đổi bộ lọc môn học, khóa học, cấp độ hoặc ngày khai giảng.
              </p>
              <Button type="button" variant="secondary" onClick={resetFilters}>
                XÓA BỘ LỌC
              </Button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-[20px] md:grid-cols-2 xl:grid-cols-3">
                {filteredClasses.map((cls, idx) => {
                  const cap = getCapacityStatus(cls)
                  const isEnrolled = enrolledClassIds.has(cls.id)
                  const schedule = splitScheduleRule(cls.scheduleRuleLabel)
                  const coachDisplayName = normalizeCoachName(cls.coachName)

                  return (
                    <motion.div
                      key={cls.id}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.32,
                        delay: Math.min(idx, 8) * 0.04,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                    >
                      <article className="group flex h-full flex-col overflow-hidden rounded-[4px] border border-border-strong bg-[#0d0d0d] transition-colors duration-200 hover:border-brand-orange/60">
                        <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#0a0a0c]">
                          <img
                            src={resolveSportBanner(cls.sportName)}
                            alt={cls.name}
                            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                          />
                          <div
                            aria-hidden="true"
                            className="absolute inset-0 bg-gradient-to-t from-[#0d0d0d] via-transparent to-black/20"
                          />
                        </div>

                        <div className="flex flex-1 flex-col justify-between gap-5 p-6">
                          <div className="flex flex-col gap-4">
                            {/* Tier 1: Sport/Level + Slot capacity */}
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="font-sans text-[11px] font-semibold tracking-[0.6px] text-brand-orange uppercase">
                                {cls.sportName}
                                <span className="mx-1.5 text-border-strong">·</span>
                                <span className="text-text-muted">{cls.level}</span>
                              </span>
                              <span
                                className={`shrink-0 font-sans text-[12px] font-medium tabular-nums ${
                                  cap.tone === 'warning'
                                    ? 'text-brand-orange'
                                    : cap.tone === 'danger'
                                      ? 'text-status-danger'
                                      : 'text-text-secondary'
                                }`}
                              >
                                {cap.label}
                              </span>
                            </div>

                            {/* Tier 2: Class Name */}
                            <div className="flex flex-wrap items-center gap-2">
                              <h2 className="font-display text-[22px] font-bold leading-[1.25] text-text-primary">
                                {cls.name}
                              </h2>
                              {cls.priceVnd === 0 ? (
                                <span className="rounded-[3px] border border-[rgba(34,197,94,0.4)] bg-[rgba(34,197,94,0.12)] px-2 py-0.5 font-sans text-[11px] font-semibold text-status-success">
                                  Miễn phí
                                </span>
                              ) : null}
                              {isEnrolled ? (
                                <span className="rounded-[3px] border border-[rgba(255,122,0,0.45)] bg-[rgba(255,122,0,0.12)] px-2 py-0.5 font-sans text-[11px] font-semibold text-brand-orange">
                                  Đã đăng ký
                                </span>
                              ) : null}
                            </div>

                            {/* Tier 3: Dedicated Schedule Block */}
                            <div className="flex flex-col gap-1.5 rounded-[3px] border border-border-divider bg-[#121212] px-3.5 py-2.5">
                              <div className="flex items-center gap-2 text-[13px] font-medium text-text-primary">
                                <Calendar
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5 shrink-0 text-brand-orange"
                                />
                                <span>{schedule.days}</span>
                              </div>
                              {schedule.time && (
                                <div className="flex items-center gap-2 text-[12px] font-medium tabular-nums text-text-secondary">
                                  <Clock
                                    aria-hidden="true"
                                    className="h-3.5 w-3.5 shrink-0 text-text-muted"
                                  />
                                  <span>{schedule.time}</span>
                                </div>
                              )}
                            </div>

                            {/* Tier 4: Instructor & Venue / Start Date */}
                            <div className="flex flex-col gap-1.5 font-sans text-[13px]">
                              <div className="flex items-center gap-2 text-text-secondary">
                                <UserRound
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5 shrink-0 text-text-muted"
                                />
                                <span>
                                  <span className="text-text-muted">HLV:</span>{' '}
                                  <span className="font-medium text-text-primary">
                                    {coachDisplayName}
                                  </span>
                                </span>
                              </div>
                              <div className="flex items-center gap-2 text-text-muted">
                                <MapPin aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">
                                  {cls.roomName} · KG {formatDateVn(cls.startDateIso)}
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Tier 5: Price & Actions */}
                          <div className="flex flex-col gap-4 pt-1">
                            <div className="h-px w-full bg-border-divider" />
                            <div className="flex items-end justify-between gap-4">
                              <div className="flex min-w-0 flex-col">
                                <span className="font-sans text-[11px] font-medium tracking-[0.4px] text-text-muted uppercase">
                                  Học phí{cls.totalSessions > 0 ? ` · ${cls.totalSessions} buổi` : ''}
                                </span>
                                <p
                                  className={`whitespace-nowrap font-display text-[21px] font-bold leading-tight tabular-nums ${
                                    cap.isFull
                                      ? 'text-text-muted'
                                      : cls.priceVnd === 0
                                        ? 'text-status-success'
                                        : 'text-text-primary'
                                  }`}
                                >
                                  {cls.priceVnd === 0 ? '0 ₫' : <AnimatedVnd value={cls.priceVnd} />}
                                </p>
                              </div>

                              <div className="flex shrink-0 items-center gap-2">
                                <button
                                  type="button"
                                  aria-label={`Xem nhanh lớp ${cls.name}`}
                                  onClick={() => setPreviewClass(cls)}
                                  className="inline-flex h-[39px] w-[39px] cursor-pointer items-center justify-center rounded-[3px] border border-border-strong bg-bg-surface text-text-secondary transition-colors hover:border-text-secondary hover:text-text-primary"
                                  title="Xem nhanh"
                                >
                                  <Eye className="h-4 w-4" aria-hidden="true" />
                                </button>
                                <Button
                                  type="button"
                                  variant={cap.isFull ? 'secondary' : 'primary'}
                                  className="px-4"
                                  onClick={() =>
                                    onNavigate(ROUTES.PUBLIC.CLASS_DETAIL, { classId: cls.id })
                                  }
                                >
                                  {cap.isFull ? 'XEM GỢI Ý' : 'XEM CHI TIẾT'}
                                </Button>
                              </div>
                            </div>
                          </div>
                        </div>
                      </article>
                    </motion.div>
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
        <MembershipPlanCards
          plans={plans}
          isStaff={isStaff}
          staffNotice="Nhân sự chỉ xem bảng giá"
          notchBgClass="bg-bg-canvas"
          showPolicyNote
          onSelectPlan={(plan) =>
            isMember
              ? onNavigate(ROUTES.MEMBER.MEMBERSHIP_CHECKOUT, { planId: plan.id })
              : onNavigate(ROUTES.AUTH.LOGIN, {
                  returnTo: `${ROUTES.MEMBER.MEMBERSHIP_CHECKOUT}?planId=${encodeURIComponent(plan.id)}`,
                })
          }
        />
      )}

      {/* Swipe-to-Dismiss Quick Preview Drawer for Classes */}
      <Drawer
        open={Boolean(previewClass)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setPreviewClass(null)
        }}
        side="bottom"
        eyebrow={previewClass ? `${previewClass.sportName} · ${previewClass.level}` : undefined}
        title={previewClass?.name ?? ''}
        description={
          previewClass
            ? `Khai giảng ${formatDateVn(previewClass.startDateIso)}${previewClass.totalSessions > 0 ? ` · ${previewClass.totalSessions} buổi theo đề cương` : ''}`
            : undefined
        }
        footer={
          previewClass && previewCap && (
            <>
              <Button type="button" variant="secondary" onClick={() => setPreviewClass(null)}>
                ĐÓNG
              </Button>
              <Button
                type="button"
                variant={previewCap.isFull ? 'secondary' : 'primary'}
                onClick={() => {
                  const id = previewClass.id
                  setPreviewClass(null)
                  onNavigate(ROUTES.PUBLIC.CLASS_DETAIL, { classId: id })
                }}
              >
                {previewCap.isFull || isStaff ? 'XEM CHI TIẾT' : 'ĐĂNG KÝ LỚP'}
              </Button>
            </>
          )
        }
      >
        {previewClass && previewCap && (
          <div className="flex flex-col gap-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-[6px] border border-border-default bg-bg-elevated p-3.5">
                <p className="flex items-center gap-1.5 font-sans text-[11px] font-semibold uppercase tracking-[0.4px] text-text-muted">
                  <UserCheck className="h-3.5 w-3.5 text-brand-orange" aria-hidden="true" />
                  <span>Huấn luyện viên</span>
                </p>
                <p className="mt-1 font-sans text-[14px] font-semibold text-text-primary">
                  {formatCoachLabel(previewClass.coachName)}
                </p>
              </div>

              <div className="rounded-[6px] border border-border-default bg-bg-elevated p-3.5">
                <p className="flex items-center gap-1.5 font-sans text-[11px] font-semibold uppercase tracking-[0.4px] text-text-muted">
                  <Calendar className="h-3.5 w-3.5 text-brand-orange" aria-hidden="true" />
                  <span>Lịch học</span>
                </p>
                <p className="mt-1 font-sans text-[14px] font-semibold text-text-primary">
                  {previewClass.scheduleRuleLabel}
                </p>
              </div>

              <div className="rounded-[6px] border border-border-default bg-bg-elevated p-3.5">
                <p className="flex items-center gap-1.5 font-sans text-[11px] font-semibold uppercase tracking-[0.4px] text-text-muted">
                  <MapPin className="h-3.5 w-3.5 text-brand-orange" aria-hidden="true" />
                  <span>Phòng tập</span>
                </p>
                <p className="mt-1 font-sans text-[14px] font-semibold text-text-primary">
                  {previewClass.roomName}
                </p>
              </div>
            </div>

            <div className="rounded-[6px] border border-border-default bg-bg-sidebar p-4">
              <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.4px] text-brand-orange">
                Mục tiêu đầu ra
              </p>
              <p className="mt-1.5 font-sans text-[14px] leading-[1.6] text-text-secondary">
                {previewClass.outcome || previewClass.courseName}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-border-default bg-bg-elevated px-4 py-3.5">
              <div>
                <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.4px] text-text-muted">
                  Học phí trọn khóa
                  {previewClass.totalSessions > 0 ? ` (${previewClass.totalSessions} buổi)` : ''}
                </p>
                <p className="font-display text-[26px] font-bold text-text-primary">
                  {previewClass.priceVnd === 0 ? '0 ₫' : formatVnd(previewClass.priceVnd)}
                </p>
              </div>
              <span
                className={`font-sans text-[12.5px] font-medium tabular-nums ${
                  previewCap.tone === 'warning'
                    ? 'text-brand-orange'
                    : previewCap.tone === 'danger'
                      ? 'text-status-danger'
                      : 'text-text-secondary'
                }`}
              >
                {previewCap.isFull
                  ? `Đã đầy ${previewClass.enrolledCount}/${previewClass.capacity}`
                  : `Còn ${previewSeatsLeft}/${previewClass.capacity} chỗ trống`}
              </span>
            </div>
          </div>
        )}
      </Drawer>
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
      <ScrollProgressBar />
      <AthleticPageHero
        imageSrc={heroClassesPhoto}
        imageAlt="Các lớp học thể thao tại Kinetra Sports Center"
        imagePosition="center center"
        title="LỚP HỌC & GÓI TẬP"
        accentSubtitle="8 BỘ MÔN · LỊCH HỌC CỐ ĐỊNH"
      />
      <section className="mx-auto max-w-[1280px] px-6 py-[48px] lg:px-[80px]">{content}</section>
    </PublicLayout>
  )
}
