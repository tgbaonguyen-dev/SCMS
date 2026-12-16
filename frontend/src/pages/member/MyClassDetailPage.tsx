import { PaginatedRows } from '@/components/management/PaginatedRows'
import { useEffect, useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { StatusDot } from '@/components/domain/StatusDot'
import { LoadErrorState } from '@/components/feedback/LoadErrorState'
import { AnimatedNumber } from '@/components/ui/AnimatedNumber'
import { Button } from '@/components/ui/Button'
import { env } from '@/config/env'
import { reportAccessDenied } from '@/config/portalAccess'
import { ROUTES } from '@/config/routes'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import {
  createClassReviewApi,
  getMyClassTrainingSummaryApi,
  markCoachMessageReadApi,
  type BackendMemberClassTrainingSummaryDto,
} from '@/features/training/api/trainingApi'
import { getPublicClassDetailApi } from '@/features/scheduling/api/schedulingApi'
import {
  ClassReviewModal,
  type SubmittedReviewData,
} from '@/features/training/components/ClassReviewModal'
import { TrainingPlanContentView } from '@/features/training/components/TrainingPlanContentView'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { useToast } from '@/hooks/useToast'
import { MemberPortalLayout } from '@/layouts/DashboardLayout/MemberPortalLayout'
import { ApiError } from '@/lib/http/httpClient'
import { formatDateVn } from '@/utils/date'
import { formatCoachLabel } from '@/utils/format'
import { isAbortError, toLoadFailure, type LoadFailure } from '@/utils/loadError'

export interface MyClassDetailPageProps {
  classId?: string
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

type TrainingTabId = 'attendance' | 'plans' | 'results' | 'notes' | 'messages'

interface ClassAttendanceRow {
  sessionNumber: number
  dateIso: string
  timeRange: string
  status: 'PRESENT' | 'LATE' | 'ABSENT' | 'PENDING' | 'CANCELLED'
}

interface ClassPlanCard {
  id: string
  scope: 'CLASS' | 'MEMBER'
  versionNo: number
  title: string
  effectiveDateIso: string
  updatedAtIso: string
  content: string
}

interface SessionResultRow {
  sessionNumber: number
  dateIso: string
  completionLevel: 'Hoàn thành tốt' | 'Đạt mục tiêu' | 'Cần cải thiện'
  note: string
  metrics: Array<{ name: string; value: string; unit: string }>
}

interface ProgressNoteRow {
  id: string
  dateIso: string
  coachName: string
  content: string
}

interface CoachMessageRow {
  id: string
  title: string
  content: string
  isHomework: boolean
  dueDateIso?: string
  sentAtIso: string
  coachName: string
  isRead: boolean
}

interface MemberTrainingClass {
  id: string
  name: string
  sportName: string
  coachName: string
  coachChangedDuringClass?: boolean
  roomName: string
  scheduleLabel: string
  status: 'IN_PROGRESS' | 'UPCOMING' | 'COMPLETED'
  /** True while the first session has not started yet, so the enrollment can still be cancelled. */
  daysLeftToReview: number
  attendances: ClassAttendanceRow[]
  plans: ClassPlanCard[]
  results: SessionResultRow[]
  progressNotes: ProgressNoteRow[]
  messages: CoachMessageRow[]
}

const INITIAL_MY_CLASSES: MemberTrainingClass[] = [
  {
    id: 'cls-boxing-k12',
    name: 'Boxing Nền Tảng — K12',
    sportName: 'Boxing',
    coachName: 'Nguyễn Minh Quân',
    roomName: 'Phòng Ring A',
    scheduleLabel: 'Thứ 2 – Thứ 4 – Thứ 6 · 18:00–19:00',
    status: 'IN_PROGRESS',
    daysLeftToReview: 0,
    attendances: [
      { sessionNumber: 1, dateIso: '2026-11-23', timeRange: '18:00–19:00', status: 'PRESENT' },
      { sessionNumber: 2, dateIso: '2026-11-25', timeRange: '18:00–19:00', status: 'PRESENT' },
      { sessionNumber: 3, dateIso: '2026-11-27', timeRange: '18:00–19:00', status: 'LATE' },
      { sessionNumber: 4, dateIso: '2026-11-30', timeRange: '18:00–19:00', status: 'PRESENT' },
      { sessionNumber: 5, dateIso: '2026-12-02', timeRange: '18:00–19:00', status: 'PENDING' },
      { sessionNumber: 6, dateIso: '2026-12-04', timeRange: '18:00–19:00', status: 'PENDING' },
    ],
    plans: [
      {
        id: 'pln-cls-1',
        scope: 'CLASS',
        versionNo: 2,
        title: 'Giáo án Tuần 2–3: Tổ hợp Jab–Cross–Hook & Né đòn',
        effectiveDateIso: '2026-11-30',
        updatedAtIso: '2026-11-29',
        content:
          'Khởi động nhảy dây 3 hiệp x 3 phút · Luyện bước chân 4 hướng · Mitt work tổ hợp 1-2-3 cùng Coach · Bao cát nặng 4 hiệp x 2 phút · Giãn cơ vai và cổ tay.',
      },
      {
        id: 'pln-mem-1',
        scope: 'MEMBER',
        versionNo: 1,
        title: 'Kế hoạch cá nhân: Bảo vệ cổ tay phải & Tăng nhịp thở',
        effectiveDateIso: '2026-11-28',
        updatedAtIso: '2026-11-28',
        content:
          'Ưu tiên băng tay kiểu chữ X khóa cổ tay phải trước buổi tập. Giảm lực đòn Hook phải trên bao cát cứng xuống 75% trong tuần 2, bổ sung bài tập xoay cổ tay với tạ 1kg.',
      },
    ],
    results: [
      {
        sessionNumber: 4,
        dateIso: '2026-11-30',
        completionLevel: 'Hoàn thành tốt',
        note: 'Giữ thăng bằng tốt khi chuyển hướng, ra đòn Jab gọn và thu tay về cằm nhanh.',
        metrics: [
          { name: 'Nhảy dây', value: '9', unit: 'phút' },
          { name: 'Mitt work', value: '4', unit: 'hiệp' },
          { name: 'Nhịp tim TB', value: '148', unit: 'bpm' },
        ],
      },
      {
        sessionNumber: 3,
        dateIso: '2026-11-27',
        completionLevel: 'Đạt mục tiêu',
        note: 'Đến muộn 5 phút nhưng bắt nhịp nhanh ở phần xoay hông phát lực Cross.',
        metrics: [
          { name: 'Shadow boxing', value: '3', unit: 'hiệp' },
          { name: 'Bao cát nặng', value: '3', unit: 'hiệp' },
        ],
      },
    ],
    progressNotes: [
      {
        id: 'pn-1',
        dateIso: '2026-11-30',
        coachName: 'Nguyễn Minh Quân',
        content:
          'Tiến bộ rõ ở bộ pháp tiến-lùi. Tuần tới sẽ tăng nhịp tổ hợp 1-2-3-2 và luyện phản xạ slip trái.',
      },
      {
        id: 'pn-2',
        dateIso: '2026-11-25',
        coachName: 'Nguyễn Minh Quân',
        content: 'Tư thế thủ chuẩn, chú ý không hạ tay trái khi tung đòn Cross phải.',
      },
    ],
    messages: [
      {
        id: 'msg-1',
        title: 'Bài tập về nhà: Shadow Boxing 10 phút trước gương',
        content:
          'Mỗi ngày tập 3 hiệp x 3 phút tổ hợp Jab–Cross trước gương, kiểm tra vai che cằm và nhịp thở ra mỗi cú đấm.',
        isHomework: true,
        dueDateIso: '2026-12-04',
        sentAtIso: '2026-11-30',
        coachName: 'Nguyễn Minh Quân',
        isRead: false,
      },
      {
        id: 'msg-2',
        title: 'Thông báo đổi HLV dạy thay buổi Thứ 6 (04/12)',
        content:
          'Buổi Thứ 6 ngày 04/12 sẽ do HLV Trần Đức Anh đứng lớp thay theo đúng giáo án tuần 2. Các bạn nhớ mang đủ băng tay cá nhân.',
        isHomework: false,
        sentAtIso: '2026-12-01',
        coachName: 'Nguyễn Minh Quân',
        isRead: true,
      },
    ],
  },
  {
    id: 'cls-yoga-k05-done',
    name: 'Yoga Phục Hồi Cột Sống — K05',
    sportName: 'Yoga',
    coachName: 'Lê Thảo Vy',
    coachChangedDuringClass: true,
    roomName: 'Studio Zen B',
    scheduleLabel: 'Thứ 3 – Thứ 5 – Thứ 7 · 07:00–08:00',
    status: 'COMPLETED',
    daysLeftToReview: 9,
    attendances: [
      { sessionNumber: 10, dateIso: '2026-11-21', timeRange: '07:00–08:00', status: 'PRESENT' },
      { sessionNumber: 11, dateIso: '2026-11-24', timeRange: '07:00–08:00', status: 'PRESENT' },
      { sessionNumber: 12, dateIso: '2026-11-26', timeRange: '07:00–08:00', status: 'PRESENT' },
    ],
    plans: [
      {
        id: 'pln-yoga-1',
        scope: 'CLASS',
        versionNo: 1,
        title: 'Chuỗi Vinyasa mở vai & thư giãn lưng dưới (Tổng kết khóa)',
        effectiveDateIso: '2026-11-18',
        updatedAtIso: '2026-11-18',
        content: 'Thở Ujjayi 10 phút · Chuỗi Chào Mặt Trời B · Tư thế Cây Cầu & Vặn Xoắn · Savasana 8 phút.',
      },
    ],
    results: [
      {
        sessionNumber: 12,
        dateIso: '2026-11-26',
        completionLevel: 'Hoàn thành tốt',
        note: 'Hoàn thành trọn vẹn khóa 12 buổi, biên độ mở vai và gập người cải thiện rõ.',
        metrics: [{ name: 'Giữ Plank', value: '90', unit: 'giây' }],
      },
    ],
    progressNotes: [
      {
        id: 'pn-y1',
        dateIso: '2026-11-26',
        coachName: 'Lê Thảo Vy',
        content: 'Cảm ơn Khôi đã duy trì đều đặn 100% số buổi. Có thể lên lớp Yoga Flow Trung cấp ở kỳ sau.',
      },
    ],
    messages: [],
  },
]

function getAttendanceBadge(status: ClassAttendanceRow['status']): {
  tone: 'success' | 'warning' | 'danger' | 'muted'
  label: string
} {
  switch (status) {
    case 'PRESENT':
      return { tone: 'success', label: 'Có mặt' }
    case 'LATE':
      return { tone: 'warning', label: 'Đi trễ' }
    case 'ABSENT':
      return { tone: 'danger', label: 'Vắng' }
    case 'CANCELLED':
      return { tone: 'danger', label: 'Đã hủy' }
    default:
      return { tone: 'muted', label: 'Chưa điểm danh' }
  }
}

function mapCompletionLevelLabel(level: number): SessionResultRow['completionLevel'] {
  if (level >= 4) return 'Hoàn thành tốt'
  if (level >= 3) return 'Đạt mục tiêu'
  return 'Cần cải thiện'
}

const VN_TZ = 'Asia/Ho_Chi_Minh'
const VN_WEEKDAY_LABELS: Record<number, string> = {
  1: 'Thứ 2',
  2: 'Thứ 3',
  3: 'Thứ 4',
  4: 'Thứ 5',
  5: 'Thứ 6',
  6: 'Thứ 7',
  7: 'Chủ nhật',
}

function toVnIsoDate(raw?: string | null): string {
  if (!raw) return ''
  if (!raw.includes('T')) return raw.slice(0, 10)
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return raw.slice(0, 10)
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: VN_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d)
  const y = parts.find((p) => p.type === 'year')?.value
  const m = parts.find((p) => p.type === 'month')?.value
  const day = parts.find((p) => p.type === 'day')?.value
  return y && m && day ? `${y}-${m}-${day}` : raw.slice(0, 10)
}

function toVnTimeHhmm(raw?: string | null): string {
  if (!raw) return ''
  if (!raw.includes('T')) return raw.slice(0, 5)
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return raw.slice(11, 16)
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: VN_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d)
  const h = parts.find((p) => p.type === 'hour')?.value ?? '00'
  const m = parts.find((p) => p.type === 'minute')?.value ?? '00'
  return `${h === '24' ? '00' : h}:${m}`
}

function getVnWeekdayLabel(dateIso: string): string {
  const [y, m, d] = dateIso.split('-').map(Number)
  if (!y || !m || !d) return ''
  const raw = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  const isoDay = raw === 0 ? 7 : raw
  return VN_WEEKDAY_LABELS[isoDay] ?? ''
}

function isFinishedClassStatus(status?: string | null): boolean {
  const upper = (status ?? '').trim().toUpperCase()
  return upper === 'FINISHED' || upper === 'COMPLETED'
}

function computeDaysLeftToReview(endDateIso?: string | null): number {
  if (!endDateIso) return 14
  const end = new Date(`${endDateIso.slice(0, 10)}T23:59:59+07:00`)
  if (Number.isNaN(end.getTime())) return 14
  const deadlineMs = end.getTime() + 14 * 24 * 60 * 60 * 1000
  const diffDays = Math.ceil((deadlineMs - Date.now()) / (24 * 60 * 60 * 1000))
  return Math.max(0, diffDays)
}

function mapSummaryToTrainingPatch(
  summary: BackendMemberClassTrainingSummaryDto,
): Pick<MemberTrainingClass, 'attendances' | 'plans' | 'results' | 'progressNotes' | 'messages'> {
  const attendanceDateBySeq = new Map<number, string>()
  const attendances = (summary.attendances ?? []).map((a) => {
    const upper = a.status.toUpperCase()
    const status: ClassAttendanceRow['status'] =
      upper === 'PRESENT'
        ? 'PRESENT'
        : upper === 'LATE'
          ? 'LATE'
          : upper === 'ABSENT'
            ? 'ABSENT'
            : upper === 'CANCELLED'
              ? 'CANCELLED'
              : 'PENDING'
    const dateIso = toVnIsoDate(a.startsAt)
    if (dateIso) attendanceDateBySeq.set(a.seqNo, dateIso)
    return {
      sessionNumber: a.seqNo,
      dateIso,
      timeRange: toVnTimeHhmm(a.startsAt),
      status,
    }
  })

  return {
    attendances,
    plans: (summary.trainingPlans ?? []).map((p) => ({
      id: String(p.id),
      title: p.title ?? 'Kế hoạch tập',
      versionNo: p.currentVersionNo ?? 1,
      scope: (p.scope ?? '').toUpperCase() === 'MEMBER' ? 'MEMBER' : 'CLASS',
      effectiveDateIso: p.effectiveDate ? toVnIsoDate(p.effectiveDate) : '',
      updatedAtIso: p.createdAt ? toVnIsoDate(p.createdAt) : '',
      content: typeof p.content === 'string' ? p.content : '',
    })),
    results: (summary.results ?? []).map((r) => ({
      sessionNumber: r.seqNo,
      dateIso: toVnIsoDate(r.startsAt) || attendanceDateBySeq.get(r.seqNo) || '',
      completionLevel: mapCompletionLevelLabel(r.completionLevel),
      metrics: (r.metrics ?? []).map((m) => ({
        name: m.name,
        value: m.value,
        unit: m.unit ?? '',
      })),
      note: r.notes ?? '',
    })),
    progressNotes: (summary.progressNotes ?? []).map((n) => ({
      id: String(n.id),
      dateIso: toVnIsoDate(n.createdAt),
      coachName: n.coachName,
      content: n.content,
    })),
    messages: (summary.messages ?? []).map((m) => ({
      id: String(m.id),
      title: m.title,
      content: m.content,
      isHomework: m.isHomework,
      dueDateIso: m.dueDate ? toVnIsoDate(m.dueDate) : undefined,
      sentAtIso: toVnIsoDate(m.sentAt),
      coachName: m.coachName,
      isRead: Boolean(m.isReadByMe),
    })),
  }
}

/**
 * Screen: M08 · Lớp của tôi — Chi tiết 5 tab đào tạo (+ Modal M09 Đánh giá lớp)
 * UC47, UC48 | Figma: 04 · Role — Member (37:90 & 37:156)
 */
export function MyClassDetailPage({ classId, onNavigate, onLoggedOut }: MyClassDetailPageProps) {
  const { enrollments, todoItems, portalReadStatus, isLoadingPortalData, refreshPortalData } = useMemberPortal()
  // Read from the current enrolments on every render: a card keeps its old copy of other fields, but whether the class
  // can still be cancelled must follow the schedule (it changes when the class starts or the enrolment is cancelled).
  const notStartedClassIds = useMemo(
    () => new Set(enrollments.filter((e) => e.status === 'Enrolled' && !e.hasStarted).map((e) => e.classId)),
    [enrollments],
  )
  const isNotStarted = (cls: MemberTrainingClass) => cls.status !== 'COMPLETED' && notStartedClassIds.has(cls.id)
  const { showToast } = useToast()

  const [classes, setClasses] = useState<MemberTrainingClass[]>(() =>
    env.useMockApi ? INITIAL_MY_CLASSES : [],
  )
  const [selectedClassId, setSelectedClassId] = useState<string>(() =>
    env.useMockApi
      ? classId && INITIAL_MY_CLASSES.some((c) => c.id === classId)
        ? classId
        : INITIAL_MY_CLASSES[0].id
      : (classId ?? ''),
  )
  const [activeTab, setActiveTab] = useState<TrainingTabId>('attendance')
  const [reviewsByClass, setReviewsByClass] = useState<Record<string, SubmittedReviewData>>({})
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false)
  // Outcome of the training-summary read per class: a failed read is an error with a retry, never an empty class.
  const [summaryRead, setSummaryRead] = useState<
    { classId: string; status: 'loading' | 'ready' } | { classId: string; status: 'error'; failure: LoadFailure } | null
  >(null)
  const [summaryReload, setSummaryReload] = useState(0)

  // Hydrate enrolled classes list from real MemberPortal enrollments when not in mock mode
  useEffect(() => {
    if (env.useMockApi) return
    const timer = window.setTimeout(() => {
      const reviewTodosByClass = new Map<string, string | null | undefined>()
      for (const todo of todoItems) {
        if (todo.type.toUpperCase().includes('REVIEW')) {
          reviewTodosByClass.set(String(todo.referenceId), todo.deadline)
        }
      }

      const mapped: MemberTrainingClass[] = enrollments.map((e) => {
        const hasReviewTodo = reviewTodosByClass.has(e.classId)
        return {
          id: e.classId,
          name: e.className,
          sportName: e.sportName,
          coachName: e.coachName,
          scheduleLabel: e.scheduleRuleLabel,
          roomName: e.roomName,
          status: hasReviewTodo ? 'COMPLETED' : 'IN_PROGRESS',
          daysLeftToReview: hasReviewTodo ? 14 : 0,
          attendances: [],
          plans: [],
          results: [],
          progressNotes: [],
          messages: [],
        }
      })
      setClasses((prev) => {
        const mappedIds = new Set(mapped.map((m) => m.id))
        const mergedMapped = mapped.map((m) => {
          const existing = prev.find((p) => p.id === m.id)
          return existing ? { ...m, ...existing } : m
        })
        const extraLoaded = prev.filter((p) => !mappedIds.has(p.id))
        return [...mergedMapped, ...extraLoaded]
      })
      setSelectedClassId((prev) => prev || classId || mapped[0]?.id || '')
    }, 0)
    return () => window.clearTimeout(timer)
  }, [classId, enrollments, todoItems])

  // Fetch real GET /api/members/me/classes/{classId}/training-summary + class status for selected class
  useEffect(() => {
    if (env.useMockApi || !selectedClassId) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setSummaryRead({ classId: selectedClassId, status: 'loading' })
      void Promise.allSettled([
        getMyClassTrainingSummaryApi(selectedClassId, controller.signal),
        getPublicClassDetailApi(selectedClassId, controller.signal),
      ]).then(([summaryRes, classDetailRes]) => {
        if (controller.signal.aborted) return
        if (summaryRes.status === 'rejected' && reportAccessDenied(summaryRes.reason)) return
        if (summaryRes.status === 'rejected' && isAbortError(summaryRes.reason)) return
        const summary = summaryRes.status === 'fulfilled' ? summaryRes.value : null
        const detail = classDetailRes.status === 'fulfilled' ? classDetailRes.value : null
        if (summaryRes.status === 'rejected') {
          const failure = toLoadFailure(summaryRes.reason)
          setSummaryRead({ classId: selectedClassId, status: 'error', failure })
          // A class the member cannot open (404/403) is not added from its public data.
          if (failure.kind === 'not-found' || failure.kind === 'forbidden') return
        } else {
          setSummaryRead({ classId: selectedClassId, status: 'ready' })
        }
        if (!summary && !detail) return

        // Persist myReview from backend so "Đã đánh giá" survives F5 reloads (UC48)
        if (summary?.myReview) {
          const myRev = summary.myReview
          setReviewsByClass((prev) => ({
            ...prev,
            [selectedClassId]: {
              classRating: myRev.classRating,
              coachRating: myRev.coachRating,
              comment: myRev.comment ?? '',
              submittedAtIso: myRev.createdAt,
            },
          }))
        }

        const patch = summary ? mapSummaryToTrainingPatch(summary) : null
        const detailCompleted =
          isFinishedClassStatus(detail?.status) || Boolean(summary?.myReview)
        const daysLeft = detailCompleted
          ? computeDaysLeftToReview(detail?.endDate)
          : 0

        setClasses((prev) => {
          const exists = prev.some((c) => c.id === selectedClassId)
          if (!exists) {
            return [
              ...prev,
              {
                id: selectedClassId,
                name: detail?.name ?? `Lớp #${selectedClassId}`,
                sportName: detail?.sportName ?? 'Kinetra',
                coachName: detail?.coachName ?? 'Huấn luyện viên',
                scheduleLabel: detail
                  ? `${detail.daysOfWeek.map((d) => VN_WEEKDAY_LABELS[d] ?? `T${d}`).join(' – ')} · ${detail.startTime.slice(0, 5)}–${detail.endTime.slice(0, 5)}`
                  : '',
                roomName: detail?.roomName ?? '',
                status: detailCompleted ? 'COMPLETED' : 'IN_PROGRESS',
                daysLeftToReview: daysLeft,
                attendances: patch?.attendances ?? [],
                plans: patch?.plans ?? [],
                results: patch?.results ?? [],
                progressNotes: patch?.progressNotes ?? [],
                messages: patch?.messages ?? [],
              },
            ]
          }
          return prev.map((c) =>
            c.id === selectedClassId
              ? {
                  ...c,
                  ...(patch ?? {}),
                  ...(detail
                    ? {
                        name: detail.name || c.name,
                        coachName: detail.coachName || c.coachName,
                        roomName: detail.roomName || c.roomName,
                      }
                    : {}),
                  status: detailCompleted ? 'COMPLETED' : c.status,
                  daysLeftToReview: detailCompleted ? daysLeft : c.daysLeftToReview,
                }
              : c,
          )
        })
      })
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [selectedClassId, summaryReload])

  // The class named by the route is the class shown; no other class is substituted for it.
  const currentClass =
    classes.find((item) => item.id === selectedClassId) ?? (selectedClassId ? null : classes[0]) ?? null
  const currentSummary = summaryRead && summaryRead.classId === selectedClassId ? summaryRead : null
  const trainingReady = env.useMockApi || currentSummary?.status === 'ready'

  const unreadCount = useMemo(
    () => (currentClass ? currentClass.messages.filter((m) => !m.isRead).length : 0),
    [currentClass],
  )

  const attendanceRate = useMemo(() => {
    if (!currentClass) return null
    const graded = currentClass.attendances.filter(
      (a) => a.status === 'PRESENT' || a.status === 'LATE' || a.status === 'ABSENT',
    )
    if (graded.length === 0) return null
    const attended = graded.filter((a) => a.status === 'PRESENT' || a.status === 'LATE').length
    return Math.round((attended / graded.length) * 100)
  }, [currentClass])

  const handleMarkMessageRead = (messageId: string) => {
    if (!currentClass) return
    const updateLocal = () => {
      setClasses((prev) =>
        prev.map((cls) =>
          cls.id === currentClass.id
            ? {
                ...cls,
                messages: cls.messages.map((m) =>
                  m.id === messageId ? { ...m, isRead: true } : m,
                ),
              }
            : cls,
        ),
      )
      showToast({
        variant: 'success',
        title: 'Đã đánh dấu đã xem',
        description: 'Huấn luyện viên sẽ thấy trạng thái đã xem của bạn.',
      })
    }

    if (env.useMockApi) {
      updateLocal()
      return
    }

    void markCoachMessageReadApi(messageId)
      .then(updateLocal)
      .catch((error) => {
        showToast({
          variant: 'error',
          title: 'Không thể đánh dấu đã xem',
          description: error instanceof ApiError ? error.message : 'Vui lòng thử lại sau.',
        })
      })
  }

  const handleReviewSubmitted = (data: SubmittedReviewData) => {
    if (!currentClass) return
    const applySuccess = () => {
      setReviewsByClass((prev) => ({
        ...prev,
        [currentClass.id]: data,
      }))
      setIsReviewModalOpen(false)
      showToast({
        variant: 'success',
        title: 'Cảm ơn bạn đã đánh giá!',
        description: `Đã ghi nhận ${data.classRating}★ cho lớp và ${data.coachRating}★ cho HLV ${currentClass.coachName}.`,
      })
    }

    if (env.useMockApi) {
      applySuccess()
      return
    }

    void createClassReviewApi(currentClass.id, {
      classRating: data.classRating,
      coachRating: data.coachRating,
      comment: data.comment || undefined,
    })
      .then(applySuccess)
      .catch((error) => {
        showToast({
          variant: 'error',
          title: 'Không thể gửi đánh giá',
          description: error instanceof ApiError ? error.message : 'Vui lòng thử lại sau.',
        })
      })
  }

  if (!currentClass) {
    const summaryFailure = currentSummary?.status === 'error' ? currentSummary.failure : null
    const isRouteClassUnavailable =
      summaryFailure?.kind === 'not-found' || summaryFailure?.kind === 'forbidden'
    return (
      <MemberPortalLayout
        activeNav="my-classes"
        title="Chi Tiết Lớp Học"
        subtitle=""
        onNavigate={onNavigate}
        onLoggedOut={onLoggedOut}
      >
        {summaryFailure && !isRouteClassUnavailable ? (
          <LoadErrorState
            title="Không thể tải dữ liệu lớp học"
            message={summaryFailure.message}
            onRetry={() => setSummaryReload((key) => key + 1)}
            secondaryActionLabel="XEM LỊCH HỌC CỦA TÔI"
            onSecondaryAction={() => onNavigate(ROUTES.MEMBER.SCHEDULE)}
          />
        ) : !selectedClassId && portalReadStatus.schedule === 'error' ? (
          <LoadErrorState
            title="Không thể tải danh sách lớp của bạn"
            message="Không tải được lịch học từ máy chủ nên chưa thể hiển thị lớp. Thử lại chỉ tải lại dữ liệu."
            isRetrying={isLoadingPortalData}
            onRetry={() => void refreshPortalData()}
          />
        ) : (!selectedClassId && portalReadStatus.schedule === 'loading') ||
          (selectedClassId && !isRouteClassUnavailable) ? (
          <p role="status" className="font-sans text-[14px] text-text-secondary">
            Đang tải thông tin lớp học...
          </p>
        ) : (
          <div className="flex flex-col items-center gap-4 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-10 text-center backdrop-blur-md">
            <p className="font-sans text-[15px] text-text-secondary">
              {isRouteClassUnavailable
                ? 'Không tìm thấy lớp học này trong danh sách lớp của bạn.'
                : 'Bạn chưa có lớp học nào đang tham gia hoặc đã hoàn thành.'}
            </p>
            <Button
              type="button"
              variant="primary"
              onClick={() => onNavigate(isRouteClassUnavailable ? ROUTES.MEMBER.SCHEDULE : ROUTES.PUBLIC.CLASSES)}
            >
              {isRouteClassUnavailable ? 'XEM LỊCH HỌC CỦA TÔI' : 'KHÁM PHÁ & ĐĂNG KÝ LỚP'}
            </Button>
          </div>
        )}
      </MemberPortalLayout>
    )
  }

  const existingReview = reviewsByClass[currentClass.id]

  return (
    <MemberPortalLayout
      activeNav="my-classes"
      title="Chi Tiết Lớp Học"
      subtitle=""
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      {/* Class Switcher Row (UC47 Step 1) */}
      <section className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
        {classes.map((cls, idx) => {
          const isSelected = cls.id === currentClass.id
          const clsUnread = cls.messages.filter((m) => !m.isRead).length
          const isCompleted = cls.status === 'COMPLETED'
          const hasReview = Boolean(reviewsByClass[cls.id])

          return (
            <motion.div
              key={cls.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, delay: idx * 0.04, ease: [0.22, 1, 0.36, 1] }}
              onClick={() => setSelectedClassId(cls.id)}
              className={`flex h-full cursor-pointer flex-col justify-between gap-2.5 rounded-[8px] border p-4 backdrop-blur-md transition-colors ${
                isSelected
                  ? 'border-[#ff7a00]/60 bg-[#121318]/90 ring-1 ring-[#ff7a00]/20'
                  : 'border-white/[0.08] bg-[#0e0e12]/90 hover:border-white/[0.16]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusDot
                  tone={isCompleted ? 'muted' : isNotStarted(cls) ? 'info' : 'success'}
                  label={isCompleted ? 'Đã kết thúc' : isNotStarted(cls) ? 'Chưa khai giảng' : 'Đang học'}
                  className="shrink-0 whitespace-nowrap"
                />
                <div className="flex shrink-0 items-center gap-2">
                  {clsUnread > 0 ? (
                    <span className="whitespace-nowrap rounded-md border border-[#ff7a00]/30 bg-[#ff7a00]/15 px-2 py-0.5 font-sans text-[11px] font-semibold tabular-nums text-[#ff7a00]">
                      {clsUnread} tin chưa xem
                    </span>
                  ) : null}
                  {isCompleted ? (
                    <Button
                      type="button"
                      variant={hasReview ? 'secondary' : 'primary'}
                      onClick={(e) => {
                        e.stopPropagation()
                        setSelectedClassId(cls.id)
                        setIsReviewModalOpen(true)
                      }}
                    >
                      {hasReview ? 'XEM ĐÁNH GIÁ' : 'ĐÁNH GIÁ LỚP'}
                    </Button>
                  ) : null}
                </div>
              </div>

              <div>
                <h2 className="font-display text-[18px] font-bold leading-snug tracking-[-0.01em] text-text-primary">
                  {cls.name}
                </h2>
                <p className="mt-1 font-sans text-[12.5px] tabular-nums text-text-secondary">
                  {formatCoachLabel(cls.coachName)} · {cls.scheduleLabel} · {cls.roomName}
                </p>
                {isNotStarted(cls) ? (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <p className="font-sans text-[12px] leading-[1.5] text-text-muted">
                      Lớp chưa khai giảng nên vẫn hủy được. Đăng ký đã thanh toán và hủy đủ sớm (theo thời hạn
                      trung tâm cấu hình, mặc định 24 giờ trước buổi đầu tiên) được hoàn 100%.
                    </p>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={(e) => {
                        e.stopPropagation()
                        onNavigate(ROUTES.MEMBER.SCHEDULE)
                      }}
                    >
                      HỦY ĐĂNG KÝ TẠI LỊCH HỌC
                    </Button>
                  </div>
                ) : null}
              </div>
            </motion.div>
          )
        })}
      </section>

      {/* 5 Training Tabs (UC47 Step 2) */}
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.26, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col gap-5 rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-5 backdrop-blur-md sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'attendance', label: 'Điểm danh' },
                { id: 'plans', label: `Kế hoạch${trainingReady ? ` (${currentClass.plans.length})` : ''}` },
                { id: 'results', label: `Kết quả${trainingReady ? ` (${currentClass.results.length})` : ''}` },
                { id: 'notes', label: `Nhận xét${trainingReady ? ` (${currentClass.progressNotes.length})` : ''}` },
                {
                  id: 'messages',
                  label: `Tin & BTVN${trainingReady ? ` (${currentClass.messages.length})` : ''}${unreadCount > 0 ? ` · ${unreadCount} mới` : ''}`,
                },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`cursor-pointer whitespace-nowrap rounded-[6px] border px-3 py-1.5 font-sans text-[13px] tabular-nums transition-colors ${
                    active
                      ? 'border-[#ff7a00] bg-[#ff7a00] font-semibold text-text-inverse'
                      : 'border-white/[0.08] bg-[#0b0d12]/80 font-medium text-text-secondary hover:border-white/[0.16] hover:text-text-primary'
                  }`}
                >
                  {tab.label}
                </button>
              )
            })}
          </div>

          <Button
            type="button"
            variant="secondary"
            onClick={() => onNavigate(ROUTES.PUBLIC.CLASS_DETAIL, { classId: currentClass.id })}
          >
            XEM ĐỀ CƯƠNG LỚP
          </Button>
        </div>

        {currentSummary?.status === 'error' ? (
          <LoadErrorState
            title="Không thể tải dữ liệu đào tạo của lớp"
            message={currentSummary.failure.message}
            onRetry={() => setSummaryReload((key) => key + 1)}
          />
        ) : !trainingReady ? (
          <p role="status" className="font-sans text-[14px] text-text-secondary">
            Đang tải dữ liệu đào tạo của lớp...
          </p>
        ) : null}

        {/* TAB 1: ATTENDANCE */}
        {trainingReady && activeTab === 'attendance' && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.07] bg-white/[0.02] px-5 py-3.5">
              <span className="font-sans text-[13px] text-text-secondary">
                Tỷ lệ tham gia các buổi đã chốt của lớp{' '}
                <strong className="text-text-primary">{currentClass.name}</strong>
              </span>
              <span className="whitespace-nowrap font-display text-[22px] font-bold tabular-nums text-status-success">
                {attendanceRate !== null ? (
                  <>
                    <AnimatedNumber value={attendanceRate} suffix="%" /> Có mặt
                  </>
                ) : (
                  'Chưa có buổi điểm danh'
                )}
              </span>
            </div>

            <PaginatedRows key={currentClass.id} rows={currentClass.attendances}>
              {(pageRows) => (
                <div className="flex flex-col divide-y divide-white/[0.06]">
                  {pageRows.map((row) => {
                    const badge = getAttendanceBadge(row.status)
                    return (
                      <div
                        key={row.sessionNumber}
                        className="flex flex-wrap items-center justify-between gap-3 py-3 font-sans text-[13px]"
                      >
                        <div className="flex items-center gap-4">
                          <span className="w-[74px] font-semibold tabular-nums text-brand-orange">
                            Buổi {String(row.sessionNumber).padStart(2, '0')}
                          </span>
                          <span className="tabular-nums text-text-primary">
                            {getVnWeekdayLabel(row.dateIso)
                              ? `${getVnWeekdayLabel(row.dateIso)}, ${formatDateVn(row.dateIso)}`
                              : formatDateVn(row.dateIso)}
                          </span>
                          <span className="tabular-nums text-text-muted">{row.timeRange}</span>
                        </div>
                        <StatusDot tone={badge.tone} label={badge.label} />
                      </div>
                    )
                  })}
                </div>
              )}
            </PaginatedRows>
          </div>
        )}

        {/* TAB 2: TRAINING PLANS */}
        {trainingReady && activeTab === 'plans' && (
          <div className="flex flex-col gap-4">
            {currentClass.plans.length === 0 ? (
              <p className="font-sans text-[14px] text-text-secondary">
                Chưa có dữ liệu kế hoạch tập.
              </p>
            ) : (
              currentClass.plans.map((plan) => (
                <article
                  key={plan.id}
                  className="flex flex-col gap-3.5 rounded-[8px] border border-white/[0.08] bg-[#121318]/80 p-5"
                >
                  <div className="flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span
                          className={`font-sans text-[12px] font-medium ${
                            plan.scope === 'MEMBER' ? 'text-[#ff7a00]' : 'text-text-secondary'
                          }`}
                        >
                          {plan.scope === 'MEMBER' ? 'Kế hoạch cá nhân' : 'Kế hoạch cả lớp'}
                        </span>
                        <span aria-hidden="true" className="text-white/20">
                          ·
                        </span>
                        <span className="inline-flex items-center rounded-md border border-[#ff7a00]/30 bg-[#ff7a00]/12 px-1.5 py-0.5 font-display text-[11px] font-bold uppercase tabular-nums text-[#ff7a00]">
                          V{plan.versionNo}
                        </span>
                        <span aria-hidden="true" className="text-white/20">
                          ·
                        </span>
                        <span className="font-sans text-[12px] tabular-nums text-text-muted">
                          Hiệu lực {formatDateVn(plan.effectiveDateIso)}
                        </span>
                      </div>
                      <span className="font-sans text-[11.5px] tabular-nums text-text-muted">
                        Cập nhật {formatDateVn(plan.updatedAtIso)}
                      </span>
                    </div>
                    <h3 className="font-display text-[18px] font-bold leading-snug tracking-[-0.01em] text-text-primary">
                      {plan.title}
                    </h3>
                  </div>

                  <TrainingPlanContentView content={plan.content} />
                </article>
              ))
            )}
          </div>
        )}

        {/* TAB 3: SESSION RESULTS */}
        {trainingReady && activeTab === 'results' && (
          <div className="flex flex-col gap-3.5">
            {currentClass.results.length === 0 ? (
              <p className="font-sans text-[14px] text-text-secondary">Chưa có dữ liệu kết quả buổi.</p>
            ) : (
              <PaginatedRows key={currentClass.id} rows={currentClass.results}>
                {(pageRows) =>
                  pageRows.map((res) => (
                    <article
                      key={res.sessionNumber}
                      className="flex flex-col gap-2.5 rounded-lg border border-white/[0.07] bg-white/[0.02] p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-sans text-[13px] font-semibold tabular-nums text-brand-orange">
                          Buổi {String(res.sessionNumber).padStart(2, '0')}
                          {res.dateIso ? ` · ${formatDateVn(res.dateIso)}` : ''}
                        </span>
                        <StatusDot tone="success" label={res.completionLevel} />
                      </div>
                      <p className="font-sans text-[14px] text-text-secondary">{res.note}</p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {res.metrics.map((m) => (
                          <span
                            key={m.name}
                            className="rounded-md border border-white/[0.08] bg-[#0b0d12] px-3 py-1 font-sans text-[12px] tabular-nums text-text-primary"
                          >
                            {m.name}: <strong className="text-brand-orange">{m.value}</strong> {m.unit}
                          </span>
                        ))}
                      </div>
                    </article>
                  ))
                }
              </PaginatedRows>
            )}
          </div>
        )}

        {/* TAB 4: PROGRESS NOTES */}
        {trainingReady && activeTab === 'notes' && (
          <div className="flex flex-col gap-3">
            {currentClass.progressNotes.length === 0 ? (
              <p className="font-sans text-[14px] text-text-secondary">Chưa có nhận xét tiến độ.</p>
            ) : (
              <PaginatedRows key={currentClass.id} rows={currentClass.progressNotes}>
                {(pageRows) =>
                  pageRows.map((note) => (
                    <article
                      key={note.id}
                      className="flex flex-col gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.02] p-4"
                    >
                      <div className="flex items-center justify-between font-sans text-[12px]">
                        <span className="font-semibold text-brand-orange">{formatCoachLabel(note.coachName)}</span>
                        <span className="tabular-nums text-text-muted">{formatDateVn(note.dateIso)}</span>
                      </div>
                      <p className="font-sans text-[14px] leading-[1.6] text-text-primary">
                        {note.content}
                      </p>
                    </article>
                  ))
                }
              </PaginatedRows>
            )}
          </div>
        )}

        {/* TAB 5: COACH MESSAGES & HOMEWORK */}
        {trainingReady && activeTab === 'messages' && (
          <div className="flex flex-col gap-3.5">
            {currentClass.messages.length === 0 ? (
              <p className="font-sans text-[14px] text-text-secondary">
                Chưa có tin nhắn hay bài tập về nhà nào từ Huấn luyện viên.
              </p>
            ) : (
              currentClass.messages.map((msg) => (
                <article
                  key={msg.id}
                  className={`flex flex-col gap-2.5 rounded-lg border p-5 ${
                    msg.isRead
                      ? 'border-white/[0.07] bg-white/[0.02]'
                      : 'border-brand-orange/50 bg-brand-orange/[0.06]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {msg.isHomework ? (
                        <span className="rounded-md bg-brand-orange px-2.5 py-0.5 font-sans text-[11px] font-bold text-text-inverse uppercase">
                          BÀI TẬP VỀ NHÀ
                        </span>
                      ) : (
                        <span className="rounded-md border border-white/[0.09] bg-[#0b0d12] px-2.5 py-0.5 font-sans text-[11px] font-semibold text-text-secondary uppercase">
                          THÔNG BÁO LỚP
                        </span>
                      )}
                      {msg.dueDateIso ? (
                        <span className="font-sans text-[12px] font-medium tabular-nums text-brand-orange">
                          Hạn: {formatDateVn(msg.dueDateIso)}
                        </span>
                      ) : null}
                    </div>
                    <span className="font-sans text-[12px] tabular-nums text-text-muted">
                      {formatDateVn(msg.sentAtIso)} · {formatCoachLabel(msg.coachName)}
                    </span>
                  </div>

                  <h3 className="font-display text-[19px] font-bold text-text-primary">
                    {msg.title}
                  </h3>
                  <p className="font-sans text-[14px] leading-[1.6] text-text-secondary">
                    {msg.content}
                  </p>

                  <div className="flex items-center justify-between pt-1">
                    <StatusDot
                      tone={msg.isRead ? 'success' : 'orange'}
                      label={msg.isRead ? 'Đã xem' : 'Chưa xem'}
                    />
                    {!msg.isRead ? (
                      <Button
                        type="button"
                        variant="primary"
                        onClick={() => handleMarkMessageRead(msg.id)}
                      >
                        ĐÁNH DẤU ĐÃ XEM
                      </Button>
                    ) : null}
                  </div>
                </article>
              ))
            )}
          </div>
        )}
      </motion.section>

      <ClassReviewModal
        key={`${currentClass.id}:${existingReview?.submittedAtIso ?? 'new'}`}
        open={isReviewModalOpen}
        className={currentClass.name}
        coachName={currentClass.coachName}
        coachChangedDuringClass={currentClass.coachChangedDuringClass}
        daysLeftToReview={currentClass.daysLeftToReview}
        existingReview={existingReview}
        onClose={() => setIsReviewModalOpen(false)}
        onSubmit={handleReviewSubmitted}
      />
    </MemberPortalLayout>
  )
}
