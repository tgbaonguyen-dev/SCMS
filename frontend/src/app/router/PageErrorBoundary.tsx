import { Component, type ReactNode } from 'react'
import { ACCESS_DENIED_EVENT, isAccessDenied } from '@/config/portalAccess'
import { ErrorPage, type ErrorStatus } from '@/pages/shared/ErrorPage'

export class PageErrorBoundary extends Component<
  { children: ReactNode },
  { status: ErrorStatus | null }
> {
  state: { status: ErrorStatus | null } = { status: null }

  static getDerivedStateFromError(error: unknown) {
    return { status: isAccessDenied(error) ? 403 as const : 500 as const }
  }

  // The router is unmounted while X02 is shown, so history changes must be handled here.
  componentDidMount() {
    window.addEventListener('popstate', this.reset)
    window.addEventListener(ACCESS_DENIED_EVENT, this.handleAccessDenied)
  }

  componentWillUnmount() {
    window.removeEventListener('popstate', this.reset)
    window.removeEventListener(ACCESS_DENIED_EVENT, this.handleAccessDenied)
  }

  handleAccessDenied = () => {
    this.setState({ status: 403 })
  }

  reset = () => {
    if (this.state.status) this.setState({ status: null })
  }

  navigate = (path: string) => {
    window.history.pushState({}, '', path)
    this.reset()
  }

  render() {
    const { status } = this.state
    if (status) {
      return <ErrorPage status={status} onNavigate={this.navigate}
        onRetry={status === 500 ? () => window.location.reload() : undefined} />
    }
    return this.props.children
  }
}
