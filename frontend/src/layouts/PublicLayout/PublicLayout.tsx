import type { ReactNode } from 'react'
import boltIcon from '@/assets/icons/kinetra-bolt.svg'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/config/routes'
import { USER_ROLE } from '@/features/auth/types/auth.types'
import { useAuth } from '@/hooks/useAuth'

export type PublicNavKey = 'home' | 'classes' | 'plans' | 'coaches' | 'support'

export interface PublicLayoutProps {
  activeNav: PublicNavKey
  onNavigate: (path: string, state?: Record<string, string>) => void
  children: ReactNode
}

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

/**
 * Shared Public Layout matching Figma 02 · Landing Page & 03 · Website Screens:
 * - TopAnnouncementBar (1:62)
 * - PillNavbar (1:65)
 * - Footer (1:87)
 */
export function PublicLayout({ activeNav, onNavigate, children }: PublicLayoutProps) {
  const { session, isAuthenticated } = useAuth()

  const navItems: Array<{ id: PublicNavKey; label: string; path: string }> = [
    { id: 'home', label: 'TRANG CHỦ', path: ROUTES.PUBLIC.HOME },
    { id: 'classes', label: 'LỚP HỌC', path: ROUTES.PUBLIC.CLASSES },
    { id: 'plans', label: 'GÓI THÀNH VIÊN', path: ROUTES.PUBLIC.PLANS },
    { id: 'coaches', label: 'HUẤN LUYỆN VIÊN', path: ROUTES.PUBLIC.COACHES },
    { id: 'support', label: 'HỖ TRỢ', path: ROUTES.PUBLIC.SUPPORT },
  ]

  return (
    <div className="flex min-h-screen flex-col bg-bg-canvas text-text-primary">
      {/* TopAnnouncementBar (Figma 1:62) */}
      <div className="flex min-h-[36px] flex-wrap items-center justify-between gap-2 bg-brand-orange px-6 py-1.5 font-sans text-[11px] font-semibold tracking-[0.36px] text-text-inverse uppercase lg:px-[80px] lg:text-[12px]">
        <span>SUPPORT@KINETRA.VN &nbsp;/&nbsp; 1900 6868</span>
        <span className="hidden sm:inline">
          GIỜ MỞ CỬA: &nbsp;THỨ 2 – THỨ 6 [ 05:30 – 22:00 ] &nbsp;/&nbsp; THỨ 7 – CHỦ NHẬT [ 06:00 –
          21:00 ]
        </span>
      </div>

      {/* PillNavbar (Figma 3:202) */}
      <header className="sticky top-0 z-30 flex h-[76px] items-center justify-between border-b border-border-divider/80 bg-[#080808]/90 px-6 backdrop-blur-[10px] lg:h-[80px] lg:px-[80px]">
        <button
          type="button"
          onClick={() => onNavigate(ROUTES.PUBLIC.HOME)}
          className="flex cursor-pointer items-center gap-[8px]"
        >
          <img src={boltIcon} alt="" width={20} height={20} className="shrink-0" />
          <span className="font-display text-[22px] font-bold leading-[1.25] text-text-primary">
            Kinetra
          </span>
        </button>

        <nav aria-label="Điều hướng công khai" className="hidden items-center gap-[28px] md:flex">
          {navItems.map((item) => {
            const isActive = activeNav === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.path)}
                className={`cursor-pointer py-1 font-sans text-[12px] font-semibold tracking-[0.36px] uppercase transition-colors ${
                  isActive ? 'text-brand-orange' : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                {item.label}
              </button>
            )
          })}
        </nav>

        <div className="flex items-center gap-[14px]">
          {isAuthenticated && session ? (
            <>
              <span className="hidden font-sans text-[12px] font-medium text-text-secondary sm:inline">
                {session.user.fullName}
              </span>
              <Button
                type="button"
                variant="primary"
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
                className="cursor-pointer px-2 py-2 font-sans text-[12px] font-semibold tracking-[0.36px] text-text-primary uppercase transition-colors hover:text-brand-orange"
              >
                ĐĂNG NHẬP
              </button>
              <Button
                type="button"
                variant="primary"
                onClick={() => onNavigate(ROUTES.AUTH.REGISTER)}
              >
                ĐĂNG KÝ NGAY
              </Button>
            </>
          )}
        </div>
      </header>

      {/* Mobile Nav Strip */}
      <div className="flex items-center gap-4 overflow-x-auto border-b border-border-divider bg-[#0a0a0a] px-6 py-2.5 md:hidden">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(item.path)}
            className={`shrink-0 font-sans text-[11px] font-semibold tracking-[0.36px] uppercase ${
              activeNav === item.id ? 'text-brand-orange' : 'text-text-secondary'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Footer (Figma 1:87) */}
      <footer className="border-t border-border-divider bg-[#050505] px-6 pt-[64px] pb-[40px] lg:px-[80px]">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-[36px]">
          <div className="grid grid-cols-1 gap-[32px] sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex flex-col gap-[12px]">
              <p className="font-display text-[22px] font-bold leading-[1.25] text-brand-orange">
                Kinetra
              </p>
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
                Thứ 2 – Thứ 6: 05:30 – 22:00
              </p>
              <p className="font-sans text-[14px] leading-[1.55] text-text-secondary">
                Thứ 7 – Chủ nhật: 06:00 – 21:00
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
