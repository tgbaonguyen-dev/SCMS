import type { ReactNode } from 'react'
import kinetraBoltIcon from '@/assets/icons/kinetra-bolt.svg'
import authPatternBg from '@/assets/images/auth-pattern-bg.png'

export interface AuthCardLayoutProps {
  topRightLabel?: string
  onTopRightClick?: () => void
  topRightStaticText?: string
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
  children,
}: AuthCardLayoutProps) {
  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-bg-sidebar px-4 py-10 sm:px-6 sm:py-[64px]">
      {/* Subtle textured backdrop matching Figma opacity-18 */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-bg-sidebar" />
        <img
          src={authPatternBg}
          alt=""
          className="h-full w-full object-cover opacity-[0.18]"
        />
      </div>

      {/* Centered Glass Auth Card */}
      <main className="relative z-10 flex w-full max-w-[540px] flex-col items-start gap-[22px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(19,22,28,0.78)] px-6 py-8 backdrop-blur-[8px] sm:px-[44px] sm:py-[40px]">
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
              className="cursor-pointer font-sans text-[13px] font-medium leading-[1.5] text-text-muted transition-colors hover:text-text-primary"
            >
              {topRightLabel}
            </button>
          ) : topRightStaticText ? (
            <span className="font-sans text-[12px] font-medium leading-[1.45] text-text-muted">
              {topRightStaticText}
            </span>
          ) : null}
        </header>

        <div className="flex w-full flex-col items-start gap-[22px]">{children}</div>
      </main>
    </div>
  )
}
