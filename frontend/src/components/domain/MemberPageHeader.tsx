import type { ReactNode } from 'react'
import { Compass } from 'lucide-react'
import { PremiumDivider } from '@/components/ui/PremiumDivider'

export interface MemberPageHeaderProps {
  title: string
  subtitle?: string
  unreadNotifications?: number
  onNotificationsClick?: () => void
  notificationSlot?: ReactNode
  onExploreClassesClick?: () => void
}

/**
 * Clean Top Header for Member Portal screens — unified with Manager / Coach / Receptionist.
 */
export function MemberPageHeader({
  title,
  onExploreClassesClick,
}: MemberPageHeaderProps) {
  return (
    <header className="mb-4 flex w-full flex-col gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-[26px] font-bold leading-tight tracking-[-0.02em] text-text-primary sm:text-[30px]">
          {title}
        </h1>

        {onExploreClassesClick && (
          <button
            type="button"
            onClick={onExploreClassesClick}
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-[6px] border border-white/[0.12] bg-white/[0.04] px-4 py-2 font-sans text-[12px] font-semibold uppercase tracking-[0.04em] text-text-primary transition-colors hover:border-brand-orange/60 hover:bg-brand-orange/10 hover:text-brand-orange"
          >
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            Khám phá lớp mới
          </button>
        )}
      </div>
      <PremiumDivider />
    </header>
  )
}
