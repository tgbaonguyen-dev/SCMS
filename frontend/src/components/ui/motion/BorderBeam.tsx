import type { CSSProperties } from 'react'
import { cn } from '@/utils/cn'

export interface BorderBeamProps {
  durationSeconds?: number
  colorFrom?: string
  colorTo?: string
  className?: string
}

/**
 * Magic UI inspired animated traveling border light beam.
 * Uses CSS mask-composite so only the 1.5px border edge glows while the card interior stays crisp.
 */
export function BorderBeam({
  durationSeconds = 6,
  colorFrom = '#ff7a00',
  colorTo = '#ffb366',
  className,
}: BorderBeamProps) {
  const style = {
    '--beam-duration': `${durationSeconds}s`,
    padding: '1.5px',
    WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
    WebkitMaskComposite: 'xor',
    maskComposite: 'exclude',
  } as CSSProperties

  return (
    <div
      aria-hidden="true"
      style={style}
      className={cn(
        'pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]',
        className,
      )}
    >
      <div
        className="animate-kinetra-beam absolute left-1/2 top-1/2 aspect-square w-[220%] -translate-x-1/2 -translate-y-1/2"
        style={{
          background: `conic-gradient(from 0deg, transparent 0deg, transparent 270deg, ${colorFrom} 320deg, ${colorTo} 348deg, transparent 360deg)`,
        }}
      />
    </div>
  )
}
