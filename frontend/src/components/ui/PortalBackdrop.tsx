import managerPortalBg from '@/assets/images/manager-portal-bg.jpg'

export type PortalBackdropVariant = 'manager' | 'coach' | 'reception' | 'member' | 'auth'

const GLOW_STYLES: Record<PortalBackdropVariant, { primary: string; secondary: string }> = {
  manager: {
    primary: 'radial-gradient(ellipse 68% 52% at 86% -4%, rgba(255, 122, 0, 0.17), transparent 72%)',
    secondary: 'radial-gradient(ellipse 52% 44% at 12% 100%, rgba(99, 132, 255, 0.085), transparent 72%)',
  },
  coach: {
    primary: 'radial-gradient(ellipse 62% 48% at 84% -6%, rgba(255, 122, 0, 0.14), transparent 72%)',
    secondary: 'radial-gradient(ellipse 50% 42% at 14% 102%, rgba(245, 173, 36, 0.07), transparent 72%)',
  },
  reception: {
    primary: 'radial-gradient(ellipse 62% 48% at 84% -6%, rgba(255, 122, 0, 0.12), transparent 72%)',
    secondary: 'radial-gradient(ellipse 52% 42% at 14% 102%, rgba(99, 132, 255, 0.075), transparent 72%)',
  },
  member: {
    primary: 'radial-gradient(ellipse 64% 48% at 82% -6%, rgba(255, 122, 0, 0.13), transparent 72%)',
    secondary: 'radial-gradient(ellipse 50% 42% at 12% 102%, rgba(99, 132, 255, 0.065), transparent 72%)',
  },
  auth: {
    primary: 'radial-gradient(ellipse 68% 50% at 50% -10%, rgba(255, 122, 0, 0.16), transparent 72%)',
    secondary: 'radial-gradient(ellipse 54% 44% at 50% 108%, rgba(99, 132, 255, 0.07), transparent 72%)',
  },
}

/**
 * Refined Architectural Graphite-Obsidian Backdrop for Kinetra portals and auth screens.
 * Pairs bespoke architectural light-beam wallpaper with studio rim lighting and precision micro-dot geometry.
 */
export function PortalBackdrop({ variant = 'manager' }: { variant?: PortalBackdropVariant }) {
  const glow = GLOW_STYLES[variant]

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#0c0e14]">
      {/* Bespoke dark architectural abstract background */}
      <img
        src={managerPortalBg}
        alt=""
        className={`absolute inset-0 h-full w-full object-cover object-center ${
          variant === 'auth' ? 'opacity-[0.45]' : 'opacity-[0.64]'
        }`}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(12,14,20,0.28) 0%, rgba(12,14,20,0.50) 55%, rgba(12,14,20,0.74) 100%)',
        }}
      />

      {/* Subtle precision dot grid fading cleanly at viewport edges */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: 'radial-gradient(rgba(255, 255, 255, 0.065) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
          maskImage: 'radial-gradient(ellipse 84% 76% at 50% 35%, black 25%, transparent 100%)',
        }}
      />

      {/* Warm amber studio rim light */}
      <div className="absolute inset-0" style={{ background: glow.primary }} />

      {/* Cool graphite counter-depth glow */}
      <div className="absolute inset-0" style={{ background: glow.secondary }} />

      {/* Ultra-fine top accent hairline */}
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-brand-orange/45 to-transparent" />
    </div>
  )
}
