import { expect, type APIRequestContext } from '@playwright/test'
import { E2E_API_BASE_URL } from '../../helpers/auth.ts'
import { execOwnedSql } from './db.ts'
import { sessionId } from './fixtures.ts'

/**
 * State of the fixture sessions #1-#3 (today, already started, before the attendance cutoff) of the disposable database.
 *
 * The specs that use them must not depend on the order in which tests ran: each test resets the sessions it consumes
 * (`resetSessions`, guarded SQL that only works on the runner-owned database) and, when it needs a state another test
 * used to leave behind, builds that state itself through the same API a Coach uses (`arrangeSession`).
 */

/** Remove every attendance and result of fixture sessions #1-#3 (they are "fresh" again: editable, nothing marked). */
export function resetSessions(): void {
  execOwnedSql('DELETE FROM session_results WHERE session_id IN (:fx_s1, :fx_s2, :fx_s3);\nDELETE FROM attendances WHERE session_id IN (:fx_s1, :fx_s2, :fx_s3);\n')
}

export interface ArrangedSession {
  attendance: Array<{ memberId: number; status: 'PRESENT' | 'LATE' | 'ABSENT' }>
  /** Result levels for members that are marked as attending. */
  results?: Array<{ memberId: number; completionLevel: number }>
}

/** Put fixture session #seqNo in a known state through the real API, as the Coach does (the session must be fresh). */
export async function arrangeSession(
  request: APIRequestContext,
  token: string,
  seqNo: 1 | 2 | 3,
  state: ArrangedSession,
): Promise<void> {
  const headers = { Authorization: `Bearer ${token}` }
  const base = `${E2E_API_BASE_URL}/api/sessions/${sessionId(seqNo)}`
  const attendance = await request.put(`${base}/attendances`, { headers, data: { items: state.attendance } })
  expect(attendance.ok(), `cannot arrange attendance of session #${seqNo} (HTTP ${attendance.status()})`).toBeTruthy()
  if (state.results?.length) {
    const results = await request.put(`${base}/results`, {
      headers,
      data: { items: state.results.map((item) => ({ ...item, metrics: [] })) },
    })
    expect(results.ok(), `cannot arrange results of session #${seqNo} (HTTP ${results.status()})`).toBeTruthy()
  }
}
