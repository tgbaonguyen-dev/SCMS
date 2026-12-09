import type { ReactNode } from 'react'
import { motion } from 'motion/react'
import kinetraBoltIcon from '@/assets/icons/kinetra-bolt.svg'
import { PortalBackdrop } from '@/components/ui/PortalBackdrop'

export interface AuthSplitLayoutProps {
  visualImage: string
  visualHeading: string
  visualDescription: string
  topActionLabel?: string
  onTopAction?: () => void
  footerNote?: ReactNode
  children: ReactNode
}

/**
 * Shared split-screen layout for Auth flows (A01–A05).
 * Mirrors Figma "Đăng nhập — Desktop 1440" (node 25:234):
 * - Left 50% (desktop): full-bleed gym photograph + dark gradient scrim + bottom-left caption
 * - Right 50% (100% on mobile): architectural obsidian backdrop with Brand header, centered form, bottom footnote
 */
export function AuthSplitLayout({
  visualImage,
  visualHeading,
  visualDescription,
  topActionLabel = 'Quay lại Trang chủ',
  onTopAction,
  footerNote,
  children,
}: AuthSplitLayoutProps) {
  return (
    <div className="relative flex min-h-screen w-full bg-[#070708] text-text-primary">
      <PortalBackdrop variant="auth" />

      {/* Left Visual Panel (hidden below lg to keep mobile clean & usable from 360px per NFR-9) */}
      <aside
        aria-hidden="true"
        className="relative z-10 hidden min-h-screen w-1/2 flex-col justify-end overflow-hidden border-r border-white/[0.06] bg-bg-canvas lg:flex"
      >
        <img
          src={visualImage}
          alt=""
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[rgba(8,8,8,0.45)] via-[rgba(8,8,8,0.72)] via-[65%] to-[rgba(8,8,8,0.96)]" />

        <div className="relative z-10 flex flex-col items-start gap-[10px] px-[64px] pb-[72px]">
          <div className="h-[3px] w-[44px] bg-brand-orange" />
          <p className="font-display text-[40px] font-bold uppercase leading-[1.2] text-text-primary">
            {visualHeading}
          </p>
          <p className="max-w-[520px] font-sans text-[14px] font-normal leading-[1.55] text-text-secondary">
            {visualDescription}
          </p>
        </div>
      </aside>

      {/* Right Form Panel */}
      <main className="relative z-10 flex min-h-screen w-full flex-col justify-between px-6 py-8 sm:px-12 lg:w-1/2 lg:px-16 lg:pb-[48px] lg:pt-[44px] xl:px-[96px]">
        {/* Top Bar: Brand + Back to Home */}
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

          {topActionLabel && (
            <button
              type="button"
              onClick={onTopAction}
              className="shrink-0 cursor-pointer whitespace-nowrap font-sans text-[13px] font-medium leading-[1.5] text-text-muted transition-colors hover:text-text-primary"
            >
              {topActionLabel}
            </button>
          )}
        </header>

        {/* Center Content Slot */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28 }}
          className="my-auto flex w-full flex-col items-start py-10 lg:py-8"
        >
          {children}
        </motion.div>

        {/* Bottom Footnote */}
        {footerNote ? (
          <footer className="max-w-[520px] font-sans text-[13px] font-medium leading-[1.5] text-text-muted">
            {footerNote}
          </footer>
        ) : (
          <div aria-hidden="true" />
        )}
      </main>
    </div>
  )
}
