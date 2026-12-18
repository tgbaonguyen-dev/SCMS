import { Button } from '@/components/ui/Button'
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
        <h1 className="font-sans text-[26px] font-bold leading-tight tracking-[-0.02em] text-text-primary sm:text-[30px]">
          {title}
        </h1>

        {onExploreClassesClick && (
          <Button variant="secondary" onClick={onExploreClassesClick}>
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            Khám phá lớp mới
          </Button>
        )}
      </div>
      <PremiumDivider />
    </header>
  )
}
