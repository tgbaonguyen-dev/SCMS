/**
 * Subtle razor-thin 1px architectural hairline for portal page headers.
 * Tapers smoothly at both ends with a restrained metallic-copper tint — zero neon glow.
 */
export function PremiumDivider() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none h-px w-full"
      style={{
        background:
          'linear-gradient(90deg, rgba(255, 255, 255, 0.04) 0%, rgba(255, 138, 61, 0.32) 18%, rgba(255, 255, 255, 0.14) 55%, rgba(255, 255, 255, 0.0) 100%)',
      }}
    />
  )
}
