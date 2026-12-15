import type { ReactNode } from 'react'
import { motion } from 'motion/react'
import kinetraBoltIcon from '@/assets/icons/kinetra-bolt.svg'
import { PortalBackdrop } from '@/components/ui/PortalBackdrop'

export interface AuthCardLayoutProps {
  topRightLabel?: string
  onTopRightClick?: () => void
  topRightStaticText?: string
  wide?: boolean
  children: ReactNode
}

/**
 * Centered Glass Card Layout matching Figma A02 (31:208/241/280), A03 (31:312),
 * A04 (31:405), A05 (29:313), and UI States (79:104 & 79:133).
 */
export function AuthCardLayout({
  topRightLabel,
  onTopRightClick,
  topRightStaticText,
  wide,
  children,
}: AuthCardLayoutProps) {
  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-[#070708] px-4 py-10 sm:px-6 sm:py-[64px]">
      <PortalBackdrop variant="auth" />

      {/* Centered Glass Auth Card */}
      <motion.main
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28 }}
        className={`relative z-10 flex w-full ${wide ? 'max-w-[960px]' : 'max-w-[540px]'} flex-col items-start gap-[22px] rounded-[6px] border border-white/[0.1] bg-[rgba(14,15,19,0.84)] px-6 py-8 shadow-[0_24px_64px_-24px_rgba(0,0,0,0.85)] backdrop-blur-[12px] sm:px-[44px] sm:py-[40px]`}
      >
        <header className="flex w-full items-center justify-between gap-4">
          <div className="flex items-center gap-[8px]">
            <img
              src={kinetraBoltIcon}
              alt=""
              width={20}
              height={20}
              className="block shrink-0"
            />
            <span className="font-display text-[22px] font-bold leading-[1.25] text-text-primary">
              Kinetra
            </span>
          </div>

          {topRightLabel && onTopRightClick ? (
            <button
              type="button"
              onClick={onTopRightClick}
              className="shrink-0 cursor-pointer whitespace-nowrap font-sans text-[13px] font-medium leading-[1.5] text-text-muted transition-colors hover:text-text-primary"
            >
              {topRightLabel}
            </button>
          ) : topRightStaticText ? (
            <span className="shrink-0 whitespace-nowrap font-sans text-[12px] font-medium leading-[1.45] text-text-muted">
              {topRightStaticText}
            </span>
          ) : null}
        </header>

        <div className="flex w-full flex-col items-start gap-[22px]">{children}</div>
      </motion.main>
    </div>
  )
}
