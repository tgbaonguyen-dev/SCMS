import { useEffect, useRef } from 'react'
import kinetraBoltIcon from '@/assets/icons/kinetra-bolt.svg'
import errorPattern from '@/assets/images/error-pattern-bg.png'
import { StatusDot, type StatusDotTone } from '@/components/domain/StatusDot'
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
    tone: 'warning',
  },
  404: {
    title: 'Không tìm thấy trang',
    description:
      'Đường dẫn bạn truy cập không tồn tại hoặc đã thay đổi. Vui lòng kiểm tra lại địa chỉ.',
    color: 'text-brand-orange',
    tone: 'orange',
  },
  500: {
    title: 'Sự cố hệ thống tạm thời',
    description: 'Đã xảy ra lỗi khi mở trang. Vui lòng thử tải lại hoặc quay về trang chính.',
    color: 'text-status-danger',
    tone: 'danger',
  },
} satisfies Record<
  ErrorStatus,
  { title: string; description: string; color: string; tone: StatusDotTone }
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
  useEffect(() => {
    document.title = `Kinetra — ${message.title} | SCMS`
    title.current?.focus()
  }, [message.title])

  return (
    <main className="relative grid min-h-screen place-items-center overflow-hidden bg-bg-sidebar px-5 py-10 text-text-primary sm:px-12">
      <img
        src={errorPattern}
        alt=""
        className="pointer-events-none absolute inset-0 size-full object-cover opacity-[0.18]"
      />
      <div className="relative flex w-full max-w-[680px] flex-col gap-6">
        <a
          href={resolvedHome}
          onClick={(event) => {
            event.preventDefault()
            onNavigate(resolvedHome)
          }}
          className="flex items-center gap-[8px] self-end"
        >
          <img src={kinetraBoltIcon} alt="" width={20} height={20} className="block shrink-0" />
          <span className="font-display text-[22px] font-bold leading-[1.25] text-text-primary">
            Kinetra
          </span>
        </a>
        <section className="flex min-w-0 flex-col items-start gap-[18px] rounded border border-white/10 bg-[#14171dc7] px-6 py-12 backdrop-blur-[8px] sm:min-h-[440px] sm:justify-center sm:px-9">
          <StatusDot
            label={`MÃ LỖI ${status}`}
            tone={message.tone}
            textClassName="text-xs text-text-secondary"
          />
          <p
            aria-hidden="true"
            className={`font-display text-[56px] font-bold leading-[1.22] sm:text-[72px] ${message.color}`}
          >
            {status}
          </p>
          <h1
            ref={title}
            tabIndex={-1}
            className="font-display text-2xl font-bold uppercase focus:outline-none"
          >
            {message.title}
          </h1>
          <p className="max-w-[440px] text-sm leading-relaxed text-text-secondary">
            {message.description}
          </p>
          <div className="mt-2 flex flex-wrap gap-3">
            <Button variant="primary" onClick={onRetry ?? (() => onNavigate(resolvedHome))}>
              {onRetry
                ? 'TẢI LẠI TRANG'
                : session
                  ? 'QUAY VỀ CỔNG CỦA BẠN'
                  : status === 404
                    ? 'VỀ TRANG CHỦ'
                    : 'QUAY VỀ TRANG CHÍNH'}
            </Button>
            <Button variant="secondary" onClick={() => onNavigate(ROUTES.PUBLIC.SUPPORT)}>
              LIÊN HỆ HỖ TRỢ
            </Button>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={() => onNavigate(resolvedHome)}
              className="text-sm text-text-secondary underline"
            >
              {session ? 'Quay về cổng của bạn' : 'Quay về trang chính'}
            </button>
          )}
        </section>
      </div>
    </main>
  )
}
