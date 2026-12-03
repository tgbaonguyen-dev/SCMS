import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/config/routes'
import { useLogout } from '@/features/auth/hooks/useLogout'
import { USER_ROLE, type LogoutReason } from '@/features/auth/types/auth.types'
import {
  getClassMessagesApi,
  getCoachReviewSummaryApi,
  getSessionAttendancesApi,
  getSessionResultsApi,
  listStaffClassesWithDetailsApi,
  saveSessionAttendancesApi,
  saveSessionResultsApi,
  type CoachReviewSummaryDto,
  type StaffClassDetailDto,
} from '@/features/training/api/staffTrainingApi'
import type {
  BackendCoachMessageDto,
  BackendSessionResultMetricDto,
} from '@/features/training/api/trainingApi'
import { SendClassMessageModal } from '@/features/training/components/SendClassMessageModal'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { CoachPortalLayout } from '@/layouts/DashboardLayout/CoachPortalLayout'
import { DashboardLayout, type DashboardNavItem } from '@/layouts/DashboardLayout/DashboardLayout'
import { managerManagementNav } from '@/pages/manager/managerManagementNav'

export interface SessionTrainingWorkspacePageProps {
  mode?: 'coach' | 'reception'
  initialClassId?: string
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

type SessionStepTab = 'attendance' | 'results' | 'messages'
type AttendanceStatusValue = 'PRESENT' | 'LATE' | 'ABSENT'

interface AttendanceDraftRow {
  memberId: number
  memberName: string
  memberCode: string
  status: AttendanceStatusValue
  note: string
}

interface ResultDraftRow {
  memberId: number
  memberName: string
  completionLevel: number
  notes: string
  metrics: BackendSessionResultMetricDto[]
}

function formatVnDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

/**
 * Screen: C03 (Coach/Manager) & R09 (Receptionist on-behalf)
 * UC42, UC43, UC46 — Seamless 1-screen session workflow:
 * Attendance -> Session Results (1-5 + dynamic metrics) -> Send Homework/Message (C07 modal).
 */
export function SessionTrainingWorkspacePage({
  mode = 'coach',
  initialClassId,
  onNavigate,
  onLoggedOut,
}: SessionTrainingWorkspacePageProps) {
  const { session } = useAuth()
  const { logout, isLoggingOut } = useLogout({ onLoggedOut })
  const { showToast } = useToast()

  const role = session?.user.role ?? USER_ROLE.Coach
  const isReceptionOnly = mode === 'reception' || role === USER_ROLE.Receptionist
  const isManager = role === USER_ROLE.Manager

  const [classes, setClasses] = useState<StaffClassDetailDto[]>([])
  const [selectedClassId, setSelectedClassId] = useState<string>(initialClassId ?? '')
  const [selectedSessionId, setSelectedSessionId] = useState<string>('')
  const [activeStep, setActiveStep] = useState<SessionStepTab>('attendance')

  // Step 1: Attendance state
  const [attendanceEditable, setAttendanceEditable] = useState(true)
  const [attendanceRows, setAttendanceRows] = useState<AttendanceDraftRow[]>([])
  const [attendanceOverrideReason, setAttendanceOverrideReason] = useState('')
  const [isSavingAttendance, setIsSavingAttendance] = useState(false)

  // Step 2: Results state
  const [resultsEditable, setResultsEditable] = useState(true)
  const [resultRows, setResultRows] = useState<ResultDraftRow[]>([])
  const [resultsOverrideReason, setResultsOverrideReason] = useState('')
  const [isSavingResults, setIsSavingResults] = useState(false)

  // Step 3: Messages & Homework (C07)
  const [messages, setMessages] = useState<BackendCoachMessageDto[]>([])
  const [isMessageModalOpen, setIsMessageModalOpen] = useState(false)

  // Coach anonymous review summary
  const [reviewSummary, setReviewSummary] = useState<CoachReviewSummaryDto | null>(null)

  const [isLoading, setIsLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  // Load classes once
  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setIsLoading(true)
      const coachId = role === USER_ROLE.Coach ? session?.user.id : undefined
      void listStaffClassesWithDetailsApi(coachId, controller.signal)
        .then((list) => {
          if (!controller.signal.aborted) {
            setClasses(list)
            const firstClass =
              (initialClassId ? list.find((c) => String(c.id) === initialClassId) : undefined) ??
              list[0]
            if (firstClass) {
              setSelectedClassId(String(firstClass.id))
              if (firstClass.sessions[0]) {
                setSelectedSessionId(String(firstClass.sessions[0].id))
              }
            }
          }
        })
        .catch((err) => {
          if (!controller.signal.aborted) {
            setErrorMsg(err instanceof Error ? err.message : 'Không thể tải danh sách lớp học.')
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setIsLoading(false)
        })
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [initialClassId, role, session])

  const selectedClass = useMemo(
    () => classes.find((c) => String(c.id) === selectedClassId) ?? null,
    [classes, selectedClassId],
  )

  const loadSessionData = useCallback(
    async (signal?: AbortSignal) => {
      if (!selectedSessionId || !selectedClassId) return
      setErrorMsg(null)
      try {
        const attRes = await getSessionAttendancesApi(selectedSessionId, signal)
        if (!signal?.aborted) {
          setAttendanceEditable(attRes.isEditable)
          setAttendanceRows(
            attRes.items.map((item) => ({
              memberId: item.memberId,
              memberName: item.memberName,
              memberCode: item.memberCode ?? `HV-${item.memberId}`,
              status:
                item.status === 'LATE' || item.status === 'ABSENT' ? item.status : 'PRESENT',
              note: '',
            })),
          )
        }

        if (!isReceptionOnly) {
          const [resData, msgData] = await Promise.all([
            getSessionResultsApi(selectedSessionId, signal),
            getClassMessagesApi(selectedClassId, { page: 1, pageSize: 20 }, signal),
          ])
          if (!signal?.aborted) {
            setResultsEditable(resData.isEditable)
            setResultRows(
              resData.items.map((item) => ({
                memberId: item.memberId,
                memberName: item.memberName,
                completionLevel: item.completionLevel ?? 4,
                notes: item.notes ?? '',
                metrics: item.metrics ?? [],
              })),
            )
            setMessages(msgData.items ?? [])
          }

          if (role === USER_ROLE.Coach) {
            void getCoachReviewSummaryApi(selectedClassId, signal)
              .then((summary) => {
                if (!signal?.aborted) setReviewSummary(summary)
              })
              .catch(() => {
                // ignore if no reviews yet
              })
          }
        }
      } catch (err) {
        if (!signal?.aborted) {
          setErrorMsg(err instanceof Error ? err.message : 'Không thể tải dữ liệu buổi học.')
        }
      }
    },
    [isReceptionOnly, role, selectedClassId, selectedSessionId],
  )

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void loadSessionData(controller.signal)
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [loadSessionData])

  const handleClassSelect = (nextClassId: string) => {
    setSelectedClassId(nextClassId)
    const cls = classes.find((c) => String(c.id) === nextClassId)
    setSelectedSessionId(cls?.sessions[0] ? String(cls.sessions[0].id) : '')
  }

  const handleSaveAttendance = async () => {
    if (!selectedSessionId) return
    if (!attendanceEditable && isManager && !attendanceOverrideReason.trim()) {
      setErrorMsg('Quá hạn chốt 23:59 ngày học (BR-12): Quản lý bắt buộc nhập lý do sửa điểm danh.')
      return
    }
    setIsSavingAttendance(true)
    setErrorMsg(null)
    try {
      await saveSessionAttendancesApi(selectedSessionId, {
        items: attendanceRows.map((r) => ({
          memberId: r.memberId,
          status: r.status,
          note: r.note.trim() || undefined,
        })),
        overrideReason: !attendanceEditable ? attendanceOverrideReason.trim() : undefined,
      })
      showToast({
        variant: 'success',
        title: 'Đã lưu điểm danh buổi học',
        description: `Cập nhật trạng thái điểm danh cho ${attendanceRows.length} học viên.`,
      })
      if (!isReceptionOnly) {
        // Reload results so newly marked PRESENT/LATE students appear in step 2
        const resData = await getSessionResultsApi(selectedSessionId)
        setResultsEditable(resData.isEditable)
        setResultRows(
          resData.items.map((item) => ({
            memberId: item.memberId,
            memberName: item.memberName,
            completionLevel: item.completionLevel ?? 4,
            notes: item.notes ?? '',
            metrics: item.metrics ?? [],
          })),
        )
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lưu điểm danh thất bại.')
    } finally {
      setIsSavingAttendance(false)
    }
  }

  const handleSaveResults = async () => {
    if (!selectedSessionId) return
    if (!resultsEditable && isManager && !resultsOverrideReason.trim()) {
      setErrorMsg('Quá hạn chốt 23:59 ngày học (BR-12): Quản lý bắt buộc nhập lý do sửa kết quả.')
      return
    }
    setIsSavingResults(true)
    setErrorMsg(null)
    try {
      await saveSessionResultsApi(selectedSessionId, {
        items: resultRows.map((r) => ({
          memberId: r.memberId,
          completionLevel: r.completionLevel,
          notes: r.notes.trim() || undefined,
          metrics: r.metrics.filter((m) => m.name.trim() && m.value.trim()),
        })),
        overrideReason: !resultsEditable ? resultsOverrideReason.trim() : undefined,
      })
      showToast({
        variant: 'success',
        title: 'Đã lưu kết quả buổi học',
        description: `Đã ghi nhận mức hoàn thành và chỉ số cho ${resultRows.length} học viên.`,
      })
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lưu kết quả buổi học thất bại.')
    } finally {
      setIsSavingResults(false)
    }
  }

  const canSaveAttendance = attendanceEditable || isManager
  const canSaveResults = resultsEditable || isManager

  const workspaceContent: ReactNode = (
    <div className="flex flex-col gap-[20px]">
      {/* Class & Session Selector Bar */}
      <section className="flex flex-wrap items-end justify-between gap-[14px] rounded-[8px] border border-border-default bg-bg-surface p-[16px]">
        <div className="flex flex-wrap items-end gap-[12px]">
          <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
            <span>Lớp học</span>
            <select
              value={selectedClassId}
              onChange={(e) => handleClassSelect(e.target.value)}
              className="h-[38px] min-w-[240px] rounded-[6px] border border-border-default bg-bg-elevated px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
            >
              {classes.length === 0 ? (
                <option value="">Chưa có lớp học</option>
              ) : (
                classes.map((cls) => (
                  <option key={cls.id} value={String(cls.id)}>
                    {cls.name} ({cls.sportName})
                  </option>
                ))
              )}
            </select>
          </label>

          <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
            <span>Buổi học</span>
            <select
              value={selectedSessionId}
              onChange={(e) => setSelectedSessionId(e.target.value)}
              className="h-[38px] min-w-[260px] rounded-[6px] border border-border-default bg-bg-elevated px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
            >
              {(selectedClass?.sessions ?? []).length === 0 ? (
                <option value="">Chưa có buổi học</option>
              ) : (
                (selectedClass?.sessions ?? []).map((ses) => (
                  <option key={ses.id} value={String(ses.id)}>
                    Buổi #{ses.seqNo} · {formatVnDateTime(ses.startsAt)} ({ses.status})
                  </option>
                ))
              )}
            </select>
          </label>
        </div>

        {/* Seamless 3-Step Workflow Switcher */}
        <div className="flex flex-wrap items-center gap-[8px]" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeStep === 'attendance'}
            onClick={() => setActiveStep('attendance')}
            className={`cursor-pointer rounded-[6px] px-[14px] py-[8px] font-sans text-[12px] font-semibold uppercase ${
              activeStep === 'attendance'
                ? 'bg-brand-orange text-white'
                : 'border border-border-default bg-bg-elevated text-text-secondary hover:text-text-primary'
            }`}
          >
            1. Điểm danh ({attendanceRows.length})
          </button>
          {!isReceptionOnly && (
            <>
              <button
                type="button"
                role="tab"
                aria-selected={activeStep === 'results'}
                onClick={() => setActiveStep('results')}
                className={`cursor-pointer rounded-[6px] px-[14px] py-[8px] font-sans text-[12px] font-semibold uppercase ${
                  activeStep === 'results'
                    ? 'bg-brand-orange text-white'
                    : 'border border-border-default bg-bg-elevated text-text-secondary hover:text-text-primary'
                }`}
              >
                2. Kết quả buổi ({resultRows.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeStep === 'messages'}
                onClick={() => setActiveStep('messages')}
                className={`cursor-pointer rounded-[6px] px-[14px] py-[8px] font-sans text-[12px] font-semibold uppercase ${
                  activeStep === 'messages'
                    ? 'bg-brand-orange text-white'
                    : 'border border-border-default bg-bg-elevated text-text-secondary hover:text-text-primary'
                }`}
              >
                3. Tin &amp; BTVN ({messages.length})
              </button>
            </>
          )}
        </div>
      </section>

      {errorMsg && <InlineBanner variant="error" title="Thông báo lỗi" description={errorMsg} />}

      {/* Coach Anonymous Review Summary Strip (UC48 — never exposes student identity) */}
      {role === USER_ROLE.Coach && reviewSummary && (
        <section className="flex flex-wrap items-center justify-between gap-[12px] rounded-[8px] border border-border-default bg-bg-surface px-[18px] py-[14px]">
          <div className="flex flex-wrap items-center gap-[16px] font-sans text-[13px]">
            <span className="font-semibold uppercase tracking-[0.4px] text-brand-orange">
              Đánh giá ẩn danh của lớp:
            </span>
            <span className="text-text-primary">
              Điểm lớp:{' '}
              <strong>
                {reviewSummary.avgClassRating ? `${reviewSummary.avgClassRating.toFixed(1)}★` : '—'}
              </strong>
            </span>
            <span className="text-text-primary">
              Điểm HLV:{' '}
              <strong>
                {reviewSummary.avgCoachRating ? `${reviewSummary.avgCoachRating.toFixed(1)}★` : '—'}
              </strong>
            </span>
            <span className="text-text-muted">({reviewSummary.reviewCount} lượt đánh giá)</span>
          </div>
          <span className="font-sans text-[11px] text-text-muted">
            Danh tính học viên đánh giá được ẩn hoàn toàn (UC48).
          </span>
        </section>
      )}

      {/* STEP 1: ATTENDANCE (C03 / R09) */}
      {activeStep === 'attendance' && (
        <section className="flex flex-col gap-[16px] rounded-[8px] border border-border-default bg-bg-surface p-[20px]">
          <div className="flex flex-wrap items-center justify-between gap-[10px]">
            <div>
              <h2 className="font-display text-[20px] font-bold uppercase text-text-primary">
                Điểm danh buổi học (UC42 · Hạn chốt 23:59 ngày học)
              </h2>
              <p className="font-sans text-[12px] text-text-muted">
                {attendanceEditable
                  ? 'Đang trong thời gian điểm danh hợp lệ.'
                  : isManager
                    ? 'Đã quá 23:59 ngày học (BR-12) — Quản lý cần nhập lý do ghi đè để chỉnh sửa.'
                    : 'Đã quá hạn chốt 23:59 ngày học (BR-12). Chỉ Quản lý mới có quyền sửa bổ sung.'}
              </p>
            </div>
            {!isReceptionOnly && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => setActiveStep('results')}
              >
                Tiếp sang Bước 2: Ghi kết quả →
              </Button>
            )}
          </div>

          {isLoading ? (
            <p className="py-[20px] text-center font-sans text-[14px] text-text-muted">
              Đang tải danh sách điểm danh...
            </p>
          ) : attendanceRows.length === 0 ? (
            <p className="py-[20px] text-center font-sans text-[14px] text-text-muted">
              Chưa có học viên đã thanh toán trong buổi học này.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left font-sans text-[13px]">
                <thead>
                  <tr className="border-b border-border-default text-[11px] uppercase text-text-muted">
                    <th className="py-[10px] pr-[12px]">Học viên</th>
                    <th className="py-[10px] px-[10px]">Trạng thái điểm danh</th>
                    <th className="py-[10px] px-[10px]">Ghi chú</th>
                    {!isReceptionOnly && <th className="py-[10px] pl-[10px] text-right">Hồ sơ</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-default">
                  {attendanceRows.map((row, idx) => (
                    <tr key={row.memberId}>
                      <td className="py-[12px] pr-[12px]">
                        <p className="font-medium text-text-primary">{row.memberName}</p>
                        <p className="font-mono text-[11px] text-text-muted">{row.memberCode}</p>
                      </td>
                      <td className="py-[12px] px-[10px]">
                        <div className="flex flex-wrap gap-[6px]">
                          {(
                            [
                              { id: 'PRESENT', label: 'Có mặt', activeCls: 'bg-emerald-600 text-white border-emerald-500' },
                              { id: 'LATE', label: 'Đi trễ', activeCls: 'bg-amber-600 text-white border-amber-500' },
                              { id: 'ABSENT', label: 'Vắng', activeCls: 'bg-rose-600 text-white border-rose-500' },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={!canSaveAttendance}
                              onClick={() => {
                                setAttendanceRows((prev) =>
                                  prev.map((r, i) => (i === idx ? { ...r, status: opt.id } : r)),
                                )
                              }}
                              className={`cursor-pointer rounded-[4px] border px-[10px] py-[5px] text-[12px] font-semibold transition-colors disabled:opacity-50 ${
                                row.status === opt.id
                                  ? opt.activeCls
                                  : 'border-border-default bg-bg-elevated text-text-secondary hover:text-text-primary'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className="py-[12px] px-[10px]">
                        <input
                          type="text"
                          value={row.note}
                          disabled={!canSaveAttendance}
                          placeholder="Ghi chú (tùy chọn)..."
                          onChange={(e) => {
                            const val = e.target.value
                            setAttendanceRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, note: val } : r)),
                            )
                          }}
                          className="h-[34px] w-full min-w-[160px] rounded-[4px] border border-border-default bg-bg-elevated px-[10px] text-[12px] text-text-primary disabled:opacity-50"
                        />
                      </td>
                      {!isReceptionOnly && (
                        <td className="py-[12px] pl-[10px] text-right">
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() =>
                              onNavigate(ROUTES.COACH.MEMBER_PROFILE, {
                                classId: selectedClassId,
                                memberId: String(row.memberId),
                              })
                            }
                          >
                            Hồ sơ HV (C06)
                          </Button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {!attendanceEditable && isManager && (
            <label className="flex flex-col gap-[6px]">
              <span className="font-sans text-[12px] font-semibold uppercase text-amber-400">
                Lý do Quản lý sửa sau 23:59 (bắt buộc — BR-12) *
              </span>
              <input
                type="text"
                value={attendanceOverrideReason}
                onChange={(e) => setAttendanceOverrideReason(e.target.value)}
                placeholder="Nhập lý do điều chỉnh điểm danh sau hạn chốt..."
                className="h-[40px] rounded-[6px] border border-amber-500/50 bg-bg-elevated px-[12px] font-sans text-[13px] text-text-primary"
              />
            </label>
          )}

          <div className="flex flex-wrap items-center justify-end gap-[10px] border-t border-border-default pt-[14px]">
            <Button
              type="button"
              variant="primary"
              disabled={!canSaveAttendance || attendanceRows.length === 0}
              isLoading={isSavingAttendance}
              loadingText="ĐANG LƯU ĐIỂM DANH..."
              onClick={() => {
                void handleSaveAttendance()
              }}
            >
              LƯU ĐIỂM DANH
            </Button>
          </div>
        </section>
      )}

      {/* STEP 2: SESSION RESULTS (C03 — Completion 1-5 + Dynamic Metrics) */}
      {!isReceptionOnly && activeStep === 'results' && (
        <section className="flex flex-col gap-[16px] rounded-[8px] border border-border-default bg-bg-surface p-[20px]">
          <div className="flex flex-wrap items-center justify-between gap-[10px]">
            <div>
              <h2 className="font-display text-[20px] font-bold uppercase text-text-primary">
                Ghi kết quả từng học viên (UC43)
              </h2>
              <p className="font-sans text-[12px] text-text-muted">
                Chấm mức hoàn thành (1–5) và nhập danh sách chỉ số động (tốc độ, mức tạ, số hiệp...) cho học viên có mặt.
              </p>
            </div>
            <div className="flex items-center gap-[8px]">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setIsMessageModalOpen(true)}
                disabled={!selectedClass}
              >
                Gửi BTVN / Thông báo (C07)
              </Button>
            </div>
          </div>

          {resultRows.length === 0 ? (
            <p className="py-[20px] text-center font-sans text-[14px] text-text-muted">
              Chưa có học viên có mặt trong buổi này. Hãy lưu điểm danh ở Bước 1 trước.
            </p>
          ) : (
            <div className="flex flex-col gap-[14px]">
              {resultRows.map((row, rowIdx) => (
                <div
                  key={row.memberId}
                  className="flex flex-col gap-[12px] rounded-[6px] border border-border-default bg-bg-elevated p-[16px]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-[10px]">
                    <div className="flex items-center gap-[10px]">
                      <strong className="font-sans text-[15px] text-text-primary">
                        {row.memberName}
                      </strong>
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() =>
                          onNavigate(ROUTES.COACH.MEMBER_PROFILE, {
                            classId: selectedClassId,
                            memberId: String(row.memberId),
                          })
                        }
                      >
                        Mở C06
                      </Button>
                    </div>

                    <div className="flex items-center gap-[6px]">
                      <span className="font-sans text-[12px] text-text-muted">Mức hoàn thành:</span>
                      {[1, 2, 3, 4, 5].map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          disabled={!canSaveResults}
                          onClick={() =>
                            setResultRows((prev) =>
                              prev.map((r, i) =>
                                i === rowIdx ? { ...r, completionLevel: lvl } : r,
                              ),
                            )
                          }
                          className={`h-[32px] w-[32px] cursor-pointer rounded-[4px] border font-mono text-[13px] font-bold disabled:opacity-50 ${
                            row.completionLevel === lvl
                              ? 'border-brand-orange bg-brand-orange text-white'
                              : 'border-border-default bg-bg-surface text-text-secondary'
                          }`}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>
                  </div>

                  <input
                    type="text"
                    value={row.notes}
                    disabled={!canSaveResults}
                    placeholder="Nhận xét nhanh về buổi tập của học viên..."
                    onChange={(e) => {
                      const val = e.target.value
                      setResultRows((prev) =>
                        prev.map((r, i) => (i === rowIdx ? { ...r, notes: val } : r)),
                      )
                    }}
                    className="h-[36px] rounded-[4px] border border-border-default bg-bg-surface px-[10px] font-sans text-[13px] text-text-primary disabled:opacity-50"
                  />

                  {/* Dynamic metrics */}
                  <div className="flex flex-col gap-[8px]">
                    <div className="flex items-center justify-between">
                      <span className="font-sans text-[11px] font-semibold uppercase text-text-muted">
                        Chỉ số buổi tập ({row.metrics.length})
                      </span>
                      <button
                        type="button"
                        disabled={!canSaveResults}
                        onClick={() =>
                          setResultRows((prev) =>
                            prev.map((r, i) =>
                              i === rowIdx
                                ? {
                                    ...r,
                                    metrics: [...r.metrics, { name: '', value: '', unit: '' }],
                                  }
                                : r,
                            ),
                          )
                        }
                        className="cursor-pointer font-sans text-[12px] font-semibold text-brand-orange hover:underline disabled:opacity-50"
                      >
                        + Thêm chỉ số
                      </button>
                    </div>

                    {row.metrics.map((metric, mIdx) => (
                      <div key={mIdx} className="grid grid-cols-12 gap-[8px]">
                        <input
                          type="text"
                          placeholder="Tên chỉ số (VD: Plank)"
                          value={metric.name}
                          disabled={!canSaveResults}
                          onChange={(e) => {
                            const val = e.target.value
                            setResultRows((prev) =>
                              prev.map((r, i) =>
                                i === rowIdx
                                  ? {
                                      ...r,
                                      metrics: r.metrics.map((m, j) =>
                                        j === mIdx ? { ...m, name: val } : m,
                                      ),
                                    }
                                  : r,
                              ),
                            )
                          }}
                          className="col-span-5 h-[34px] rounded-[4px] border border-border-default bg-bg-surface px-[8px] font-sans text-[12px] text-text-primary"
                        />
                        <input
                          type="text"
                          placeholder="Giá trị (VD: 90)"
                          value={metric.value}
                          disabled={!canSaveResults}
                          onChange={(e) => {
                            const val = e.target.value
                            setResultRows((prev) =>
                              prev.map((r, i) =>
                                i === rowIdx
                                  ? {
                                      ...r,
                                      metrics: r.metrics.map((m, j) =>
                                        j === mIdx ? { ...m, value: val } : m,
                                      ),
                                    }
                                  : r,
                              ),
                            )
                          }}
                          className="col-span-3 h-[34px] rounded-[4px] border border-border-default bg-bg-surface px-[8px] font-mono text-[12px] text-text-primary"
                        />
                        <input
                          type="text"
                          placeholder="Đơn vị (VD: giây)"
                          value={metric.unit ?? ''}
                          disabled={!canSaveResults}
                          onChange={(e) => {
                            const val = e.target.value
                            setResultRows((prev) =>
                              prev.map((r, i) =>
                                i === rowIdx
                                  ? {
                                      ...r,
                                      metrics: r.metrics.map((m, j) =>
                                        j === mIdx ? { ...m, unit: val } : m,
                                      ),
                                    }
                                  : r,
                              ),
                            )
                          }}
                          className="col-span-3 h-[34px] rounded-[4px] border border-border-default bg-bg-surface px-[8px] font-sans text-[12px] text-text-primary"
                        />
                        <button
                          type="button"
                          disabled={!canSaveResults}
                          onClick={() =>
                            setResultRows((prev) =>
                              prev.map((r, i) =>
                                i === rowIdx
                                  ? { ...r, metrics: r.metrics.filter((_, j) => j !== mIdx) }
                                  : r,
                              ),
                            )
                          }
                          className="col-span-1 cursor-pointer rounded-[4px] border border-rose-500/30 text-[12px] text-rose-400 hover:bg-rose-500/10"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {!resultsEditable && isManager && (
            <label className="flex flex-col gap-[6px]">
              <span className="font-sans text-[12px] font-semibold uppercase text-amber-400">
                Lý do Quản lý sửa kết quả sau 23:59 (BR-12) *
              </span>
              <input
                type="text"
                value={resultsOverrideReason}
                onChange={(e) => setResultsOverrideReason(e.target.value)}
                className="h-[40px] rounded-[6px] border border-amber-500/50 bg-bg-elevated px-[12px] font-sans text-[13px] text-text-primary"
              />
            </label>
          )}

          <div className="flex flex-wrap items-center justify-between gap-[10px] border-t border-border-default pt-[14px]">
            <Button type="button" variant="secondary" onClick={() => setActiveStep('messages')}>
              Tiếp sang Bước 3: Tin &amp; BTVN →
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={!canSaveResults || resultRows.length === 0}
              isLoading={isSavingResults}
              loadingText="ĐANG LƯU KẾT QUẢ..."
              onClick={() => {
                void handleSaveResults()
              }}
            >
              LƯU KẾT QUẢ BUỔI HỌC
            </Button>
          </div>
        </section>
      )}

      {/* STEP 3: MESSAGES & HOMEWORK (C07) */}
      {!isReceptionOnly && activeStep === 'messages' && (
        <section className="flex flex-col gap-[16px] rounded-[8px] border border-border-default bg-bg-surface p-[20px]">
          <div className="flex flex-wrap items-center justify-between gap-[10px]">
            <div>
              <h2 className="font-display text-[20px] font-bold uppercase text-text-primary">
                Tin nhắn &amp; Bài tập về nhà của lớp (C07 · UC46)
              </h2>
              <p className="font-sans text-[12px] text-text-muted">
                Gửi thông báo hoặc bài tập về nhà ngay sau buổi tập (tùy chọn gửi kèm email).
              </p>
            </div>
            <Button
              type="button"
              variant="primary"
              disabled={!selectedClass}
              onClick={() => setIsMessageModalOpen(true)}
            >
              + GỬI THÔNG BÁO / BTVN (C07)
            </Button>
          </div>

          {messages.length === 0 ? (
            <p className="py-[20px] text-center font-sans text-[14px] text-text-muted">
              Chưa có tin nhắn hoặc bài tập về nhà nào cho lớp này.
            </p>
          ) : (
            <ul className="flex flex-col gap-[10px]">
              {messages.map((msg) => (
                <li
                  key={msg.id}
                  className="flex flex-col gap-[6px] rounded-[6px] border border-border-default bg-bg-elevated p-[14px]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-[8px]">
                    <div className="flex items-center gap-[8px]">
                      <span
                        className={`rounded-[4px] px-[8px] py-[2px] font-sans text-[11px] font-semibold uppercase ${
                          msg.isHomework
                            ? 'bg-brand-orange/20 text-brand-orange'
                            : 'bg-sky-500/20 text-sky-300'
                        }`}
                      >
                        {msg.isHomework ? 'Bài tập về nhà' : 'Thông báo'}
                      </span>
                      <strong className="font-sans text-[14px] text-text-primary">
                        {msg.title}
                      </strong>
                    </div>
                    <span className="font-mono text-[11px] text-text-muted">
                      {formatVnDateTime(msg.sentAt)}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap font-sans text-[13px] text-text-secondary">
                    {msg.content}
                  </p>
                  <p className="font-sans text-[11px] text-text-muted">
                    {msg.isClassWide ? 'Gửi cả lớp' : 'Gửi riêng học viên'}
                    {msg.dueDate ? ` · Hạn nộp: ${msg.dueDate}` : ''}
                    {msg.sendEmail ? ' · Có gửi kèm email' : ''}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {isMessageModalOpen && selectedClass && (
        <SendClassMessageModal
          classId={selectedClass.id}
          className={selectedClass.name}
          roster={selectedClass.roster}
          onClose={() => setIsMessageModalOpen(false)}
          onSent={(sent) => setMessages((prev) => [sent, ...prev])}
        />
      )}
    </div>
  )

  if (role === USER_ROLE.Coach && !isReceptionOnly) {
    return (
      <CoachPortalLayout
        activeNav="sessions"
        badgeText="C03 · ĐIỂM DANH, KẾT QUẢ & BTVN (UC42, UC43, UC46)"
        title="Điều hành buổi học liền mạch"
        subtitle="Điểm danh học viên, chấm mức hoàn thành 1–5 kèm chỉ số động và gửi bài tập về nhà (C07) ngay trên cùng một màn hình."
        onNavigate={onNavigate}
        onLoggedOut={onLoggedOut}
        headerAction={
          selectedClass ? (
            <Button
              type="button"
              variant="primary"
              onClick={() => setIsMessageModalOpen(true)}
            >
              + GỬI BTVN / TIN NHẮN (C07)
            </Button>
          ) : undefined
        }
      >
        {workspaceContent}
      </CoachPortalLayout>
    )
  }

  const portalLabel = isReceptionOnly ? 'Cổng Lễ tân' : 'Cổng Quản lý'
  const navItems: DashboardNavItem[] = isReceptionOnly
    ? [
        { id: 'home', label: 'Quầy Lễ tân', onClick: () => onNavigate(ROUTES.RECEPTION.HOME) },
        {
          id: 'attendance',
          label: 'Điểm danh hộ (R09)',
          active: true,
          onClick: () => onNavigate(ROUTES.RECEPTION.ATTENDANCE),
        },
        {
          id: 'password',
          label: 'Đổi mật khẩu',
          onClick: () => onNavigate(ROUTES.AUTH.CHANGE_PASSWORD),
        },
      ]
    : [
        ...managerManagementNav(ROUTES.COACH.SESSIONS, onNavigate),
        {
          id: 'sessions',
          label: 'Điểm danh & Kết quả (C03)',
          active: true,
          onClick: () => onNavigate(ROUTES.COACH.SESSIONS),
        },
        {
          id: 'reviews',
          label: 'Đánh giá lớp/HLV (G18)',
          onClick: () => onNavigate(ROUTES.MANAGER.REVIEWS),
        },
        {
          id: 'password',
          label: 'Đổi mật khẩu',
          onClick: () => onNavigate(ROUTES.AUTH.CHANGE_PASSWORD),
        },
      ]

  return (
    <DashboardLayout
      portalLabel={portalLabel}
      navItems={navItems}
      userFullName={session?.user.fullName ?? portalLabel}
      userEmail={session?.user.email ?? ''}
      isLoggingOut={isLoggingOut}
      onLogout={() => {
        void logout()
      }}
    >
      <div className="mb-[20px] flex flex-col gap-[6px] border-b border-border-default pb-[16px]">
        <p className="font-sans text-[12px] font-semibold uppercase tracking-[0.6px] text-brand-orange">
          {isReceptionOnly ? 'R09 · LỄ TÂN ĐIỂM DANH HỘ (UC42)' : 'C03 · ĐIỂM DANH & KẾT QUẢ'}
        </p>
        <h1 className="font-display text-[28px] font-bold uppercase text-text-primary sm:text-[34px]">
          {isReceptionOnly ? 'Điểm danh hộ buổi học' : 'Điểm danh & Kết quả buổi học'}
        </h1>
      </div>
      {workspaceContent}
    </DashboardLayout>
  )
}
