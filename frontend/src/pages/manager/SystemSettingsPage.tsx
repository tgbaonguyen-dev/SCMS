import { PaginatedRows } from '@/components/management/PaginatedRows'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { Button } from '@/components/ui/Button'
import { DetailPanelSkeleton, TableCardSkeleton } from '@/components/ui/Skeleton'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import {
  getSystemSettingsApi,
  updateSystemSettingsApi,
} from '@/features/reporting/api/managerApi'
import type {
  OpeningHourEntry,
  SystemSettingItemDto,
} from '@/features/reporting/types/manager.types'
import { ManagerPortalLayout } from '@/layouts/DashboardLayout/ManagerPortalLayout'
import { formatDateTimeVn } from '@/utils/date'
import { getSystemSettingLabel } from '@/utils/systemSettingLabels'
import { ApiError } from '@/lib/http/httpClient'
import { Checkbox } from '@/components/ui/Checkbox'
import { Switch } from '@/components/ui/Switch'

export interface SystemSettingsPageProps {
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

const DAY_LABELS: Record<number, string> = {
  1: 'Thứ 2',
  2: 'Thứ 3',
  3: 'Thứ 4',
  4: 'Thứ 5',
  5: 'Thứ 6',
  6: 'Thứ 7',
  7: 'Chủ nhật',
}

interface PendingChangePreview {
  key: string
  label: string
  oldValue: string
  newValue: string
}

function parseOpeningHours(raw?: string): OpeningHourEntry[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw) as OpeningHourEntry[]
    if (Array.isArray(parsed) && parsed.length === 7) return parsed
  } catch {
    // ignore malformed json
  }
  return []
}

function formatOpeningHoursSummary(hours: OpeningHourEntry[]): string {
  return hours
    .map((h) => `${DAY_LABELS[h.day] ?? `T${h.day}`}: ${h.closed ? 'Nghỉ' : `${h.open}-${h.close}`}`)
    .join(' · ')
}

const REFUND_HOURS_KEY = 'policy.member_cancel_refund_hours'

function displaySettingValue(item: SystemSettingItemDto, value: string): string {
  if (item.valueType === 'bool') return value === 'true' ? 'Bật' : 'Tắt'
  return `${value}${item.unit ? ` ${item.unit}` : ''}`
}

export function SystemSettingsPage({ onNavigate, onLoggedOut }: SystemSettingsPageProps) {
  const [settings, setSettings] = useState<SystemSettingItemDto[]>([])
  const [editingGroup, setEditingGroup] = useState<string | null>(null)
  const [draftValues, setDraftValues] = useState<Record<string, string>>({})

  const [openingHours, setOpeningHours] = useState<OpeningHourEntry[]>([])
  const [isEditingHours, setIsEditingHours] = useState(false)
  const [draftHours, setDraftHours] = useState<OpeningHourEntry[]>([])

  const [pendingConfirm, setPendingConfirm] = useState<{
    items: Array<{ key: string; value: string; rowVersion?: string | number | null }>
    previews: PendingChangePreview[]
  } | null>(null)

  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [conflictMsg, setConflictMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const loadSettings = useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true)
    setErrorMsg(null)
    try {
      const data = await getSystemSettingsApi(signal)
      if (!signal?.aborted) {
        setSettings(data)
        const hoursSetting = data.find((s) => s.key === 'center.opening_hours')
        const parsed = parseOpeningHours(hoursSetting?.value)
        setOpeningHours(parsed)
        setDraftHours(parsed)
      }
    } catch (err) {
      if (!signal?.aborted) {
        setErrorMsg(err instanceof Error ? err.message : 'Không thể tải cấu hình hệ thống.')
      }
    } finally {
      if (!signal?.aborted) setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void loadSettings(controller.signal)
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [loadSettings])

  const groupedSettings = useMemo(() => {
    const map = new Map<string, SystemSettingItemDto[]>()
    for (const item of settings) {
      if (item.key === 'center.opening_hours') continue
      // The refund-deadline row is seeded with the raw group code POLICY; show it with the other policy hours.
      const groupName = item.groupName === 'POLICY' ? 'Giờ quy định' : item.groupName
      const existing = map.get(groupName) ?? []
      existing.push(item)
      map.set(groupName, existing)
    }
    return Array.from(map.entries())
  }, [settings])

  const cancelEdit = (section: 'hours' | 'group') => {
    setErrorMsg(null)
    if (section === 'hours') {
      setIsEditingHours(false)
      setDraftHours(openingHours)
    } else {
      setEditingGroup(null)
    }
    if (conflictMsg) {
      setConflictMsg(null)
      void loadSettings()
    }
  }

  const startEditGroup = (groupName: string, items: SystemSettingItemDto[]) => {
    setErrorMsg(null)
    setConflictMsg(null)
    setSuccessMsg(null)
    setEditingGroup(groupName)
    const initial: Record<string, string> = {}
    for (const item of items) {
      initial[item.key] = item.value
    }
    setDraftValues(initial)
  }

  const prepareGroupConfirm = (items: SystemSettingItemDto[]) => {
    setErrorMsg(null)
    setConflictMsg(null)
    const changes: Array<{ key: string; value: string; rowVersion?: string | number | null }> = []
    const previews: PendingChangePreview[] = []

    for (const item of items) {
      const nextVal = (draftValues[item.key] ?? item.value).trim()
      if (item.valueType === 'int') {
        const parsed = Number(nextVal)
        if (!nextVal || !Number.isInteger(parsed)) {
          setErrorMsg(`Tham số "${getSystemSettingLabel(item.key, item.description)}" phải là số nguyên hợp lệ.`)
          return
        }
        if (item.min != null && parsed < item.min) {
          setErrorMsg(`Tham số "${getSystemSettingLabel(item.key, item.description)}" phải ≥ ${item.min}.`)
          return
        }
        if (item.max != null && parsed > item.max) {
          setErrorMsg(`Tham số "${getSystemSettingLabel(item.key, item.description)}" phải ≤ ${item.max}.`)
          return
        }
      } else if (item.valueType === 'bool') {
        // Backend stores booleans as the exact strings "true" / "false" (SettingRules).
        if (nextVal !== 'true' && nextVal !== 'false') {
          setErrorMsg(`Tham số "${getSystemSettingLabel(item.key, item.description)}" chỉ nhận Bật hoặc Tắt.`)
          return
        }
      } else if (item.valueType === 'time') {
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(nextVal)) {
          setErrorMsg(`Tham số "${getSystemSettingLabel(item.key, item.description)}" phải đúng định dạng HH:mm (00:00–23:59).`)
          return
        }
      }

      if (nextVal !== item.value) {
        changes.push({
          key: item.key,
          value: nextVal,
          ...(item.rowVersion !== undefined ? { rowVersion: item.rowVersion } : {}),
        })
        previews.push({
          key: item.key,
          label: getSystemSettingLabel(item.key, item.description),
          oldValue: displaySettingValue(item, item.value),
          newValue: displaySettingValue(item, nextVal),
        })
      }
    }

    if (changes.length === 0) {
      setEditingGroup(null)
      return
    }

    setPendingConfirm({ items: changes, previews })
  }

  const prepareHoursConfirm = () => {
    setErrorMsg(null)
    for (const row of draftHours) {
      if (!row.closed) {
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(row.open) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(row.close)) {
          setErrorMsg(`${DAY_LABELS[row.day]}: Giờ mở / đóng phải đúng định dạng HH:mm.`)
          return
        }
        if (row.close <= row.open) {
          setErrorMsg(
            `${DAY_LABELS[row.day]}: Giờ đóng cửa (${row.close}) phải sau giờ mở cửa (${row.open}).`,
          )
          return
        }
      }
    }

    const oldJson = JSON.stringify(openingHours)
    const newJson = JSON.stringify(draftHours)
    if (oldJson === newJson) {
      setIsEditingHours(false)
      return
    }

    const hoursSetting = settings.find((s) => s.key === 'center.opening_hours')
    setPendingConfirm({
      items: [
        {
          key: 'center.opening_hours',
          value: newJson,
          ...(hoursSetting?.rowVersion !== undefined ? { rowVersion: hoursSetting.rowVersion } : {}),
        },
      ],
      previews: [
        {
          key: 'center.opening_hours',
          label: 'Giờ mở cửa trung tâm (hiển thị ngay trên Trang chủ)',
          oldValue: formatOpeningHoursSummary(openingHours),
          newValue: formatOpeningHoursSummary(draftHours),
        },
      ],
    })
  }

  const handleConfirmSave = async () => {
    if (!pendingConfirm) return
    setIsSaving(true)
    setErrorMsg(null)
    setConflictMsg(null)
    try {
      const updated = await updateSystemSettingsApi({ items: pendingConfirm.items })
      setSettings(updated)
      const hoursSetting = updated.find((s) => s.key === 'center.opening_hours')
      const parsed = parseOpeningHours(hoursSetting?.value)
      setOpeningHours(parsed)
      setDraftHours(parsed)
      setEditingGroup(null)
      setIsEditingHours(false)
      setPendingConfirm(null)
      setSuccessMsg(
        'Đã lưu cấu hình hệ thống thành công và ghi nhận vào Nhật ký thao tác. Giờ mở cửa mới đã đồng bộ lên Trang chủ.',
      )
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setPendingConfirm(null)
        setConflictMsg(
          err.message ||
            'Cấu hình đã được người khác cập nhật song song. Vui lòng tải lại dữ liệu mới nhất trước khi lưu lại.',
        )
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu cấu hình hệ thống.')
      }
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <ManagerPortalLayout
      activeNav="settings"
      title="Cài Đặt Hệ Thống"
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      <div className="flex flex-col gap-[24px]">
        {conflictMsg && (
          <InlineBanner
            variant="warning"
            title="Xung đột cập nhật đồng thời"
            description={`${conflictMsg} Chọn Hủy để bỏ bản nháp và xem cấu hình mới nhất.`}
          />
        )}
        {errorMsg && <InlineBanner variant="error" title="Dữ liệu chưa hợp lệ" description={errorMsg} />}
        {successMsg && (
          <InlineBanner variant="success" title="Cập nhật cấu hình thành công" description={successMsg} />
        )}

        {isLoading && settings.length === 0 ? (
          <div className="flex flex-col gap-[24px]">
            <TableCardSkeleton columns={4} rows={5} label="Đang tải giờ mở cửa..." />
            <DetailPanelSkeleton sections={2} label="Đang tải cấu hình hệ thống..." />
          </div>
        ) : (
          <>
        {!isLoading && settings.length > 0 && !settings.some((item) => item.key === REFUND_HOURS_KEY) && (
          <section
            role="status"
            className="flex flex-col gap-1 rounded-[8px] border border-amber-500/30 bg-amber-500/10 px-[18px] py-[14px]"
          >
            <p className="font-sans text-[14px] font-semibold text-amber-200">
              Chưa có cấu hình &ldquo;{getSystemSettingLabel(REFUND_HOURS_KEY)}&rdquo;
            </p>
            <p className="font-sans text-[13px] leading-[1.5] text-amber-100/80">
              Cơ sở dữ liệu này chưa có dòng cấu hình trên, nên mục này chưa chỉnh được ở đây. Khi học viên hủy lớp đã
              thanh toán, hệ thống đang áp dụng mức mặc định 24 giờ. Cần người quản trị dữ liệu bổ sung cấu hình rồi
              tải lại trang để chỉnh.
            </p>
          </section>
        )}
        {/* Opening Hours Section (center.opening_hours) + Live P01 Preview */}
        <section className="rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-[22px] backdrop-blur-md">
          <div className="mb-[18px] flex flex-wrap items-center justify-between gap-[12px] border-b border-white/[0.07] pb-[14px]">
            <h2 className="font-display text-[18px] font-bold tracking-[-0.01em] text-text-primary">
              Bảng giờ mở cửa theo thứ trong tuần
            </h2>
            {!isEditingHours ? (
              <Button
                type="button"
                variant="primary"
                disabled={isLoading || openingHours.length !== 7}
                onClick={() => {
                  setDraftHours(openingHours)
                  setIsEditingHours(true)
                  setErrorMsg(null)
                  setSuccessMsg(null)
                }}
              >
                Chỉnh sửa giờ mở cửa
              </Button>
            ) : (
              <div className="flex items-center gap-[8px]">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => cancelEdit('hours')}
                >
                  Hủy
                </Button>
                <Button type="button" variant="primary" onClick={prepareHoursConfirm}>
                  Lưu giờ mở cửa
                </Button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-[20px] xl:grid-cols-12">
            {/* 7-day table */}
            <div className="overflow-hidden rounded-[8px] border border-white/[0.08] bg-[#0a0a0e]/80 xl:col-span-8">
              <PaginatedRows hideSinglePage rows={isEditingHours ? draftHours : openingHours}>
                {(pageRows) => (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left font-sans text-[13px]">
                      <thead className="border-b border-white/[0.08] bg-white/[0.02] text-[12px] font-medium text-text-muted">
                        <tr>
                          <th className="whitespace-nowrap px-4 py-3 font-medium">Thứ</th>
                          <th className="whitespace-nowrap px-4 py-3 font-medium">Giờ mở cửa</th>
                          <th className="whitespace-nowrap px-4 py-3 font-medium">Giờ đóng cửa</th>
                          <th className="whitespace-nowrap px-4 py-3 font-medium">Trạng thái</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.05]">
                        {pageRows.map((row) => (
                          <tr key={row.day} className="transition-colors hover:bg-white/[0.03]">
                            <td className="whitespace-nowrap px-4 py-3 font-semibold text-text-primary">
                              {DAY_LABELS[row.day] ?? `Thứ ${row.day}`}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              {isEditingHours ? (
                                <input
                                  type="time"
                                  value={row.open}
                                  disabled={row.closed}
                                  aria-label={`Giờ mở ${DAY_LABELS[row.day]}`}
                                  onChange={(e) => {
                                    const next = draftHours.map((item) =>
                                      item.day === row.day ? { ...item, open: e.target.value } : item,
                                    )
                                    setDraftHours(next)
                                  }}
                                  className="h-[34px] rounded-[6px] border border-white/[0.1] bg-[#111116] px-[10px] font-mono text-[13px] tabular-nums text-text-primary transition-colors hover:border-white/[0.18] focus:border-brand-orange/80 focus:outline-none disabled:opacity-40"
                                />
                              ) : (
                                <span className="font-mono tabular-nums text-text-primary">
                                  {row.closed ? '—' : row.open}
                                </span>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              {isEditingHours ? (
                                <input
                                  type="time"
                                  value={row.close}
                                  disabled={row.closed}
                                  aria-label={`Giờ đóng ${DAY_LABELS[row.day]}`}
                                  onChange={(e) => {
                                    const next = draftHours.map((item) =>
                                      item.day === row.day ? { ...item, close: e.target.value } : item,
                                    )
                                    setDraftHours(next)
                                  }}
                                  className="h-[34px] rounded-[6px] border border-white/[0.1] bg-[#111116] px-[10px] font-mono text-[13px] tabular-nums text-text-primary transition-colors hover:border-white/[0.18] focus:border-brand-orange/80 focus:outline-none disabled:opacity-40"
                                />
                              ) : (
                                <span className="font-mono tabular-nums text-text-primary">
                                  {row.closed ? '—' : row.close}
                                </span>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              {isEditingHours ? (
                                <label className="inline-flex cursor-pointer items-center gap-[8px] text-[13px] text-text-secondary">
                                  <Checkbox
                                    checked={row.closed}
                                    onChange={(e) => {
                                      const next = draftHours.map((item) =>
                                        item.day === row.day ? { ...item, closed: e.target.checked } : item,
                                      )
                                      setDraftHours(next)
                                    }}
                                    className="h-[16px] w-[16px] accent-brand-orange"
                                  />
                                  <span>Nghỉ cả ngày</span>
                                </label>
                              ) : row.closed ? (
                                <span className="rounded-full bg-rose-500/15 px-[8px] py-[2px] text-[11px] font-semibold text-rose-400">
                                  Đóng cửa
                                </span>
                              ) : (
                                <span className="rounded-full bg-emerald-500/15 px-[8px] py-[2px] text-[11px] font-semibold text-emerald-400">
                                  Mở cửa
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </PaginatedRows>
            </div>

            {/* Live Landing P01 Preview Card */}
            <div className="flex flex-col justify-between rounded-[8px] border border-white/[0.08] bg-white/[0.02] p-[18px] xl:col-span-4">
              <div>
                <p className="font-sans text-[12px] font-medium text-text-muted">
                  Xem trước trang chủ công khai
                </p>
                <h3 className="mt-[4px] font-display text-[16px] font-bold tracking-[-0.01em] text-text-primary">
                  Giờ hoạt động Kinetra
                </h3>
                <ul className="mt-[12px] divide-y divide-white/[0.06] font-sans text-[13px]">
                  {openingHours.map((h) => (
                    <li
                      key={h.day}
                      className="flex items-center justify-between py-[8px] first:pt-0 last:pb-0"
                    >
                      <span className="text-text-secondary">{DAY_LABELS[h.day]}</span>
                      <span
                        className={
                          h.closed
                            ? 'font-semibold text-rose-400'
                            : 'font-mono font-semibold tabular-nums text-text-primary'
                        }
                      >
                        {h.closed ? 'Nghỉ' : `${h.open} – ${h.close}`}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Grouped System Settings Cards */}
        <div className="grid grid-cols-1 gap-[18px] lg:grid-cols-2">
          {groupedSettings.map(([groupName, items]) => {
            const isEditing = editingGroup === groupName
            return (
              <section
                key={groupName}
                className="flex flex-col gap-[14px] rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-[22px] backdrop-blur-md"
              >
                <div className="flex items-center justify-between border-b border-white/[0.07] pb-[14px]">
                  <div>
                    <h2 className="font-display text-[17px] font-bold tracking-[-0.01em] text-text-primary">
                      Nhóm: {groupName}
                    </h2>
                    <p className="font-sans text-[12px] tabular-nums text-text-muted">{items.length} tham số</p>
                  </div>
                  {!isEditing ? (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => startEditGroup(groupName, items)}
                    >
                      Sửa nhóm
                    </Button>
                  ) : (
                    <div className="flex items-center gap-[8px]">
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => cancelEdit('group')}
                      >
                        Hủy
                      </Button>
                      <Button
                        type="button"
                        variant="primary"
                        onClick={() => prepareGroupConfirm(items)}
                      >
                        Lưu
                      </Button>
                    </div>
                  )}
                </div>

                <PaginatedRows hideSinglePage rows={items}>
                  {(pageRows) => (
                    <div className="flex flex-col divide-y divide-white/[0.06]">
                      {pageRows.map((item) => (
                        <div
                          key={item.key}
                          className="flex flex-wrap items-center justify-between gap-[12px] py-[12px]"
                        >
                          <div className="flex min-w-0 max-w-[340px] flex-col gap-[2px]">
                            <span className="break-words font-sans text-[13px] font-medium text-text-primary">
                              {getSystemSettingLabel(item.key, item.description)}
                            </span>
                            <span className="font-sans text-[11px] tabular-nums text-text-muted">
                              Mặc định: {displaySettingValue(item, item.defaultValue)}
                              {item.min != null && item.max != null
                                ? ` (Cho phép: ${item.min}–${item.max})`
                                : ''}
                            </span>
                            {item.updatedByName && item.updatedAt && (
                              <span className="font-sans text-[11px] text-text-muted">
                                {item.updatedByName} · {formatDateTimeVn(item.updatedAt)}
                              </span>
                            )}
                          </div>

                          <div className="flex shrink-0 items-center gap-[8px]">
                            {isEditing ? (
                              item.valueType === 'bool' ? (
                                <label className="flex items-center gap-[8px] font-sans text-[13px] text-text-primary">
                                  <span aria-hidden="true">{(draftValues[item.key] ?? item.value) === 'true' ? 'Bật' : 'Tắt'}</span>
                                  <Switch
                                    data-testid={`setting-switch-${item.key}`}
                                    aria-label={getSystemSettingLabel(item.key, item.description)}
                                    checked={(draftValues[item.key] ?? item.value) === 'true'}
                                    onCheckedChange={(checked) =>
                                      setDraftValues((prev) => ({ ...prev, [item.key]: checked ? 'true' : 'false' }))
                                    }
                                  />
                                </label>
                              ) : (
                              <input
                                type={item.valueType === 'time' ? 'time' : 'number'}
                                value={draftValues[item.key] ?? item.value}
                                min={item.min}
                                max={item.max}
                                aria-label={getSystemSettingLabel(item.key, item.description)}
                                onChange={(e) =>
                                  setDraftValues((prev) => ({ ...prev, [item.key]: e.target.value }))
                                }
                                className="h-[36px] w-[112px] rounded-[6px] border border-white/[0.1] bg-[#111116] px-[10px] text-right font-mono text-[13px] tabular-nums text-text-primary transition-colors hover:border-white/[0.18] focus:border-brand-orange/80 focus:outline-none"
                              />
                              )
                            ) : (
                              <span className="whitespace-nowrap rounded-[6px] border border-white/[0.08] bg-white/[0.03] px-[10px] py-[5px] font-mono text-[13px] font-semibold tabular-nums text-brand-orange">
                                {displaySettingValue(item, item.value)}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </PaginatedRows>
              </section>
            )
          })}
        </div>
          </>
        )}

        {/* Confirmation Modal (UC41 Basic Flow step 5) */}
        {pendingConfirm && (
          <ManagementDialog
            title="Kiểm tra các thay đổi trước khi lưu"
            onClose={() => {
              if (!isSaving) setPendingConfirm(null)
            }}
          >
            <div className="flex flex-col gap-[16px]">
              <InlineBanner
                variant="warning"
                title="Lưu ý phạm vi áp dụng"
                description="Giá trị mới không áp ngược cho đơn, gói, lớp đã tạo trước thời điểm cập nhật. Thay đổi sẽ được ghi vào Nhật ký thao tác."
              />

              <div className="overflow-hidden rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90">
                <PaginatedRows hideSinglePage rows={pendingConfirm.previews}>
                  {(pageRows) => (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left font-sans text-[13px]">
                        <thead className="border-b border-white/[0.08] bg-white/[0.02] text-[12px] font-medium text-text-muted">
                          <tr>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Tham số</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Giá trị cũ</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Giá trị mới</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                          {pageRows.map((row) => (
                            <tr key={row.key} className="transition-colors hover:bg-white/[0.03]">
                              <td className="min-w-[200px] max-w-[360px] px-4 py-3 font-medium leading-[1.5] text-text-primary">
                                {row.label}
                              </td>
                              <td className="px-4 py-3 font-mono text-[12px] tabular-nums text-rose-300">
                                {row.oldValue}
                              </td>
                              <td className="px-4 py-3 font-mono text-[12px] tabular-nums text-emerald-300">
                                {row.newValue}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </PaginatedRows>
              </div>

              <div className="flex items-center justify-end gap-[10px]">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={isSaving}
                  onClick={() => setPendingConfirm(null)}
                >
                  Quay lại
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  isLoading={isSaving}
                  loadingText="Đang lưu..."
                  onClick={() => {
                    void handleConfirmSave()
                  }}
                >
                  Xác nhận lưu
                </Button>
              </div>
            </div>
          </ManagementDialog>
        )}
      </div>
    </ManagerPortalLayout>
  )
}
