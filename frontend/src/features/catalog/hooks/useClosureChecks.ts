import { useEffect, useMemo, useState } from 'react'
import { listSessions } from '@/features/scheduling/api/classManagementApi'
import { getSystemSettingsApi } from '@/features/reporting/api/managerApi'
import { formatDateVn } from '@/utils/date'
import { listAll } from '../api/catalogApi'
import { listRoomClosures, splitIsoToVnDateTime } from '../api/closureApi'
import { DEFAULT_POLICY, openingHoursError, parseOpeningHours, type ClosurePolicy, type PlanChecks } from '../schemas/closureChecks'
import type { AffectedSessionDto, SessionAction } from '../types/closure.types'

const CHECKING = 'Đang kiểm tra lịch xếp lại…'

interface Target {
  session: AffectedSessionDto
  start: number
  end: number
}

function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number) {
  return aStart < bEnd && aEnd > bStart
}

/**
 * Reads the 12-hour and opening-hours rules, and checks the slot the server will give a session set to "push to the
 * end" (the preview's suggested start). The server stays the judge: a failed read only means no early warning.
 */
export function useClosureChecks(sessions: AffectedSessionDto[] | null, actions: SessionAction[]): PlanChecks {
  const [policy, setPolicy] = useState<ClosurePolicy>(DEFAULT_POLICY)
  const [remote, setRemote] = useState<{ key: string; issues: Record<number, string> }>({ key: '', issues: {} })

  useEffect(() => {
    const controller = new AbortController()
    getSystemSettingsApi(controller.signal).then((items) => {
      const hours = Number(items.find(item => item.key === 'policy.modify_session_min_hours')?.value)
      setPolicy({
        minHours: Number.isFinite(hours) && hours >= 0 ? hours : DEFAULT_POLICY.minHours,
        openingHours: parseOpeningHours(items.find(item => item.key === 'center.opening_hours')?.value),
      })
    }).catch(() => undefined)
    return () => controller.abort()
  }, [])

  // Only the ids matter for the server lookup, so typing a reason does not trigger a new request.
  const pushKey = actions.filter(action => action.action === 'PUSH_TO_END').map(action => action.sessionId).sort().join(',')
  const targets = useMemo<Target[]>(() => {
    const ids = new Set(pushKey ? pushKey.split(',').map(Number) : [])
    return (sessions ?? []).flatMap((session) => {
      if (!ids.has(session.sessionId) || !session.suggestedStart) return []
      const start = Date.parse(session.suggestedStart)
      return [{ session, start, end: start + Date.parse(session.endsAt) - Date.parse(session.startsAt) }]
    })
  }, [sessions, pushKey])
  const key = targets.map(target => `${target.session.sessionId}:${target.start}`).join(',')

  useEffect(() => {
    if (!targets.length) return
    const controller = new AbortController()
    const dates = targets.map(target => splitIsoToVnDateTime(new Date(target.start).toISOString()).date).sort()
    const fromDate = dates[0]
    const toDate = dates[dates.length - 1]
    const planned = new Set((sessions ?? []).map(session => session.sessionId))
    Promise.all([
      listSessions({ fromDate, toDate }, controller.signal),
      listAll((paging, inner) => listRoomClosures({ ...paging, fromDate, toDate }, inner), controller.signal),
    ]).then(([busy, closures]) => {
      const found: Record<number, string> = {}
      for (const { session, start, end } of targets) {
        const day = formatDateVn(new Date(start).toISOString())
        if (closures.some(c => c.roomId === session.roomId && c.status === 'ACTIVE' && overlaps(start, end, Date.parse(c.startsAt), Date.parse(c.endsAt)))) {
          found[session.sessionId] = `Phòng ${session.roomName} đang bị khóa vào ${day}, không thể xếp lại buổi này vào đó.`
        } else if (busy.some(b => !planned.has(b.id) && b.status !== 'CANCELLED'
          && (b.roomId === session.roomId || b.coachId === session.coachId)
          && overlaps(start, end, Date.parse(b.startsAt), Date.parse(b.endsAt)))) {
          found[session.sessionId] = `Ngày ${day} đã có buổi khác dùng phòng hoặc HLV này, không thể xếp lại vào đó.`
        }
      }
      setRemote({ key, issues: found })
    }).catch(() => {
      if (!controller.signal.aborted) setRemote({ key, issues: {} })
    })
    return () => controller.abort()
  }, [key, targets, sessions])

  const pushIssues: Record<number, string> = {}
  const others = (sessions ?? []).flatMap((session) => {
    const action = actions.find(item => item.sessionId === session.sessionId)
    if (action?.action !== 'RESCHEDULE' || !action.newRoomId) return []
    return [{ session, start: Date.parse(action.newStartsAt), end: Date.parse(action.newEndsAt), roomId: action.newRoomId }]
  })
  for (const target of targets) {
    const { session } = target
    const startsAt = splitIsoToVnDateTime(new Date(target.start).toISOString())
    const endsAt = splitIsoToVnDateTime(new Date(target.end).toISOString())
    const clash = [
      ...others.map(other => ({ ...other, coachId: other.session.coachId })),
      ...targets.filter(other => other !== target).map(other => ({ session: other.session, start: other.start, end: other.end, roomId: other.session.roomId, coachId: other.session.coachId })),
    ].find(other => overlaps(target.start, target.end, other.start, other.end)
      && (other.roomId === session.roomId || other.coachId === session.coachId))
    const issue = openingHoursError(policy.openingHours, startsAt.date, startsAt.time, endsAt.time)
      || (clash ? `Trùng lịch với ${clash.session.className} · Buổi ${clash.session.seqNo} trong cùng kế hoạch.` : '')
      || (remote.key === key ? remote.issues[session.sessionId] : CHECKING)
    if (issue) pushIssues[session.sessionId] = issue
  }
  return { policy, pushIssues }
}
