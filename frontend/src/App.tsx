import { env } from '@/config/env'
import { AuthProvider } from '@/app/providers/AuthProvider'
import { MemberPortalProvider } from '@/app/providers/MemberPortalProvider'
import { ToastProvider } from '@/app/providers/ToastProvider'
import { AppRouter } from '@/app/router/AppRouter'

function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        {env.useMockAuth ? <AppRouter /> : <MemberPortalProvider><AppRouter /></MemberPortalProvider>}
      </AuthProvider>
    </ToastProvider>
  )
}

export default App
