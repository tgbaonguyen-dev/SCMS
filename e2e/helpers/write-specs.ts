/**
 * Which shared specs (every spec file under e2e/specs/ except e2e/specs/integration/) may write data. This list is the single place that decides it, and
 * playwright.config.ts refuses to load when a spec file is missing from it: a new spec cannot slip in unclassified.
 *
 *   readOnly  never changes business data (logging in creates a refresh token and is not counted as a write; every
 *             mutating call of these specs is intercepted with page.route / route.fulfill). Runs on any stack.
 *   writes    changes data. Excluded from every run that is not an owned run (e2e/runner.mjs); inside an owned
 *             run it calls installWriteGuard() so that ownership is verified again before the first test.
 *   mixed     reads on any stack, but part of it writes: those parts are guarded inside the file with
 *             installWriteGuard / requireDisposableStack (and skip, or fail closed, outside an owned run).
 *
 * To add a spec: put it in exactly one list. A spec that calls request.post/put/patch/delete (other than login), or
 * clicks a button that saves/deletes for real (no route.fulfill in front of it), is `writes` or `mixed`.
 * e2e/lib/write-specs.test.mjs enforces the list against the files and the guard calls.
 */
export const SHARED_SPECS = {
  readOnly: [
    'coach-sent-tickets.spec.ts',
    'coach-ai-flow-steps.spec.ts',
    'coach-plan-detail.spec.ts',
  'manager-classes-table.spec.ts',
  'coach-session-single-page.spec.ts',
  'coach-message-modal-layout.spec.ts',
  'list-search-sort.spec.ts',
  'room-detail-dialog.spec.ts',
  'manager-membership-plans.spec.ts',
  'table-cell-density.spec.ts',
    'closure-plan-slot-lock.spec.ts',
    'notification-links.spec.ts',
    'calendar-session-detail.spec.ts',
    'manager-schedule-filters.spec.ts',
    'holiday-overlap-guard.spec.ts',
    'audit-log-action-filters.spec.ts',
    'audit-settings-prep.spec.ts',
    'dynamic-rbac-ui.spec.ts',
    'helpers.spec.ts',
    'manager-workflows.spec.ts',
    'member-portal-polish.spec.ts',
    'member-qr.spec.ts',
    'opening-hours-public.spec.ts',
    'public-auth-shared.spec.ts',
    'reporting-filters.spec.ts',
    'settings-audit-labels.spec.ts',
    'registration-health.spec.ts',
    'sidebar-layout.spec.ts',
    'smoke.spec.ts',
    'table-pagination.spec.ts',
    'transaction-history.spec.ts',
    'ui-copy-i18n-cleanup.spec.ts',
    'vietqr-frame.spec.ts',
  ],
  writes: [
    'closures-g13-g14.spec.ts',
    'manager-session-write.spec.ts',
    'dynamic-permissions-sync.spec.ts',
    'identity-staff-member-email.spec.ts',
    'catalog-options.spec.ts',
    'qa-ui-gaps.spec.ts',
    'reception-cash-summary.spec.ts',
    'reception-counter.spec.ts',
    'reception-membership-chain.spec.ts',
    'reception-r10-r01.spec.ts',
    'refund-workflows.spec.ts',
    'reporting-rbac.spec.ts',
    'settings-bool-switch.spec.ts',
    'settings-missing-refund-key.spec.ts',
    'staff-reception-acceptance.spec.ts',
    'upload-reopen-lazy.spec.ts',
  ],
  mixed: [
    'audit-settings-live.spec.ts',
    'class-scheduling.spec.ts',
    'manager-permissions.spec.ts',
  ],
} as const

export const WRITE_SPEC_FILES: readonly string[] = SHARED_SPECS.writes
export const ALL_CLASSIFIED_SPECS: readonly string[] = [...SHARED_SPECS.readOnly, ...SHARED_SPECS.writes, ...SHARED_SPECS.mixed]

/** File names under e2e/specs/ that are not classified (empty when the list is complete and has no stale entries). */
export function classificationProblems(specFilesInE2eDir: readonly string[]): string[] {
  const problems: string[] = []
  for (const file of specFilesInE2eDir) {
    const count = ALL_CLASSIFIED_SPECS.filter((f) => f === file).length
    if (count === 0) problems.push(`${file} is not classified in e2e/helpers/write-specs.ts (readOnly / writes / mixed)`)
    if (count > 1) problems.push(`${file} appears in more than one list of e2e/helpers/write-specs.ts`)
  }
  for (const file of ALL_CLASSIFIED_SPECS) {
    if (!specFilesInE2eDir.includes(file)) problems.push(`${file} is listed in e2e/helpers/write-specs.ts but does not exist`)
  }
  return problems
}
