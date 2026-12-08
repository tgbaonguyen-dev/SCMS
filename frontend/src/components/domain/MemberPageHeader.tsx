import type { ReactNode } from 'react'

export interface MemberPageHeaderProps {
  title: string
  subtitle: string
  unreadNotifications?: number
  onNotificationsClick?: () => void
  notificationSlot?: ReactNode
  onExploreClassesClick?: () => void
}

/**
 * Shared Top Header for Member Portal screens (Figma M01, M04, M05, M06, M07, M11, M12, X01).
 */
export function MemberPageHeader({
  title,
  subtitle,
  unreadNotifications = 0,
  onNotificationsClick,
  notificationSlot,
  onExploreClassesClick,
}: MemberPageHeaderProps) {
  return (
    <header className="flex w-full flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col items-start gap-[4px]">
        <h1 className="font-display text-[30px] font-bold uppercase leading-[1.2] text-text-primary sm:text-[40px]">
          {title}
        </h1>
        <p className="font-sans text-[14px] font-normal leading-[1.55] text-text-secondary">
          {subtitle}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-[12px]">
        {notificationSlot ?? (
          <button
            type="button"
            onClick={onNotificationsClick}
            className="inline-flex cursor-pointer items-center gap-[6px] rounded-[4px] border border-border-subtle bg-[#151413] px-[14px] py-[8px] font-sans text-[13px] font-medium leading-[1.5] text-text-primary transition-colors hover:border-border-strong"
          >
            <span aria-hidden="true" className="h-[6px] w-[6px] rounded-full bg-brand-orange" />
            <span>Thông báo ({unreadNotifications})</span>
          </button>
        )}

        <button
          type="button"
          onClick={onExploreClassesClick}
          className="inline-flex cursor-pointer items-center justify-center rounded-[3px] border border-[rgba(255,255,255,0.3)] bg-[rgba(255,255,255,0.05)] px-[24px] py-[12px] font-sans text-[12px] font-semibold uppercase leading-[1.25] tracking-[0.36px] text-text-primary transition-colors hover:border-brand-orange hover:text-brand-orange"
        >
          KHÁM PHÁ LỚP MỚI
        </button>
      </div>
    </header>
  )
}
