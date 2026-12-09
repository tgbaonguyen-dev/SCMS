import { useCallback } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { listSessions } from '@/features/scheduling/api/classManagementApi'
import { addDaysIso, formatDateTimeVn, todayIsoVn } from '@/utils/date'

const HORIZON_DAYS = 365

/**
 * Sessions that still block locking a Coach, read from the center schedule (`GET /api/sessions?coachId=`).
 * Each class links to the class page, where the Coach is replaced for every remaining session;
 * the center schedule handles a substitute for a single session.
 */
export function CoachUpcomingSessions({ coachId }: { coachId: number }) {
  const load = useCallback((signal: AbortSignal) => {
    const today = todayIsoVn()
    return listSessions({ fromDate: today, toDate: addDaysIso(today, HORIZON_DAYS), coachId }, signal).then((rows) => {
      const now = Date.now()
      return rows
        .filter((session) => session.status === 'SCHEDULED' && Date.parse(session.startsAt) > now)
        .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
    })
  }, [coachId])
  const { resource, retry } = useManagementQuery(load, { auxiliary: true })

  if (resource.status === 'loading') return <p role="status" className="text-sm text-text-secondary">Đang tải danh sách buổi dạy…</p>
  if (resource.status !== 'ready') {
    return (
      <InlineBanner
        variant="error"
        title="Không tải được danh sách buổi dạy"
        description={resource.status === 'error' ? resource.message : 'Danh sách buổi dạy chưa khả dụng.'}
        actionLabel="Thử lại"
        onAction={retry}
      />
    )
  }

  const sessions = resource.data
  const classes = Array.from(new Map(sessions.map((session) => [session.classId, session.className])))

  return (
    <section aria-label="Buổi dạy chưa diễn ra" className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#0b0d12] p-3.5 text-sm">
      <h3 className="font-semibold text-text-primary">Buổi dạy chưa diễn ra ({sessions.length})</h3>
      {sessions.length ? (
        <ul className="max-h-48 divide-y divide-white/[0.06] overflow-y-auto">
          {sessions.map((session) => (
            <li key={session.id} className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-2">
              <span className="min-w-0 wrap-break-word text-text-primary">{session.className}</span>
              <span className="tabular-nums text-text-secondary">{formatDateTimeVn(session.startsAt)} · {session.roomName}</span>
            </li>
          ))}
        </ul>
      ) : <p className="text-text-secondary">Không còn buổi dạy nào trong 12 tháng tới.</p>}
      {classes.length > 0 && (
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {classes.map(([classId, className]) => (
            <a key={classId} className="text-brand-orange underline" href={`/manager/classes/${classId}`}>Đổi Huấn luyện viên lớp {className}</a>
          ))}
          <a className="text-brand-orange underline" href="/manager/schedule">Gán dạy thay từng buổi tại lịch trung tâm</a>
        </div>
      )}
    </section>
  )
}
