import type { ReactNode } from 'react'
import { motion } from 'motion/react'
import { cn } from '@/utils/cn'

export interface ScrollRevealProps {
  children: ReactNode
  delay?: number
  y?: number
  className?: string
}

/**
 * Restrained scroll-triggered entrance (once: true, fast ease-out).
 */
export function ScrollReveal({
  children,
  delay = 0,
  y = 18,
  className,
}: ScrollRevealProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.42, delay, ease: [0.22, 1, 0.36, 1] }}
      className={cn(className)}
    >
      {children}
    </motion.div>
  )
}

export function DotPattern({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('pointer-events-none absolute inset-0', className)}
      style={{
        backgroundImage: 'radial-gradient(rgba(255, 255, 255, 0.09) 1px, transparent 1px)',
        backgroundSize: '24px 24px',
        maskImage: 'radial-gradient(ellipse 75% 70% at 50% 40%, black 35%, transparent 100%)',
      }}
    />
  )
}
