import {
  ReportsWorkspace,
  type ReportsWorkspaceProps,
} from '@/features/reporting/components/ReportsWorkspace'

export type ReceptionReportsPageProps = ReportsWorkspaceProps

/** Receptionist portal route: the workspace shows only the groups report.revenue / report.class unlock. */
export function ReceptionReportsPage(props: ReceptionReportsPageProps) {
  return <ReportsWorkspace {...props} />
}
