import { useRef, useState, type FormEvent } from 'react'
import { StatusDot } from '@/components/domain/StatusDot'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { managementControl } from '@/components/management/managementPresentation'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Select'
import { TextField } from '@/components/ui/TextField'
import {
  listManagedMembers,
  type MemberDirectoryItem,
} from '@/features/members/api/memberManagementApi'
import { useToast } from '@/hooks/useToast'
import { useAuth } from '@/hooks/useAuth'
import { useMutationLedger } from '@/hooks/useMutationLedger'
import {
  classifyMutationFailure,
  isPositiveId,
  isRecord,
  UnverifiedAcknowledgementError,
} from '@/lib/http/mutationFailure'
import { fingerprintText, readMutationLedger, removeMutationLedger, writeMutationLedger } from '@/lib/http/mutationLedger'
import { ApiError } from '@/lib/http/httpClient'
import { stripRuleCodes } from '@/utils/uiCopy'
import { ACCOUNT_STATUS_META, getEnumMeta, TICKET_CATEGORY_META } from '@/utils/enumLabels'
import {
  createSupportTicketApi,
  type BackendSupportTicketDto,
  type CreateSupportTicketRequestDto,
} from '../api/supportApi'
import { TICKET_LIMITS } from '../types/support.types'
import { UnresolvedTicketCreations } from './UnresolvedTicketCreations'

/**
 * A ticket created at the desk is for a member, so the facility category (room and equipment, reported by staff
 * and coaches about the building) is not offered here.
 */
const ON_BEHALF_CATEGORIES = ['PAYMENT', 'CLASS', 'ACCOUNT', 'OTHER'] as const

const SEARCH_MIN = 3
const SEARCH_MAX = 100

const UNRESOLVED_MESSAGE =
  'Chưa xác nhận được phiếu đã được tạo hay chưa. Hệ thống không tự gửi lại và đã khóa việc tạo đúng phiếu này; hãy bấm "Kiểm tra phiếu" để đối chiếu.'

/** One ticket creation, as far as the browser can tell: the member, the category and a fingerprint of the text. */
const ticketOperationId = (memberId: number, category: string, title: string, content: string) =>
  `${memberId}:${category}:${fingerprintText(`${title}\n${content}`)}`

class TicketMismatchError extends UnverifiedAcknowledgementError {
  readonly returnedId: number
  constructor(returnedId: number) {
    super('phiếu hỗ trợ (không khớp học viên hoặc nội dung đã chọn)')
    this.returnedId = returnedId
  }
}

/**
 * A 2xx answer is only trusted when it names a real ticket of the selected member with the category and title that were
 * sent. Anything else may mean the write landed somewhere else, so it is an unknown outcome and the returned ticket is
 * never opened as the member's result.
 */
function verifyCreatedTicket(
  answer: unknown,
  sent: { ownerId: number; category: string; title: string; content: string },
): BackendSupportTicketDto {
  if (!isRecord(answer) || !isPositiveId(answer.id)) throw new UnverifiedAcknowledgementError('phiếu hỗ trợ')
  // SupportTicketService.CreateAsync stores `Title.Trim()` and `Content.Trim()` and nothing else, and the request sent
  // here is already trimmed, so the stored content must equal what was sent. A reply without the content cannot be verified.
  if (
    answer.ownerId !== sent.ownerId ||
    answer.category !== sent.category ||
    answer.title !== sent.title ||
    answer.content !== sent.content
  ) {
    throw new TicketMismatchError(answer.id)
  }
  return answer as unknown as BackendSupportTicketDto
}

const textareaClass = `${managementControl} w-full resize-y`

export interface CreateTicketOnBehalfDialogProps {
  onClose: () => void
  /** The ticket exists on the server; the caller reloads the queue. Called once per created ticket. */
  onCreated: (ticket: BackendSupportTicketDto) => void
}

/**
 * R10 · UC17 Alternative 1: the receptionist creates a ticket for a member at the desk.
 * Sends the selected member's real id as `ownerId` (POST /api/support-tickets, allowed by the backend only for
 * `ticket.handle`). Errors stay inside this dialog, entered values survive a failure, and a single submission
 * is guaranteed by a ref lock, so a ticket is never created twice by this form.
 */
export function CreateTicketOnBehalfDialog({ onClose, onCreated }: CreateTicketOnBehalfDialogProps) {
  const { showToast } = useToast()
  const [search, setSearch] = useState('')
  const [matches, setMatches] = useState<MemberDirectoryItem[]>()
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [member, setMember] = useState<MemberDirectoryItem>()
  const [category, setCategory] = useState<(typeof ON_BEHALF_CATEGORIES)[number]>('PAYMENT')
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const submitLock = useRef(false)
  // Creates whose outcome is not settled are kept per staff account in the browser: closing this dialog, reopening it,
  // leaving the page or reloading does not lift the fence.
  const { session } = useAuth()
  const accountId = session?.user.id ?? 'anonymous'
  const ledger = useMutationLedger(accountId, 'ticket')
  const operationId = member ? ticketOperationId(member.id, category, title.trim(), content.trim()) : undefined
  const fenced = operationId !== undefined && ledger[operationId] !== undefined

  async function runSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (searching) return
    const term = search.trim()
    if (term.length < SEARCH_MIN || term.length > SEARCH_MAX) {
      setSearchError(`Nhập từ ${SEARCH_MIN} đến ${SEARCH_MAX} ký tự: tên, email, số điện thoại hoặc mã học viên.`)
      return
    }
    setSearching(true)
    setSearchError('')
    setMatches(undefined)
    try {
      const page = await listManagedMembers({ search: term, page: 1 })
      setMatches(page.items)
    } catch (err) {
      setSearchError(
        err instanceof ApiError && err.status === 403
          ? 'Bạn không có quyền tra cứu học viên.'
          : err instanceof Error
            ? stripRuleCodes(err.message)
            : 'Chưa tìm được học viên.',
      )
    } finally {
      setSearching(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitLock.current) return
    const cleanTitle = title.trim()
    const cleanContent = content.trim()
    if (!member) {
      setError('Vui lòng tìm và chọn học viên cần tạo phiếu hộ.')
      return
    }
    if (!cleanTitle) {
      setError('Vui lòng nhập tiêu đề phiếu.')
      return
    }
    if (cleanTitle.length > TICKET_LIMITS.title) {
      setError(`Tiêu đề không được vượt quá ${TICKET_LIMITS.title} ký tự.`)
      return
    }
    if (!cleanContent) {
      setError('Vui lòng nhập nội dung phiếu.')
      return
    }
    if (cleanContent.length > TICKET_LIMITS.content) {
      setError(`Nội dung không được vượt quá ${TICKET_LIMITS.content.toLocaleString('vi-VN')} ký tự.`)
      return
    }
    submitLock.current = true
    setSubmitting(true)
    setError('')
    const operation = ticketOperationId(member.id, category, cleanTitle, cleanContent)
    if (readMutationLedger(accountId, 'ticket', operation)) return
    // Written before the request leaves: a reload while it is in flight leaves the fence behind. The start time is
    // the time of THIS attempt and is reused, never reset, by every later write of the entry.
    const startedAt = Date.now()
    const fence = {
      memberId: member.id,
      category,
      contentFingerprint: fingerprintText(cleanContent),
      contentLength: cleanContent.length,
    }
    writeMutationLedger(accountId, 'ticket', operation, {
      state: 'in-flight',
      action: 'CREATE_TICKET',
      label: cleanTitle,
      at: startedAt,
      detail: fence,
    })
    const payload: CreateSupportTicketRequestDto = {
      ownerId: member.id,
      category,
      title: cleanTitle,
      content: cleanContent,
    }
    try {
      const created = verifyCreatedTicket(await createSupportTicketApi(payload), {
        ownerId: member.id,
        category,
        title: cleanTitle,
        content: cleanContent,
      })
      removeMutationLedger(accountId, 'ticket', operation)
      showToast({
        variant: 'success',
        title: `Đã tạo phiếu HT-${created.id} cho ${member.fullName}`,
        description: 'Phiếu hiển thị trong "Phiếu của tôi" của học viên và trong hàng đợi này.',
      })
      onCreated(created)
    } catch (err) {
      // Nothing is retried here. A rejection keeps the form for correction; an unknown outcome asks the user to check first.
      const failure = classifyMutationFailure(err, 'Không thể tạo phiếu hỗ trợ lúc này.', UNRESOLVED_MESSAGE)
      if (failure.kind === 'unresolved') {
        writeMutationLedger(accountId, 'ticket', operation, {
          state: 'unknown',
          action: 'CREATE_TICKET',
          label: cleanTitle,
          at: startedAt,
          traceId: failure.traceId,
          detail: err instanceof TicketMismatchError ? { ...fence, returnedId: err.returnedId } : fence,
        })
      } else {
        removeMutationLedger(accountId, 'ticket', operation)
      }
      setError(failure.kind === 'unresolved' ? UNRESOLVED_MESSAGE : failure.message)
    } finally {
      submitLock.current = false
      setSubmitting(false)
    }
  }

  return (
    <ManagementDialog
      title="Tạo phiếu hộ học viên"
      compact
      onClose={() => {
        if (!submitLock.current) onClose()
      }}
    >
      <div className="flex flex-col gap-4">
        {error && (
          <p
            role="alert"
            data-testid="ticket-on-behalf-error"
            className="rounded-lg border border-status-danger/40 bg-status-danger/10 px-3.5 py-2.5 font-sans text-[12.5px] font-medium text-rose-300"
          >
            {error}
          </p>
        )}

        {operationId !== undefined && ledger[operationId] && !submitting && (
          <UnresolvedTicketCreations
            accountId={accountId}
            entries={[{ id: operationId, entry: ledger[operationId] }]}
            onConfirmed={onCreated}
          />
        )}

        {member ? (
          <div
            data-testid="ticket-on-behalf-member"
            className="flex items-start justify-between gap-3 rounded-lg border border-white/[0.09] bg-white/[0.03] px-3.5 py-3"
          >
            <div className="min-w-0">
              <p className="text-xs text-text-muted">Học viên đứng tên phiếu</p>
              <p className="break-words font-medium text-text-primary">{member.fullName}</p>
              <p className="break-words font-mono text-xs text-text-secondary">
                {member.memberCode} · {member.email}
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              className="shrink-0 whitespace-nowrap"
              disabled={submitting}
              onClick={() => {
                setMember(undefined)
                setError('')
              }}
            >
              Đổi học viên
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <form onSubmit={(event) => void runSearch(event)} className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="min-w-0 flex-1">
                <TextField
                  label="Tìm học viên"
                  required
                  value={search}
                  maxLength={SEARCH_MAX}
                  placeholder="Tên, email, số điện thoại hoặc mã học viên"
                  error={searchError || undefined}
                  disabled={searching}
                  onChange={(event) => {
                    setSearch(event.target.value)
                    setSearchError('')
                  }}
                />
              </div>
              <Button type="submit" variant="secondary" className="whitespace-nowrap" isLoading={searching} loadingText="Đang tìm…">
                Tìm học viên
              </Button>
            </form>
            {matches && matches.length === 0 && (
              <p role="status" className="text-sm text-text-secondary">
                Không tìm thấy học viên phù hợp.
              </p>
            )}
            {matches && matches.length > 0 && (
              <ul aria-label="Kết quả tìm học viên" className="flex max-h-56 flex-col gap-2 overflow-y-auto">
                {matches.map((item) => {
                  const status = getEnumMeta(ACCOUNT_STATUS_META, item.status, item.status)
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setMember(item)
                          setError('')
                        }}
                        className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#0b0d12] px-3.5 py-2.5 text-left transition-colors hover:border-brand-orange/60 focus-visible:outline-2 focus-visible:outline-brand-orange"
                      >
                        <span className="min-w-0">
                          <span className="block break-words text-sm font-medium text-text-primary">{item.fullName}</span>
                          <span className="block break-words font-mono text-xs text-text-secondary">
                            {item.memberCode} · {item.email}
                          </span>
                        </span>
                        <StatusDot
                          tone={status.tone === 'neutral' ? 'muted' : status.tone}
                          label={status.label}
                          className="shrink-0 whitespace-nowrap"
                        />
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        )}

        <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-4" aria-label="Phiếu hỗ trợ tạo hộ">
          <label className="flex flex-col gap-2 text-[13px] font-medium text-text-primary">
            <span>
              Loại phiếu <span aria-hidden="true" className="text-brand-orange">*</span>
            </span>
            <Select
              value={category}
              disabled={submitting}
              aria-label="Loại phiếu"
              onChange={(event) => setCategory(event.target.value as (typeof ON_BEHALF_CATEGORIES)[number])}
            >
              {ON_BEHALF_CATEGORIES.map((code) => (
                <option key={code} value={code}>
                  {TICKET_CATEGORY_META[code].label}
                </option>
              ))}
            </Select>
          </label>
          <TextField
            label="Tiêu đề"
            required
            value={title}
            maxLength={TICKET_LIMITS.title}
            disabled={submitting}
            onChange={(event) => {
              setTitle(event.target.value)
              setError('')
            }}
          />
          <label className="flex flex-col gap-2 text-[13px] font-medium text-text-primary">
            <span>
              Nội dung ({content.length}/{TICKET_LIMITS.content.toLocaleString('vi-VN')}){' '}
              <span aria-hidden="true" className="text-brand-orange">*</span>
            </span>
            <textarea
              rows={4}
              maxLength={TICKET_LIMITS.content}
              value={content}
              disabled={submitting}
              aria-label="Nội dung phiếu"
              className={textareaClass}
              onChange={(event) => {
                setContent(event.target.value)
                setError('')
              }}
            />
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" disabled={submitting} onClick={onClose}>
              Hủy
            </Button>
            <Button
              type="submit"
              variant="primary"
              className="whitespace-nowrap"
              disabled={submitting || fenced}
              isLoading={submitting}
              loadingText="Đang tạo phiếu…"
            >
              Tạo phiếu
            </Button>
          </div>
        </form>
      </div>
    </ManagementDialog>
  )
}
