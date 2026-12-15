import { useEffect, useState, type ReactNode } from 'react'
import { motion } from 'motion/react'
import boltIcon from '@/assets/icons/kinetra-bolt.svg'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/config/routes'
import { USER_ROLE } from '@/features/auth/types/auth.types'
import {
  getPublicOpeningHoursApi,
  type PublicOpeningHourItem,
} from '@/features/catalog/api/publicApi'
import { groupOpeningHours } from '@/features/catalog/utils/openingHours'
import { CenterPolicyModal } from '@/features/policy/components/CenterPolicyModal'
import { useAuth } from '@/hooks/useAuth'

export type PublicNavKey = 'home' | 'classes' | 'plans' | 'coaches' | 'support'

export interface PublicLayoutProps {
  activeNav: PublicNavKey
  onNavigate: (path: string, state?: Record<string, string>) => void
  children: ReactNode
}

let cachedOpeningHours: PublicOpeningHourItem[] | null = null

function getRolePortalPath(role?: string): string {
  switch (role) {
    case USER_ROLE.Receptionist:
      return ROUTES.RECEPTION.HOME
    case USER_ROLE.Coach:
      return ROUTES.COACH.HOME
    case USER_ROLE.Manager:
      return ROUTES.MANAGER.HOME
    default:
      return ROUTES.MEMBER.HOME
  }
}

type OpeningHoursState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'empty' }
  | { status: 'ready'; hours: PublicOpeningHourItem[] }

/**
 * Shared Public Layout matching Figma 02 · Landing Page & 03 · Website Screens:
 * - TopAnnouncementBar with dynamic opening hours
 * - Responsive PillNavbar with hamburger menu for Mobile (390px) & Tablet (768px)
 * - Footer with dynamic opening hours
 */
export function PublicLayout({ activeNav, onNavigate, children }: PublicLayoutProps) {
  const { session, isAuthenticated } = useAuth()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [policyOpen, setPolicyOpen] = useState(false)
  const [openingHours, setOpeningHours] = useState<OpeningHoursState>(() =>
    cachedOpeningHours ? { status: 'ready', hours: cachedOpeningHours } : { status: 'loading' },
  )
  const [openingHoursAttempt, setOpeningHoursAttempt] = useState(0)

  // The hours come only from the public opening-hours read (the configured `center.opening_hours`): nothing is shown
  // as a stand-in while it loads, and a failed or empty read is said so instead of being replaced by invented hours.
  useEffect(() => {
    if (cachedOpeningHours) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void getPublicOpeningHoursApi(controller.signal)
        .then((hours) => {
          if (controller.signal.aborted) return
          if (hours.length > 0) {
            cachedOpeningHours = hours
            setOpeningHours({ status: 'ready', hours })
          } else {
            setOpeningHours({ status: 'empty' })
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) setOpeningHours({ status: 'error' })
        })
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [openingHoursAttempt])

  const retryOpeningHours = () => {
    setOpeningHours({ status: 'loading' })
    setOpeningHoursAttempt((attempt) => attempt + 1)
  }

  const openingGroups = openingHours.status === 'ready' ? groupOpeningHours(openingHours.hours) : []
  const openingNotice =
    openingHours.status === 'loading'
      ? 'Đang tải giờ mở cửa...'
      : openingHours.status === 'error'
        ? 'Chưa tải được giờ mở cửa'
        : openingHours.status === 'empty'
          ? 'Chưa có thông tin giờ mở cửa'
          : null

  const navItems: Array<{ id: PublicNavKey; label: string; path: string }> = [
    { id: 'home', label: 'TRANG CHỦ', path: ROUTES.PUBLIC.HOME },
    { id: 'classes', label: 'LỚP HỌC', path: ROUTES.PUBLIC.CLASSES },
    { id: 'plans', label: 'GÓI THÀNH VIÊN', path: ROUTES.PUBLIC.PLANS },
    { id: 'coaches', label: 'HUẤN LUYỆN VIÊN', path: ROUTES.PUBLIC.COACHES },
    { id: 'support', label: 'HỖ TRỢ', path: ROUTES.PUBLIC.SUPPORT },
  ]

  const handleMobileNav = (path: string) => {
    setMobileMenuOpen(false)
    onNavigate(path)
  }

  return (
    <div className="flex min-h-screen flex-col bg-bg-canvas text-text-primary">
      {/* TopAnnouncementBar (Figma 1:62) */}
      <div className="flex min-h-[36px] flex-wrap items-center justify-between gap-2 bg-brand-orange px-4 py-1.5 font-sans text-[11px] font-semibold tracking-[0.36px] text-text-inverse uppercase sm:px-6 lg:px-[80px] lg:text-[12px]">
        <span>SUPPORT@KINETRA.VN &nbsp;/&nbsp; 1900 6868</span>
        <span data-testid="opening-hours-bar" aria-live="polite">
          GIỜ MỞ CỬA: &nbsp;
          {openingNotice ?? openingGroups.map((group, index) => (
            <span key={group.days}>
              {index > 0 ? <>&nbsp;/&nbsp;</> : null}
              {group.days} [ {group.hours} ]
            </span>
          ))}
          {openingHours.status === 'error' ? (
            <button
              type="button"
              onClick={retryOpeningHours}
              className="ml-2 cursor-pointer underline underline-offset-2"
            >
              Thử lại
            </button>
          ) : null}
        </span>
      </div>

      {/* PillNavbar (Figma 3:202) */}
      <header className="sticky top-0 z-30 border-b border-border-divider/80 bg-[#080808]/95 backdrop-blur-[10px]">
        <div className="flex h-[72px] items-center justify-between gap-3 px-4 sm:px-6 lg:h-[80px] lg:px-[80px]">
          <button
            type="button"
            onClick={() => handleMobileNav(ROUTES.PUBLIC.HOME)}
            className="flex shrink-0 cursor-pointer items-center gap-[8px]"
          >
            <img src={boltIcon} alt="" width={20} height={20} className="shrink-0" />
            <span className="font-display text-[22px] font-bold leading-[1.25] text-text-primary">
              Kinetra
            </span>
          </button>

          {/* Desktop Navigation (lg+) */}
          <nav
            aria-label="Điều hướng công khai"
            className="hidden items-center gap-[24px] lg:flex xl:gap-[28px]"
          >
            {navItems.map((item) => {
              const isActive = activeNav === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.path)}
                  className={`relative cursor-pointer whitespace-nowrap py-1.5 font-sans text-[12px] font-semibold tracking-[0.36px] uppercase transition-colors ${
                    isActive ? 'text-brand-orange' : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <motion.span
                      layoutId="public-nav-indicator"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      aria-hidden="true"
                      className="absolute inset-x-0 -bottom-[2px] h-[2px] rounded-full bg-brand-orange"
                    />
                  )}
                </button>
              )
            })}
          </nav>

          {/* Desktop CTA (lg+) */}
          <div className="hidden shrink-0 items-center gap-[12px] lg:flex">
            {isAuthenticated && session ? (
              <>
                <span className="max-w-[160px] truncate font-sans text-[12px] font-medium text-text-secondary">
                  {session.user.fullName}
                </span>
                <Button
                  type="button"
                  variant="primary"
                  className="whitespace-nowrap"
                  onClick={() => onNavigate(getRolePortalPath(session.user.role))}
                >
                  VÀO CỔNG CỦA TÔI
                </Button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate(ROUTES.AUTH.LOGIN)}
                  className="cursor-pointer whitespace-nowrap px-2 py-2 font-sans text-[12px] font-semibold tracking-[0.36px] text-text-primary uppercase transition-colors hover:text-brand-orange"
                >
                  ĐĂNG NHẬP
                </button>
                <Button
                  type="button"
                  variant="primary"
                  className="whitespace-nowrap"
                  onClick={() => onNavigate(ROUTES.AUTH.REGISTER)}
                >
                  ĐĂNG KÝ NGAY
                </Button>
              </>
            )}
          </div>

          {/* Mobile & Tablet Actions + Hamburger Button (< lg: 390px & 768px) */}
          <div className="flex shrink-0 items-center gap-2 lg:hidden">
            {isAuthenticated && session ? (
              <Button
                type="button"
                variant="primary"
                className="whitespace-nowrap"
                onClick={() => handleMobileNav(getRolePortalPath(session.user.role))}
              >
                VÀO CỔNG
              </Button>
            ) : (
              <Button
                type="button"
                variant="primary"
                className="whitespace-nowrap"
                onClick={() => handleMobileNav(ROUTES.AUTH.LOGIN)}
              >
                ĐĂNG NHẬP
              </Button>
            )}

            <button
              type="button"
              aria-label={mobileMenuOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="inline-flex h-[40px] w-[40px] cursor-pointer items-center justify-center rounded-[4px] border border-border-strong bg-bg-elevated text-text-primary transition-colors hover:border-brand-orange hover:text-brand-orange"
            >
              {mobileMenuOpen ? (
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-[20px] w-[20px] fill-none stroke-current stroke-[2]"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M18 6L6 18" />
                </svg>
              ) : (
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-[20px] w-[20px] fill-none stroke-current stroke-[2]"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M4 7h16M4 12h16M4 17h16"
                  />
                </svg>
              )}
            </button>
          </div>
        </div>

        {/* Mobile & Tablet Collapsible Menu Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-border-divider bg-[#0b0b0b] px-4 py-4 sm:px-6 lg:hidden">
            <nav aria-label="Điều hướng di động" className="flex flex-col gap-1">
              {navItems.map((item) => {
                const isActive = activeNav === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleMobileNav(item.path)}
                    className={`w-full cursor-pointer rounded-[4px] px-3 py-2.5 text-left font-sans text-[13px] font-semibold tracking-[0.36px] uppercase transition-colors ${
                      isActive
                        ? 'bg-bg-elevated text-brand-orange'
                        : 'text-text-secondary hover:bg-bg-surface hover:text-text-primary'
                    }`}
                  >
                    {item.label}
                  </button>
                )
              })}
            </nav>

            {!isAuthenticated && (
              <div className="mt-3 flex flex-col gap-2 border-t border-border-divider pt-3 sm:flex-row">
                <Button
                  type="button"
                  variant="secondary"
                  fullWidth
                  onClick={() => handleMobileNav(ROUTES.AUTH.LOGIN)}
                >
                  ĐĂNG NHẬP
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  fullWidth
                  onClick={() => handleMobileNav(ROUTES.AUTH.REGISTER)}
                >
                  ĐĂNG KÝ NGAY
                </Button>
              </div>
            )}
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Footer (Figma 1:87) */}
      <footer className="border-t border-border-divider bg-[#060607] px-6 pt-12 pb-8 lg:px-[80px]">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-8">
          <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1.1fr] lg:gap-10">
            {/* Brand Column */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <img src={boltIcon} alt="" width={16} height={16} className="shrink-0" />
                <span className="font-display text-[19px] font-bold leading-none text-text-primary">
                  Kinetra
                </span>
              </div>
              <p className="max-w-[300px] font-sans text-[13px] leading-[1.6] text-text-muted">
                Trung tâm thể thao đa môn tại Thủ Đức. Tập tự do theo gói thời hạn hoặc học lớp
                trọn khóa cùng HLV.
              </p>
              <p className="font-sans text-[12px] text-text-muted/80">
                Nguyễn Cơ Thạch, Thủ Đức, TP.HCM
              </p>
            </div>

            {/* Navigation Column */}
            <div className="flex flex-col items-start gap-2.5">
              <p className="font-sans text-[11px] font-semibold tracking-[0.1em] text-text-muted uppercase">
                Khám phá
              </p>
              <div className="flex flex-col items-start gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate(ROUTES.PUBLIC.CLASSES)}
                  className="cursor-pointer font-sans text-[13px] text-text-secondary transition-colors hover:text-brand-orange"
                >
                  Lớp học đang mở
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate(ROUTES.PUBLIC.PLANS)}
                  className="cursor-pointer font-sans text-[13px] text-text-secondary transition-colors hover:text-brand-orange"
                >
                  Gói thành viên
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate(ROUTES.PUBLIC.COACHES)}
                  className="cursor-pointer font-sans text-[13px] text-text-secondary transition-colors hover:text-brand-orange"
                >
                  Huấn luyện viên
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate(ROUTES.PUBLIC.SUPPORT)}
                  className="cursor-pointer font-sans text-[13px] text-text-secondary transition-colors hover:text-brand-orange"
                >
                  Hỗ trợ
                </button>
              </div>
            </div>

            {/* Opening Hours Column */}
            <div className="flex flex-col gap-2.5">
              <p className="font-sans text-[11px] font-semibold tracking-[0.1em] text-text-muted uppercase">
                Giờ mở cửa
              </p>
              <div data-testid="opening-hours-footer" className="flex flex-col gap-1.5 font-sans text-[13px]">
                {openingNotice ? (
                  <p className="text-text-muted">{openingNotice}</p>
                ) : (
                  openingGroups.map((group) => (
                    <div key={group.days} className="flex items-center justify-between gap-4 max-w-[210px]">
                      <span className="text-text-muted">{group.days}</span>
                      <span className="font-medium tabular-nums text-text-primary">{group.hours}</span>
                    </div>
                  ))
                )}
              </div>
              <p className="font-sans text-[12px] text-text-muted/80">
                Lớp học tự động tránh ngày nghỉ lễ.
              </p>
            </div>

            {/* Contact Column */}
            <div className="flex flex-col gap-2.5">
              <p className="font-sans text-[11px] font-semibold tracking-[0.1em] text-text-muted uppercase">
                Liên hệ
              </p>
              <div className="flex flex-col gap-1.5 font-sans text-[13px]">
                <p className="font-medium tabular-nums text-text-primary">1900 6868</p>
                <p className="text-text-secondary">support@kinetra.vn</p>
                <p className="pt-0.5 text-[12px] text-text-muted/80">
                  Thanh toán VietQR &amp; tiền mặt tại quầy
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-2 border-t border-border-divider pt-6 font-sans text-[12px] text-text-muted sm:flex-row sm:items-center">
            <p>© 2026 Kinetra Sports Center.</p>
            <button
              type="button"
              onClick={() => setPolicyOpen(true)}
              aria-haspopup="dialog"
              className="cursor-pointer self-start text-left text-text-secondary underline-offset-4 transition-colors hover:text-brand-orange hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange sm:self-auto"
            >
              Quy định và chính sách trung tâm
            </button>
          </div>
        </div>
      </footer>
      <CenterPolicyModal open={policyOpen} onClose={() => setPolicyOpen(false)} />
    </div>
  )
}
