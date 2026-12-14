import {
  ReportsWorkspace,
  type ReportsWorkspaceProps,
} from '@/features/reporting/components/ReportsWorkspace'

export type ManagerReportsPageProps = ReportsWorkspaceProps

/** Manager portal route of the shared reports workspace (all four report groups). */
export function ManagerReportsPage(props: ManagerReportsPageProps) {
  return <ReportsWorkspace {...props} />
}
