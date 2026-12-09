import { useEffect, useRef } from 'react'
import { useToast } from '@/hooks/useToast'

export type InlineBannerVariant = 'error' | 'warning' | 'info' | 'success'

export interface InlineBannerProps {
  variant: InlineBannerVariant
  title: string
  description: string
  actionLabel?: string
  onAction?: () => void
  secondaryActionLabel?: string
  onSecondaryAction?: () => void
  className?: string
}

/**
 * Unified notification bridge: routes all inline alerts (success, error, warning, info)
 * through the global Obsidian Sonner Toast system so no bulky colored banner boxes
 * clutter page layouts.
 */
export function InlineBanner({
  variant,
  title,
  description,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
}: InlineBannerProps) {
  const { showToast } = useToast()
  const onActionRef = useRef(onAction)
  const onSecondaryActionRef = useRef(onSecondaryAction)

  useEffect(() => {
    onActionRef.current = onAction
    onSecondaryActionRef.current = onSecondaryAction
  })

  useEffect(() => {
    if (!title && !description) return
    showToast({
      id: `inline-banner:${variant}:${title}:${description}`,
      variant,
      title,
      description,
      actionLabel: actionLabel && onActionRef.current ? actionLabel : undefined,
      onAction: onActionRef.current ? () => onActionRef.current?.() : undefined,
      secondaryActionLabel:
        secondaryActionLabel && onSecondaryActionRef.current ? secondaryActionLabel : undefined,
      onSecondaryAction: onSecondaryActionRef.current
        ? () => onSecondaryActionRef.current?.()
        : undefined,
    })
  }, [showToast, variant, title, description, actionLabel, secondaryActionLabel])

  return null
}
