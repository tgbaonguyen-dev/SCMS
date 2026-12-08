import { createContext } from 'react'
import type { ToastVariant } from '@/components/feedback/Toast'

export interface ShowToastInput {
  variant: ToastVariant
  title: string
  description?: string
  durationMs?: number
}

export interface ToastContextValue {
  showToast: (input: ShowToastInput) => void
  dismissToast: (id: string) => void
}

export const ToastContext = createContext<ToastContextValue | null>(null)
