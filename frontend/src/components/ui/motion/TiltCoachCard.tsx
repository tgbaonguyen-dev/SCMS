import { useRef, type MouseEvent, type ReactNode } from 'react'
import { motion, useMotionTemplate, useMotionValue, useSpring } from 'motion/react'
import { cn } from '@/utils/cn'

export interface TiltCoachCardProps {
  children: ReactNode
  onClick?: () => void
  className?: string
}

/**
 * Interactive 3D perspective tilt profile card (Aceternity / RareUI inspired).
 * Uses GPU springs with restrained max rotation (±4.5deg) and subtle sheen on pointer hover.
 */
export function TiltCoachCard({ children, onClick, className }: TiltCoachCardProps) {
  const ref = useRef<HTMLElement | null>(null)
  const rawX = useMotionValue(0)
  const rawY = useMotionValue(0)
  const mouseX = useMotionValue(50)
  const mouseY = useMotionValue(50)

  const rotateX = useSpring(rawX, { stiffness: 260, damping: 24 })
  const rotateY = useSpring(rawY, { stiffness: 260, damping: 24 })
  const sheen = useMotionTemplate`radial-gradient(320px circle at ${mouseX}% ${mouseY}%, rgba(255, 122, 0, 0.18), transparent 65%)`

  const handleMouseMove = (event: MouseEvent<HTMLElement>) => {
    const el = ref.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const px = (event.clientX - rect.left) / rect.width
    const py = (event.clientY - rect.top) / rect.height
    rawX.set((0.5 - py) * 7)
    rawY.set((px - 0.5) * 7)
    mouseX.set(px * 100)
    mouseY.set(py * 100)
  }

  const handleMouseLeave = () => {
    rawX.set(0)
    rawY.set(0)
  }

  return (
    <motion.article
      ref={ref}
      onClick={onClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        rotateX,
        rotateY,
        transformPerspective: 900,
        transformStyle: 'preserve-3d',
      }}
      whileTap={{ scale: 0.99 }}
      className={cn(
        'group relative cursor-pointer overflow-hidden rounded-[4px] border border-border-strong bg-[#111] transition-colors hover:border-brand-orange/70',
        className,
      )}
    >
      {children}
      <motion.div
        aria-hidden="true"
        style={{ background: sheen }}
        className="pointer-events-none absolute inset-0 z-10 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
      />
    </motion.article>
  )
}
