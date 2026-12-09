import { createContext } from 'react'
import type { ToastVariant } from '@/components/feedback/Toast'

export interface ShowToastInput {
  id?: string
  variant: ToastVariant
  title: string
  description?: string
  durationMs?: number
  actionLabel?: string
  onAction?: () => void
  secondaryActionLabel?: string
  onSecondaryAction?: () => void
}

export interface ToastContextValue {
  showToast: (input: ShowToastInput) => void
  dismissToast: (id: string) => void
}

export const ToastContext = createContext<ToastContextValue | null>(null)
