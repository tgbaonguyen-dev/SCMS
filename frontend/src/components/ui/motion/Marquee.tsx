import type { ReactNode } from 'react'
import { cn } from '@/utils/cn'

export interface MarqueeProps {
  children: ReactNode
  durationSeconds?: number
  gapRem?: number
  className?: string
}

/**
 * Seamless infinite horizontal marquee (Magic UI pattern).
 * Pauses smoothly on hover and honors prefers-reduced-motion via CSS.
 */
export function Marquee({
  children,
  durationSeconds = 30,
  gapRem = 2.5,
  className,
}: MarqueeProps) {
  const style = {
    '--marquee-duration': `${durationSeconds}s`,
    '--marquee-gap': `${gapRem}rem`,
  } as React.CSSProperties

  return (
    <div
      style={style}
      className={cn(
        'group relative flex w-full overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]',
        className,
      )}
    >
      <div
        className="animate-kinetra-marquee flex shrink-0 items-center"
        style={{ gap: `${gapRem}rem`, paddingRight: `${gapRem}rem` }}
      >
        {children}
      </div>
      <div
        aria-hidden="true"
        className="animate-kinetra-marquee flex shrink-0 items-center"
        style={{ gap: `${gapRem}rem`, paddingRight: `${gapRem}rem` }}
      >
        {children}
      </div>
    </div>
  )
}
