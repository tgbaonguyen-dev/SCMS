import { useState, type MouseEvent, type ReactNode } from 'react'
import { cn } from '@/utils/cn'

export interface SpotlightCardProps {
  children: ReactNode
  className?: string
  spotlightColor?: string
}

/**
 * Mouse-tracking subtle spotlight card (Aceternity / Magic UI pattern) tuned for Kinetra dark surfaces.
 */
export function SpotlightCard({
  children,
  className,
  spotlightColor = 'rgba(255, 122, 0, 0.14)',
}: SpotlightCardProps) {
  const [coords, setCoords] = useState<{ x: number; y: number } | null>(null)

  const handleMouseMove = (event: MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    setCoords({
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    })
  }

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setCoords(null)}
      className={cn('relative overflow-hidden', className)}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px transition-opacity duration-300"
        style={{
          opacity: coords ? 1 : 0,
          background: coords
            ? `radial-gradient(360px circle at ${coords.x}px ${coords.y}px, ${spotlightColor}, transparent 68%)`
            : undefined,
        }}
      />
      <div className="relative z-10 flex h-full flex-col justify-between">{children}</div>
    </div>
  )
}
