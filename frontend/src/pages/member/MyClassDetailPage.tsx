import { useEffect, useMemo, useState } from 'react'
import { StatusDot } from '@/components/domain/StatusDot'
import { Button } from '@/components/ui/Button'
import { env } from '@/config/env'
import { ROUTES } from '@/config/routes'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import {
  createClassReviewApi,
  getMyClassTrainingSummaryApi,
  markCoachMessageReadApi,
  type BackendMemberClassTrainingSummaryDto,
} from '@/features/training/api/trainingApi'
import {
  ClassReviewModal,
  type SubmittedReviewData,
} from '@/features/training/components/ClassReviewModal'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { useToast } from '@/hooks/useToast'
import { MemberPortalLayout } from '@/layouts/DashboardLayout/MemberPortalLayout'
import { ApiError } from '@/lib/http/httpClient'
import { formatDateVn } from '@/utils/date'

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

function mapSummaryToTrainingPatch(
  summary: BackendMemberClassTrainingSummaryDto,
): Pick<MemberTrainingClass, 'attendances' | 'plans' | 'results' | 'progressNotes' | 'messages'> {
  return {
    attendances: (summary.attendances ?? []).map((a) => {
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
      return {
        sessionNumber: a.seqNo,
        dateIso: a.startsAt.slice(0, 10),
        timeRange: a.startsAt.slice(11, 16),
        status,
      }
    }),
    plans: (summary.trainingPlans ?? []).map((p) => ({
      id: String(p.id),
      title: p.title,
      versionNo: p.currentVersionNo,
      scope: p.scope.toUpperCase() === 'MEMBER' ? 'MEMBER' : 'CLASS',
      effectiveDateIso: p.effectiveDate,
      updatedAtIso: p.createdAt.slice(0, 10),
      content: p.content,
    })),
    results: (summary.results ?? []).map((r) => ({
      sessionNumber: r.seqNo,
      dateIso: '',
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
      dateIso: n.createdAt.slice(0, 10),
      coachName: n.coachName,
      content: n.content,
    })),
    messages: (summary.messages ?? []).map((m) => ({
      id: String(m.id),
      title: m.title,
      content: m.content,
      isHomework: m.isHomework,
      dueDateIso: m.dueDate ?? undefined,
      sentAtIso: m.sentAt.slice(0, 10),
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
  const { enrollments } = useMemberPortal()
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

  // Hydrate enrolled classes list from real MemberPortal enrollments when not in mock mode
  useEffect(() => {
    if (env.useMockApi) return
    const timer = window.setTimeout(() => {
      const mapped: MemberTrainingClass[] = enrollments.map((e) => ({
        id: e.classId,
        name: e.className,
        sportName: e.sportName,
        coachName: e.coachName,
        scheduleLabel: e.scheduleRuleLabel,
        roomName: e.roomName,
        status: 'IN_PROGRESS',
        daysLeftToReview: 0,
        attendances: [],
        plans: [],
        results: [],
        progressNotes: [],
        messages: [],
      }))
      setClasses((prev) =>
        mapped.map((m) => {
          const existing = prev.find((p) => p.id === m.id)
          return existing ? { ...m, ...existing } : m
        }),
      )
      setSelectedClassId((prev) => prev || classId || mapped[0]?.id || '')
    }, 0)
    return () => window.clearTimeout(timer)
  }, [classId, enrollments])

  // Fetch real GET /api/members/me/classes/{classId}/training-summary for selected class
  useEffect(() => {
    if (env.useMockApi || !selectedClassId) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void getMyClassTrainingSummaryApi(selectedClassId, controller.signal)
        .then((summary) => {
          const patch = mapSummaryToTrainingPatch(summary)
          setClasses((prev) => {
            const exists = prev.some((c) => c.id === selectedClassId)
            if (!exists) {
              return [
                ...prev,
                {
                  id: selectedClassId,
                  name: `Lớp #${selectedClassId}`,
                  sportName: 'Kinetra',
                  coachName: 'Huấn luyện viên',
                  scheduleLabel: '',
                  roomName: '',
                  status: 'IN_PROGRESS',
                  daysLeftToReview: 0,
                  ...patch,
                },
              ]
            }
            return prev.map((c) => (c.id === selectedClassId ? { ...c, ...patch } : c))
          })
        })
        .catch(() => {
          // keep empty state if class has no training summary yet
        })
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [selectedClassId])

  const currentClass =
    classes.find((item) => item.id === selectedClassId) ?? classes[0] ?? null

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
        description: 'Huấn luyện viên sẽ thấy trạng thái đã xem của bạn (UC47).',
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
    return (
      <MemberPortalLayout
        activeNav="my-classes"
        title="LỚP CỦA TÔI & TIẾN ĐỘ TẬP LUYỆN"
        subtitle="Theo dõi điểm danh, kế hoạch tập luyện, kết quả từng buổi, nhận xét tiến độ và tin nhắn từ Huấn luyện viên."
        onNavigate={onNavigate}
        onLoggedOut={onLoggedOut}
      >
        <div className="flex flex-col items-center gap-4 rounded-[4px] border border-border-subtle bg-bg-elevated p-10 text-center">
          <p className="font-sans text-[15px] text-text-secondary">
            Bạn chưa có lớp học nào đang tham gia hoặc đã hoàn thành.
          </p>
          <Button type="button" variant="primary" onClick={() => onNavigate(ROUTES.PUBLIC.CLASSES)}>
            KHÁM PHÁ & ĐĂNG KÝ LỚP
          </Button>
        </div>
      </MemberPortalLayout>
    )
  }

  const existingReview = reviewsByClass[currentClass.id]

  return (
    <MemberPortalLayout
      activeNav="my-classes"
      title="LỚP CỦA TÔI & TIẾN ĐỘ TẬP LUYỆN"
      subtitle="Theo dõi điểm danh, kế hoạch tập hiện hành, kết quả từng buổi, nhận xét và bài tập về nhà từ Huấn luyện viên."
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      {/* Class Switcher Row (UC47 Step 1) */}
      <section className="grid grid-cols-1 gap-[16px] md:grid-cols-2">
        {classes.map((cls) => {
          const isSelected = cls.id === currentClass.id
          const clsUnread = cls.messages.filter((m) => !m.isRead).length
          const isCompleted = cls.status === 'COMPLETED'
          const hasReview = Boolean(reviewsByClass[cls.id])

          return (
            <div
              key={cls.id}
              onClick={() => setSelectedClassId(cls.id)}
              className={`flex cursor-pointer flex-col justify-between gap-3 rounded-[4px] border p-[20px] transition-colors ${
                isSelected
                  ? 'border-brand-orange bg-[rgba(255,122,0,0.08)]'
                  : 'border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] hover:border-border-strong'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusDot
                  tone={isCompleted ? 'muted' : 'success'}
                  label={isCompleted ? 'Đã kết thúc' : 'Đang học'}
                />
                <div className="flex items-center gap-2">
                  {clsUnread > 0 ? (
                    <span className="rounded-[3px] bg-brand-orange px-2 py-0.5 font-sans text-[11px] font-bold text-text-inverse">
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
                      {hasReview ? 'XEM ĐÁNH GIÁ' : 'ĐÁNH GIÁ LỚP (M09)'}
                    </Button>
                  ) : null}
                </div>
              </div>

              <div>
                <h2 className="font-display text-[20px] font-bold text-text-primary">{cls.name}</h2>
                <p className="mt-1 font-sans text-[13px] text-text-secondary">
                  Coach {cls.coachName} · {cls.scheduleLabel} · {cls.roomName}
                </p>
              </div>
            </div>
          )
        })}
      </section>

      {/* 5 Training Tabs (UC47 Step 2) */}
      <section className="flex flex-col gap-[20px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[24px] backdrop-blur-[8px]">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border-divider pb-[14px]">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'attendance', label: 'Điểm danh' },
                { id: 'plans', label: `Kế hoạch (${currentClass.plans.length})` },
                { id: 'results', label: `Kết quả (${currentClass.results.length})` },
                { id: 'notes', label: `Nhận xét (${currentClass.progressNotes.length})` },
                {
                  id: 'messages',
                  label: `Tin & BTVN (${currentClass.messages.length})${unreadCount > 0 ? ` · ${unreadCount} mới` : ''}`,
                },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`cursor-pointer rounded-[4px] border px-3.5 py-2 font-sans text-[12px] font-semibold uppercase transition-colors ${
                    active
                      ? 'border-brand-orange bg-brand-orange text-text-inverse'
                      : 'border-border-subtle bg-[#121212] text-text-secondary hover:text-text-primary'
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

        {/* TAB 1: ATTENDANCE */}
        {activeTab === 'attendance' && (
          <div className="flex flex-col gap-[16px]">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-border-subtle bg-[#0e0e0e] px-5 py-3.5">
              <span className="font-sans text-[13px] text-text-secondary">
                Tỷ lệ tham gia các buổi đã chốt của lớp{' '}
                <strong className="text-text-primary">{currentClass.name}</strong>
              </span>
              <span className="font-display text-[22px] font-bold text-status-success">
                {attendanceRate !== null ? `${attendanceRate}% Có mặt` : 'Chưa có buổi điểm danh'}
              </span>
            </div>

            <div className="flex flex-col divide-y divide-border-divider">
              {currentClass.attendances.map((row) => {
                const badge = getAttendanceBadge(row.status)
                return (
                  <div
                    key={row.sessionNumber}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 font-sans text-[13px]"
                  >
                    <div className="flex items-center gap-4">
                      <span className="w-[74px] font-semibold text-brand-orange">
                        Buổi {String(row.sessionNumber).padStart(2, '0')}
                      </span>
                      <span className="text-text-primary">{formatDateVn(row.dateIso)}</span>
                      <span className="text-text-muted">{row.timeRange}</span>
                    </div>
                    <StatusDot tone={badge.tone} label={badge.label} />
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* TAB 2: TRAINING PLANS */}
        {activeTab === 'plans' && (
          <div className="grid grid-cols-1 gap-[18px] lg:grid-cols-2">
            {currentClass.plans.length === 0 ? (
              <p className="font-sans text-[14px] text-text-secondary">Chưa có dữ liệu kế hoạch tập.</p>
            ) : (
              currentClass.plans.map((plan) => (
                <article
                  key={plan.id}
                  className="flex flex-col gap-[10px] rounded-[4px] border border-border-strong bg-[#0e0e0e] p-[22px]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-[3px] px-2.5 py-0.5 font-sans text-[11px] font-semibold uppercase ${
                        plan.scope === 'MEMBER'
                          ? 'bg-brand-orange/20 text-brand-orange'
                          : 'bg-white/10 text-text-secondary'
                      }`}
                    >
                      {plan.scope === 'MEMBER' ? 'Kế hoạch cá nhân' : 'Kế hoạch cả lớp'} · v
                      {plan.versionNo}
                    </span>
                    <span className="font-sans text-[12px] text-text-muted">
                      Hiệu lực: {formatDateVn(plan.effectiveDateIso)}
                    </span>
                  </div>
                  <h3 className="font-display text-[19px] font-bold text-text-primary">
                    {plan.title}
                  </h3>
                  <p className="font-sans text-[13px] leading-[1.6] text-text-secondary">
                    {plan.content}
                  </p>
                  <p className="font-sans text-[11px] text-text-muted">
                    Cập nhật lần cuối: {formatDateVn(plan.updatedAtIso)}
                  </p>
                </article>
              ))
            )}
          </div>
        )}

        {/* TAB 3: SESSION RESULTS */}
        {activeTab === 'results' && (
          <div className="flex flex-col gap-[14px]">
            {currentClass.results.length === 0 ? (
              <p className="font-sans text-[14px] text-text-secondary">Chưa có dữ liệu kết quả buổi.</p>
            ) : (
              currentClass.results.map((res) => (
                <article
                  key={res.sessionNumber}
                  className="flex flex-col gap-[10px] rounded-[4px] border border-border-subtle bg-[#0e0e0e] p-[20px]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-sans text-[13px] font-semibold text-brand-orange">
                      Buổi {String(res.sessionNumber).padStart(2, '0')} · {formatDateVn(res.dateIso)}
                    </span>
                    <StatusDot tone="success" label={res.completionLevel} />
                  </div>
                  <p className="font-sans text-[14px] text-text-secondary">{res.note}</p>
                  <div className="flex flex-wrap gap-2.5 pt-1">
                    {res.metrics.map((m) => (
                      <span
                        key={m.name}
                        className="rounded-[3px] border border-border-strong bg-bg-elevated px-3 py-1 font-sans text-[12px] text-text-primary"
                      >
                        {m.name}: <strong className="text-brand-orange">{m.value}</strong> {m.unit}
                      </span>
                    ))}
                  </div>
                </article>
              ))
            )}
          </div>
        )}

        {/* TAB 4: PROGRESS NOTES */}
        {activeTab === 'notes' && (
          <div className="flex flex-col gap-[12px]">
            {currentClass.progressNotes.length === 0 ? (
              <p className="font-sans text-[14px] text-text-secondary">Chưa có nhận xét tiến độ.</p>
            ) : (
              currentClass.progressNotes.map((note) => (
                <article
                  key={note.id}
                  className="flex flex-col gap-1.5 rounded-[4px] border border-border-subtle bg-[#0e0e0e] p-[18px]"
                >
                  <div className="flex items-center justify-between font-sans text-[12px]">
                    <span className="font-semibold text-brand-orange">Coach {note.coachName}</span>
                    <span className="text-text-muted">{formatDateVn(note.dateIso)}</span>
                  </div>
                  <p className="font-sans text-[14px] leading-[1.6] text-text-primary">
                    {note.content}
                  </p>
                </article>
              ))
            )}
          </div>
        )}

        {/* TAB 5: COACH MESSAGES & HOMEWORK */}
        {activeTab === 'messages' && (
          <div className="flex flex-col gap-[14px]">
            {currentClass.messages.length === 0 ? (
              <p className="font-sans text-[14px] text-text-secondary">
                Chưa có tin nhắn hay bài tập về nhà nào từ Huấn luyện viên.
              </p>
            ) : (
              currentClass.messages.map((msg) => (
                <article
                  key={msg.id}
                  className={`flex flex-col gap-2.5 rounded-[4px] border p-[20px] ${
                    msg.isRead
                      ? 'border-border-subtle bg-[#0e0e0e]'
                      : 'border-brand-orange/60 bg-brand-orange/5'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {msg.isHomework ? (
                        <span className="rounded-[3px] bg-brand-orange px-2.5 py-0.5 font-sans text-[11px] font-bold text-text-inverse uppercase">
                          BÀI TẬP VỀ NHÀ
                        </span>
                      ) : (
                        <span className="rounded-[3px] border border-border-strong bg-bg-elevated px-2.5 py-0.5 font-sans text-[11px] font-semibold text-text-secondary uppercase">
                          THÔNG BÁO LỚP
                        </span>
                      )}
                      {msg.dueDateIso ? (
                        <span className="font-sans text-[12px] font-medium text-brand-orange">
                          Hạn: {formatDateVn(msg.dueDateIso)}
                        </span>
                      ) : null}
                    </div>
                    <span className="font-sans text-[12px] text-text-muted">
                      {formatDateVn(msg.sentAtIso)} · Coach {msg.coachName}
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
      </section>

      <ClassReviewModal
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
