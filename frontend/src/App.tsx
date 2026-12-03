import { AuthProvider } from '@/app/providers/AuthProvider'
import { MemberPortalProvider } from '@/app/providers/MemberPortalProvider'
import { ToastProvider } from '@/app/providers/ToastProvider'
import { AppRouter } from '@/app/router/AppRouter'
import { PageErrorBoundary } from '@/app/router/PageErrorBoundary'

function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <PageErrorBoundary>
          <MemberPortalProvider>
            <AppRouter />
          </MemberPortalProvider>
        </PageErrorBoundary>
      </AuthProvider>
    </ToastProvider>
  )
}

export default App
