import { useEffect, useState, type ReactNode } from 'react'
import boltIcon from '@/assets/icons/kinetra-bolt.svg'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/config/routes'
import { USER_ROLE } from '@/features/auth/types/auth.types'
import {
  getPublicOpeningHoursApi,
  MOCK_OPENING_HOURS,
  type PublicOpeningHourItem,
} from '@/features/catalog/api/publicApi'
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

function summarizeOpeningHours(hours: PublicOpeningHourItem[]): {
  weekdayText: string
  weekendText: string
} {
  const weekday = hours.find((h) => h.dayOfWeek >= 1 && h.dayOfWeek <= 5 && !h.isClosed)
  const weekend = hours.find((h) => h.dayOfWeek >= 6 && !h.isClosed)
  return {
    weekdayText: weekday ? `${weekday.openTime} – ${weekday.closeTime}` : 'Nghỉ',
    weekendText: weekend ? `${weekend.openTime} – ${weekend.closeTime}` : 'Nghỉ',
  }
}

/**
 * Shared Public Layout matching Figma 02 · Landing Page & 03 · Website Screens:
 * - TopAnnouncementBar with dynamic opening hours
 * - Responsive PillNavbar with hamburger menu for Mobile (390px) & Tablet (768px)
 * - Footer with dynamic opening hours
 */
export function PublicLayout({ activeNav, onNavigate, children }: PublicLayoutProps) {
  const { session, isAuthenticated } = useAuth()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [openingHours, setOpeningHours] = useState<PublicOpeningHourItem[]>(
    () => cachedOpeningHours ?? MOCK_OPENING_HOURS,
  )

  useEffect(() => {
    if (cachedOpeningHours) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void getPublicOpeningHoursApi(controller.signal)
        .then((hours) => {
          if (!controller.signal.aborted && hours.length > 0) {
            cachedOpeningHours = hours
            setOpeningHours(hours)
          }
        })
        .catch(() => {
          // keep fallback hours if API unreachable
        })
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [])

  const { weekdayText, weekendText } = summarizeOpeningHours(openingHours)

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
        <span className="hidden md:inline">
          GIỜ MỞ CỬA: &nbsp;THỨ 2 – THỨ 6 [ {weekdayText} ] &nbsp;/&nbsp; THỨ 7 – CHỦ NHẬT [{' '}
          {weekendText} ]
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
                  className={`cursor-pointer whitespace-nowrap py-1 font-sans text-[12px] font-semibold tracking-[0.36px] uppercase transition-colors ${
                    isActive ? 'text-brand-orange' : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {item.label}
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
      <footer className="border-t border-border-divider bg-[#050505] px-6 pt-[64px] pb-[40px] lg:px-[80px]">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-[36px]">
          <div className="grid grid-cols-1 gap-[32px] sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex flex-col gap-[12px]">
              <div className="flex items-center gap-[8px]">
                <img src={boltIcon} alt="" width={18} height={18} className="shrink-0" />
                <p className="font-display text-[22px] font-bold leading-[1.25] text-text-primary">
                  Kinetra
                </p>
              </div>
              <p className="max-w-[340px] font-sans text-[14px] leading-[1.55] text-text-muted">
                Trung tâm thể thao đa môn chuẩn đề cương. Tự tập với gói thành viên theo thời hạn
                hoặc học lớp trọn khóa cùng đội ngũ Coach.
              </p>
            </div>

            <div className="flex flex-col gap-[8px]">
              <p className="font-sans text-[12px] font-semibold tracking-[0.48px] text-text-primary uppercase">
                GIỜ MỞ CỬA
              </p>
              <p className="font-sans text-[14px] leading-[1.55] text-text-secondary">
                Thứ 2 – Thứ 6: {weekdayText}
              </p>
              <p className="font-sans text-[14px] leading-[1.55] text-text-secondary">
                Thứ 7 – Chủ nhật: {weekendText}
              </p>
              <p className="font-sans text-[13px] font-medium text-text-muted">
                Nguyễn Cơ Thạch, Thủ Đức, TP.HCM
              </p>
            </div>

            <div className="flex flex-col items-start gap-[8px]">
              <p className="font-sans text-[12px] font-semibold tracking-[0.48px] text-text-primary uppercase">
                KHÁM PHÁ
              </p>
              <button
                type="button"
                onClick={() => onNavigate(ROUTES.PUBLIC.CLASSES)}
                className="cursor-pointer font-sans text-[14px] text-text-secondary transition-colors hover:text-brand-orange"
              >
                Danh sách lớp đang mở
              </button>
              <button
                type="button"
                onClick={() => onNavigate(ROUTES.PUBLIC.PLANS)}
                className="cursor-pointer font-sans text-[14px] text-text-secondary transition-colors hover:text-brand-orange"
              >
                Gói thành viên 30/90/180 ngày
              </button>
              <button
                type="button"
                onClick={() => onNavigate(ROUTES.PUBLIC.COACHES)}
                className="cursor-pointer font-sans text-[14px] text-text-secondary transition-colors hover:text-brand-orange"
              >
                Đội ngũ Huấn luyện viên
              </button>
              <button
                type="button"
                onClick={() => onNavigate(ROUTES.PUBLIC.SUPPORT)}
                className="cursor-pointer font-sans text-[14px] text-text-secondary transition-colors hover:text-brand-orange"
              >
                Gửi phiếu hỗ trợ
              </button>
            </div>

            <div className="flex flex-col gap-[8px]">
              <p className="font-sans text-[12px] font-semibold tracking-[0.48px] text-text-primary uppercase">
                THANH TOÁN &amp; HỖ TRỢ
              </p>
              <p className="font-sans text-[14px] leading-[1.55] text-text-secondary">
                VietQR tự động xác nhận qua webhook
              </p>
              <p className="font-sans text-[14px] leading-[1.55] text-text-secondary">
                Tiền mặt &amp; xuất biên nhận nội bộ tại quầy
              </p>
              <p className="font-sans text-[13px] font-medium text-text-muted">
                Hotline: 1900 6868 · support@kinetra.vn
              </p>
            </div>
          </div>

          <div className="h-px w-full bg-border-divider" />

          <div className="flex flex-col justify-between gap-2 font-sans text-[13px] font-medium text-text-muted sm:flex-row">
            <p>© 2026 Kinetra Sports Center. Hệ thống Quản lý Trung tâm Thể thao.</p>
            <p>Chính sách hủy lớp · Điều khoản gói 180 ngày · Quyền riêng tư AI</p>
          </div>
        </div>
      </footer>
    </div>
  )
}
