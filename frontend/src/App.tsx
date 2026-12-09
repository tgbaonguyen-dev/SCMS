import type { ReactNode } from 'react'
import { MotionConfig } from 'motion/react'
import { AuthProvider } from '@/app/providers/AuthProvider'
import { MemberPortalProvider } from '@/app/providers/MemberPortalProvider'
import { ToastProvider } from '@/app/providers/ToastProvider'
import { AppRouter } from '@/app/router/AppRouter'
import { PageErrorBoundary } from '@/app/router/PageErrorBoundary'
import { useAuth } from '@/hooks/useAuth'

function SessionScopedErrorBoundary({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const resetKey = session ? (session.signInId ?? String(session.user.id)) : 'guest'
  return <PageErrorBoundary key={resetKey}>{children}</PageErrorBoundary>
}

function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <AuthProvider>
          <MemberPortalProvider>
            <SessionScopedErrorBoundary>
              <AppRouter />
            </SessionScopedErrorBoundary>
          </MemberPortalProvider>
        </AuthProvider>
      </ToastProvider>
    </MotionConfig>
  )
}

export default App
