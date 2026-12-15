import { useEffect, useRef } from 'react'
import { ArrowLeft, LifeBuoy, RotateCw } from 'lucide-react'
import kinetraBoltIcon from '@/assets/icons/kinetra-bolt.svg'
import errorPattern from '@/assets/images/error-pattern-bg.png'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/config/routes'
import { USER_ROLE, type UserRole } from '@/features/auth/types/auth.types'
import { useAuth } from '@/hooks/useAuth'

export type ErrorStatus = 403 | 404 | 500

const messages = {
  403: {
    title: 'Không có quyền truy cập',
    description: 'Tài khoản của bạn không được cấp quyền mở trang hoặc xem dữ liệu này.',
    color: 'text-status-warning',
    accentBar: 'bg-status-warning',
  },
  404: {
    title: 'Không tìm thấy trang',
    description:
      'Đường dẫn bạn truy cập không tồn tại hoặc đã thay đổi. Vui lòng kiểm tra lại địa chỉ.',
    color: 'text-brand-orange',
    accentBar: 'bg-brand-orange',
  },
  500: {
    title: 'Sự cố hệ thống tạm thời',
    description: 'Đã xảy ra lỗi khi mở trang. Vui lòng thử tải lại hoặc quay về trang chính.',
    color: 'text-status-danger',
    accentBar: 'bg-status-danger',
  },
} satisfies Record<
  ErrorStatus,
  { title: string; description: string; color: string; accentBar: string }
>

function getPortalHomeByRole(role?: UserRole): string {
  switch (role) {
    case USER_ROLE.Manager:
      return ROUTES.MANAGER.HOME
    case USER_ROLE.Receptionist:
      return ROUTES.RECEPTION.HOME
    case USER_ROLE.Coach:
      return ROUTES.COACH.HOME
    case USER_ROLE.Member:
      return ROUTES.MEMBER.HOME
    default:
      return ROUTES.PUBLIC.HOME
  }
}

interface ErrorPageProps {
  status: ErrorStatus
  onNavigate: (path: string) => void
  home?: string
  onRetry?: () => void
}

export function ErrorPage({ status, onNavigate, home, onRetry }: ErrorPageProps) {
  const { session } = useAuth()
  const resolvedHome = home ?? getPortalHomeByRole(session?.user.role)
  const message = messages[status]
  const title = useRef<HTMLHeadingElement>(null)
  const homeLabel = session
    ? 'QUAY VỀ CỔNG CỦA BẠN'
    : status === 404
      ? 'VỀ TRANG CHỦ'
      : 'QUAY VỀ TRANG CHÍNH'

  useEffect(() => {
    document.title = `Kinetra — ${message.title} | SCMS`
    title.current?.focus()
  }, [message.title])

  return (
    <main className="relative grid min-h-screen place-items-center overflow-hidden bg-bg-canvas px-5 py-10 text-text-primary sm:px-8">
      <img
        src={errorPattern}
        alt=""
        className="pointer-events-none absolute inset-0 size-full object-cover opacity-[0.14]"
      />

      <section className="relative w-full max-w-[560px] overflow-hidden rounded-[4px] border border-border-default bg-[#0e0e10]/95 shadow-[0_24px_64px_rgba(0,0,0,0.65)] backdrop-blur-[10px]">
        <div aria-hidden="true" className={`h-[3px] w-full ${message.accentBar}`} />

        {/* Header bar */}
        <div className="flex items-center justify-between border-b border-border-divider px-6 py-4 sm:px-8">
          <a
            href={resolvedHome}
            onClick={(event) => {
              event.preventDefault()
              onNavigate(resolvedHome)
            }}
            className="inline-flex items-center gap-2 transition-opacity hover:opacity-85"
          >
            <img src={kinetraBoltIcon} alt="" width={18} height={18} className="block shrink-0" />
            <span className="font-display text-[19px] font-bold leading-none text-text-primary">
              Kinetra
            </span>
          </a>
          {onRetry && (
            <button
              type="button"
              onClick={() => onNavigate(ROUTES.PUBLIC.SUPPORT)}
              className="inline-flex cursor-pointer items-center gap-1.5 font-sans text-[12px] font-medium text-text-muted transition-colors hover:text-text-primary"
            >
              <LifeBuoy aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Hỗ trợ</span>
            </button>
          )}
        </div>

        {/* Core error content */}
        <div className="flex flex-col items-center px-6 py-10 text-center sm:px-10 sm:py-12">
          <p
            data-testid={`error-status-${status}`}
            aria-hidden="true"
            className={`font-display text-[72px] font-bold leading-none tracking-[-0.02em] tabular-nums sm:text-[88px] ${message.color}`}
          >
            {status}
          </p>

          <h1
            ref={title}
            tabIndex={-1}
            className="mt-4 font-display text-[22px] font-bold uppercase leading-[1.25] text-text-primary focus:outline-none sm:text-[26px]"
          >
            {message.title}
          </h1>

          <p className="mt-2.5 max-w-[400px] font-sans text-[14px] leading-[1.6] text-text-secondary">
            {message.description}
          </p>

          <div className="mt-8 flex w-full flex-wrap items-center justify-center gap-3">
            {onRetry ? (
              <>
                <Button variant="primary" onClick={onRetry}>
                  <RotateCw aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>TẢI LẠI TRANG</span>
                </Button>
                <Button variant="secondary" onClick={() => onNavigate(resolvedHome)}>
                  <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>{homeLabel}</span>
                </Button>
              </>
            ) : (
              <>
                <Button variant="primary" onClick={() => onNavigate(resolvedHome)}>
                  <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>{homeLabel}</span>
                </Button>
                <Button variant="secondary" onClick={() => onNavigate(ROUTES.PUBLIC.SUPPORT)}>
                  <LifeBuoy aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>LIÊN HỆ HỖ TRỢ</span>
                </Button>
              </>
            )}
          </div>
        </div>
      </section>
    </main>
  )
}
