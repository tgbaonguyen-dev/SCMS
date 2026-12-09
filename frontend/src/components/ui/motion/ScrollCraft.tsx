import { useRef, useState, type ReactNode } from 'react'
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react'
import { cn } from '@/utils/cn'

/**
 * Hairline scroll progress scrubber pinned below the sticky top navbar.
 */
export function ScrollProgressBar({ className }: { className?: string }) {
  const prefersReduced = useReducedMotion()
  const { scrollYProgress } = useScroll()
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 32,
    restDelta: 0.001,
  })

  if (prefersReduced) return null

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className={cn(
        'pointer-events-none fixed inset-x-0 top-0 z-[60] h-[2px] origin-left bg-gradient-to-r from-[#ff7a00] via-[#ff9d42] to-[#ff7a00] shadow-[0_0_12px_rgba(255,122,0,0.7)]',
        className,
      )}
    />
  )
}

/**
 * Dimensional multi-plane parallax hero:
 * - Plane 1 (bg): photograph zooms & drifts slower
 * - Plane 2 (mid): atmospheric vignette + subtle watermark drifts opposite
 * - Plane 3 (fg): headline & actions rise smoothly as the user scrolls past
 */
export function ParallaxHero({
  imageSrc,
  imageAlt,
  watermark,
  children,
  className,
}: {
  imageSrc: string
  imageAlt: string
  watermark?: string
  children: ReactNode
  className?: string
}) {
  const ref = useRef<HTMLElement | null>(null)
  const prefersReduced = useReducedMotion()
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start start', 'end start'],
  })

  const bgY = useTransform(scrollYProgress, [0, 1], ['0%', '18%'])
  const bgScale = useTransform(scrollYProgress, [0, 1], [1.02, 1.12])
  const watermarkY = useTransform(scrollYProgress, [0, 1], ['0%', '-18%'])
  const fgY = useTransform(scrollYProgress, [0, 1], ['0px', '-36px'])
  const fgOpacity = useTransform(scrollYProgress, [0, 0.85], [1, 0.25])

  return (
    <section
      ref={ref}
      className={cn(
        'relative min-h-[680px] w-full overflow-hidden border-b border-white/[0.08] lg:min-h-[760px]',
        className,
      )}
    >
      {/* Plane 1: Background Photo */}
      <motion.img
        src={imageSrc}
        alt={imageAlt}
        style={prefersReduced ? undefined : { y: bgY, scale: bgScale }}
        className="absolute inset-0 h-full w-full object-cover object-center will-change-transform"
      />

      {/* Plane 2: Athletic Graphite Atmospheric Overlay & Subtle Grid */}
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(95deg, rgba(24,26,30,0.92) 0%, rgba(26,28,33,0.78) 50%, rgba(24,26,30,0.48) 100%), linear-gradient(180deg, rgba(24,26,30,0.48) 0%, rgba(24,26,30,0.12) 35%, rgba(24,26,30,0.94) 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.14]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.12) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />
      {watermark && (
        <motion.span
          aria-hidden="true"
          style={prefersReduced ? undefined : { y: watermarkY }}
          className="pointer-events-none absolute right-[-2%] bottom-[12%] hidden select-none font-display text-[140px] font-bold leading-none tracking-[0.06em] text-white/[0.03] lg:block"
        >
          {watermark}
        </motion.span>
      )}

      {/* Plane 3: Foreground Copy & Actions */}
      <motion.div
        style={prefersReduced ? undefined : { y: fgY, opacity: fgOpacity }}
        className="relative mx-auto flex min-h-[680px] max-w-[1440px] flex-col justify-between px-6 py-14 will-change-transform lg:min-h-[760px] lg:px-[80px] lg:py-[72px]"
      >
        {children}
      </motion.div>
    </section>
  )
}

/**
 * Cinematic full-bleed athletic hero banner for public directory & landing pages
 * (/classes, /plans, /coaches, /support) — matches ClassDetailPage editorial language.
 */
export function AthleticPageHero({
  imageSrc,
  imageAlt,
  imagePosition = 'center 25%',
  title,
  accentSubtitle,
  className,
}: {
  imageSrc: string
  imageAlt: string
  imagePosition?: string
  title: string
  accentSubtitle?: string
  className?: string
}) {
  return (
    <section
      className={cn(
        'relative h-[220px] w-full overflow-hidden border-b border-border-divider bg-[#08080a] sm:h-[240px] lg:h-[260px]',
        className,
      )}
    >
      <img
        src={imageSrc}
        alt={imageAlt}
        style={{ objectPosition: imagePosition }}
        className="absolute inset-0 h-full w-full scale-[1.02] object-cover"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(95deg, rgba(8,8,10,0.93) 0%, rgba(8,8,10,0.74) 52%, rgba(8,8,10,0.42) 100%), linear-gradient(180deg, rgba(8,8,10,0.45) 0%, rgba(8,8,10,0.18) 38%, rgba(8,8,10,0.96) 100%)',
        }}
      />

      <div className="relative mx-auto flex h-full max-w-[1280px] flex-col justify-center px-6 lg:px-[80px]">
        <div className="flex max-w-[760px] flex-col gap-1.5">
          <h1 className="font-display text-[32px] font-bold uppercase leading-[1.12] tracking-[-0.01em] text-white sm:text-[42px] lg:text-[48px]">
            {title}
          </h1>
          {accentSubtitle && (
            <p className="font-display text-[16px] font-bold italic uppercase tracking-[0.04em] text-brand-orange sm:text-[20px]">
              {accentSubtitle}
            </p>
          )}
        </div>
      </div>
    </section>
  )
}

/**
 * Compact parallax header for secondary public pages (/plans, /classes, /coaches).
 */
export function ParallaxPageHeader({
  title,
  subtitle,
  children,
  className,
}: {
  title: string
  subtitle?: string
  children?: ReactNode
  className?: string
}) {
  const ref = useRef<HTMLElement | null>(null)
  const prefersReduced = useReducedMotion()
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start start', 'end start'],
  })
  const glowY = useTransform(scrollYProgress, [0, 1], ['0px', '32px'])

  return (
    <section
      ref={ref}
      className={cn(
        'relative overflow-hidden border-b border-white/[0.08] bg-[#0a0a0c] px-6 py-[52px] lg:px-[80px]',
        className,
      )}
    >
      <motion.div
        aria-hidden="true"
        style={prefersReduced ? undefined : { y: glowY }}
        className="pointer-events-none absolute -top-24 left-1/2 h-[220px] w-[680px] -translate-x-1/2 rounded-full bg-brand-orange/[0.06] blur-[90px]"
      />
      <div className="relative mx-auto flex max-w-[1280px] flex-col gap-[12px]">
        <h1 className="font-display text-[32px] font-bold leading-[1.15] tracking-[-0.02em] text-text-primary sm:text-[42px]">
          {title}
        </h1>
        {subtitle && (
          <p className="max-w-[560px] font-sans text-[15px] leading-[1.6] text-text-secondary">
            {subtitle}
          </p>
        )}
        {children}
      </div>
    </section>
  )
}

export interface ScrollChapterItem {
  id: string
  num: string
  label: string
  title: string
  description: string
  imageSrc: string
  imageAlt: string
  metric?: string
}

/**
 * Sticky split-screen scrollytelling chapter showcase.
 * - Desktop (lg+): sticky framed visual on the left cross-fades & scales as the user scrubs through
 *   the narrative chapters on the right.
 * - Mobile (< lg): clean vertical editorial cards with real photography.
 */
export function StickyChapterShowcase({
  heading,
  chapters,
  footerAction,
}: {
  heading: string
  chapters: readonly ScrollChapterItem[]
  footerAction?: ReactNode
}) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const prefersReduced = useReducedMotion()
  const [activeIndex, setActiveIndex] = useState(0)

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start center', 'end center'],
  })

  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    const idx = Math.min(chapters.length - 1, Math.max(0, Math.floor(latest * chapters.length)))
    setActiveIndex(idx)
  })

  const safeIndex = activeIndex < chapters.length ? activeIndex : 0
  const active = chapters[safeIndex] ?? chapters[0]

  return (
    <section className="border-b border-border-divider bg-[#0a0a0a] px-6 py-[72px] lg:px-[80px]">
      <div className="mx-auto max-w-[1280px]">
        <div className="mb-12 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <h2 className="font-display text-[30px] font-bold uppercase leading-[1.18] text-text-primary sm:text-[38px]">
            {heading}
          </h2>
          {footerAction}
        </div>

        {/* Desktop Sticky Split-Screen Scrollytelling */}
        <div
          ref={containerRef}
          className="hidden lg:grid lg:grid-cols-12 lg:items-start lg:gap-14"
        >
          {/* Left Sticky Clean Editorial Photo */}
          <div className="sticky top-28 col-span-6">
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[4px] border border-border-default bg-[#121212]">
              <AnimatePresence mode="wait">
                <motion.img
                  key={active.id}
                  src={active.imageSrc}
                  alt={active.imageAlt}
                  initial={prefersReduced ? false : { opacity: 0, scale: 1.03 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={prefersReduced ? undefined : { opacity: 0, scale: 0.99 }}
                  transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                  className="h-full w-full object-cover"
                />
              </AnimatePresence>
            </div>
          </div>

          {/* Right Scrolling Narrative Track */}
          <div className="col-span-6 flex flex-col">
            {chapters.map((ch, idx) => {
              const isActive = idx === safeIndex
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  onMouseEnter={() => setActiveIndex(idx)}
                  className={cn(
                    'flex min-h-[30vh] cursor-pointer flex-col justify-center border-l-2 py-8 pl-8 text-left transition-all duration-300',
                    isActive
                      ? 'border-brand-orange opacity-100'
                      : 'border-border-divider opacity-40 hover:opacity-75',
                  )}
                >
                  <div className="flex items-center gap-3">
                    <span className="font-display text-[14px] font-bold tabular-nums text-brand-orange">
                      {ch.num}
                    </span>
                    <span className="font-sans text-[12px] font-semibold tracking-[0.06em] text-text-muted uppercase">
                      {ch.label}
                    </span>
                  </div>
                  <h3 className="mt-2.5 font-display text-[24px] font-bold leading-[1.25] text-text-primary">
                    {ch.title}
                  </h3>
                  <p className="mt-2.5 max-w-[440px] font-sans text-[14.5px] leading-[1.65] text-text-secondary">
                    {ch.description}
                  </p>
                </button>
              )
            })}
          </div>
        </div>

        {/* Mobile Clean Stack */}
        <div className="grid grid-cols-1 gap-6 lg:hidden">
          {chapters.map((ch) => (
            <article
              key={ch.id}
              className="overflow-hidden rounded-[4px] border border-border-default bg-[#121212]"
            >
              <div className="aspect-[16/9] w-full overflow-hidden bg-[#080808]">
                <img src={ch.imageSrc} alt={ch.imageAlt} className="h-full w-full object-cover" />
              </div>
              <div className="flex flex-col gap-2 p-5">
                <span className="font-sans text-[11px] font-semibold tabular-nums text-brand-orange">
                  {ch.num} · {ch.label}
                </span>
                <h3 className="font-display text-[20px] font-bold text-text-primary">{ch.title}</h3>
                <p className="font-sans text-[14px] leading-[1.6] text-text-secondary">
                  {ch.description}
                </p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
