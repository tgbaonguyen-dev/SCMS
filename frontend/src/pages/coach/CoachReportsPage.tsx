import {
  ReportsWorkspace,
  type ReportsWorkspaceProps,
} from '@/features/reporting/components/ReportsWorkspace'

export type CoachReportsPageProps = ReportsWorkspaceProps

/** Coach portal route: class and attendance reports, scoped to the coach's own classes by the server. */
export function CoachReportsPage(props: CoachReportsPageProps) {
  return <ReportsWorkspace {...props} />
}
