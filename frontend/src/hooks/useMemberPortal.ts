import { useContext } from 'react'
import {
  MemberPortalContext,
  type MemberPortalContextValue,
} from '@/app/providers/memberPortalContext'

export function useMemberPortal(): MemberPortalContextValue {
  const context = useContext(MemberPortalContext)
  if (!context) {
    throw new Error('useMemberPortal must be used within a MemberPortalProvider')
  }
  return context
}
