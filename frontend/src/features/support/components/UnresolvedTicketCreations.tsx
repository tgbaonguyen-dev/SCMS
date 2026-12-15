import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/hooks/useToast'
import { fingerprintText, removeMutationLedger, type LedgerEntry } from '@/lib/http/mutationLedger'
import { TICKET_CATEGORY_META } from '@/utils/enumLabels'
import { getSupportTicketDetailApi, getSupportTicketsApi, type BackendSupportTicketDto } from '../api/supportApi'

/** Clock difference tolerated between this browser and the server when listing tickets created during an attempt. */
const CLOCK_SKEW_MS = 2 * 60 * 1000
const PAGE_SIZE = 100
const MAX_PAGES = 5
/** Most candidates whose detail is read; the rest are reported, never silently dropped. */
const MAX_CANDIDATES = 10
const EXCERPT_LENGTH = 160

export interface UnresolvedTicketEntry {
  id: string
  entry: LedgerEntry
}

interface CheckResult {
  tone: 'info' | 'warning'
  text: string
  candidates: BackendSupportTicketDto[]
}

const formatTime = (iso: string | number) =>
  new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })

/**
 * Tickets created for a member whose outcome is not settled. The server has no request identifier for a ticket, so a
 * ticket with the same owner, category, title AND content (read from the ticket detail, which the list does not carry) is
 * only a CANDIDATE: matching text is not proof of identity and does not make the creation idempotent (someone else, or
 * an earlier attempt, can have created the same text). The lock is lifted only when the staff member recognises one of
 * the candidates as the ticket just created; a read that finds nothing, or content that cannot be verified, keeps it,
 * because the first request may still be committing. Nothing is ever sent again from here.
 */
export function UnresolvedTicketCreations({
  accountId,
  entries,
  onConfirmed,
}: {
  accountId: string
  entries: UnresolvedTicketEntry[]
  /** Called after the staff member confirmed a candidate (the fence is already removed). */
  onConfirmed: (ticket: BackendSupportTicketDto) => void
}) {
  const { showToast } = useToast()
  const [checkingId, setCheckingId] = useState<string>()
  const [results, setResults] = useState<Record<string, CheckResult>>({})

  if (entries.length === 0) return null

  async function check({ id, entry }: UnresolvedTicketEntry) {
    if (checkingId) return
    const memberId = Number(entry.detail?.memberId)
    const category = String(entry.detail?.category ?? '')
    const fingerprint = entry.detail?.contentFingerprint
    const length = entry.detail?.contentLength
    setCheckingId(id)
    const say = (result: CheckResult) => setResults((previous) => ({ ...previous, [id]: result }))
    try {
      if (typeof fingerprint !== 'string' || typeof length !== 'number') {
        throw new Error('Không có nội dung gốc để đối chiếu.')
      }
      // 1) Same owner, category, title, created after the attempt began (the original start time, never reset).
      const sameHeader: BackendSupportTicketDto[] = []
      for (let page = 1; page <= MAX_PAGES; page += 1) {
        const result = await getSupportTicketsApi({ memberId, page, pageSize: PAGE_SIZE })
        sameHeader.push(
          ...result.items.filter(
            (ticket) =>
              ticket.ownerId === memberId &&
              ticket.category === category &&
              ticket.title === entry.label &&
              Date.parse(ticket.createdAt) >= entry.at - CLOCK_SKEW_MS,
          ),
        )
        if (!result.items.length || page * PAGE_SIZE >= result.totalCount) break
        if (page === MAX_PAGES) throw new Error('Danh sách phiếu quá dài để đối chiếu.')
      }
      // 2) The content is only in the ticket detail: read it and compare it with what was submitted.
      const toRead = sameHeader.slice(0, MAX_CANDIDATES)
      const details = await Promise.allSettled(toRead.map((ticket) => getSupportTicketDetailApi(ticket.id)))
      const candidates: BackendSupportTicketDto[] = []
      let unreadable = 0
      for (const outcome of details) {
        if (outcome.status !== 'fulfilled') {
          unreadable += 1
          continue
        }
        const ticket = outcome.value
        if (
          ticket.ownerId === memberId &&
          ticket.category === category &&
          ticket.title === entry.label &&
          typeof ticket.content === 'string' &&
          ticket.content.length === length &&
          fingerprintText(ticket.content) === fingerprint
        ) {
          candidates.push(ticket)
        }
      }
      const caveats = [
        sameHeader.length > MAX_CANDIDATES ? `${sameHeader.length - MAX_CANDIDATES} phiếu giống tiêu đề chưa được đọc nội dung.` : '',
        unreadable ? `${unreadable} phiếu giống tiêu đề không đọc được chi tiết nên chưa đối chiếu được nội dung.` : '',
      ]
        .filter(Boolean)
        .join(' ')
      say(
        candidates.length
          ? {
              tone: 'info',
              text: `Có phiếu trùng chủ phiếu, nhóm, tiêu đề, nội dung và thời điểm. Trùng nội dung chỉ giúp nhận diện ứng viên, không chứng minh đó là phiếu vừa tạo (có thể của người khác hoặc một lần tạo trước): xem kỹ chi tiết rồi chỉ xác nhận khi chắc chắn. ${caveats}`.trim(),
              candidates,
            }
          : {
              tone: 'warning',
              text: `Chưa thấy phiếu nào khớp cả tiêu đề lẫn nội dung. Điều đó không chứng minh phiếu chưa được tạo: máy chủ có thể còn đang xử lý. Việc tạo phiếu này vẫn bị khóa; hãy kiểm tra lại sau ít phút. ${caveats}`.trim(),
              candidates: [],
            },
      )
    } catch {
      say({
        tone: 'warning',
        text: 'Chưa đọc được hoặc chưa đối chiếu được danh sách phiếu. Việc tạo phiếu này vẫn bị khóa để tránh tạo trùng; hãy thử kiểm tra lại.',
        candidates: [],
      })
    } finally {
      setCheckingId(undefined)
    }
  }

  function confirm(id: string, ticket: BackendSupportTicketDto) {
    removeMutationLedger(accountId, 'ticket', id)
    showToast({
      variant: 'success',
      title: `Đã xác nhận phiếu HT-${ticket.id}`,
      description: 'Lần tạo trước đã thành công dù chưa nhận được phản hồi. Không cần tạo lại.',
    })
    onConfirmed(ticket)
  }

  return (
    <div className="flex flex-col gap-3" data-testid="ticket-unresolved-list">
      {entries.map((item) => {
        const result = results[item.id]
        const returnedId = item.entry.detail?.returnedId
        return (
          <div
            key={item.id}
            role="alert"
            data-testid="ticket-unresolved"
            className="flex flex-col gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 font-sans text-[12.5px] font-medium text-amber-200"
          >
            <p>
              Chưa biết phiếu “{item.entry.label}” (tạo hộ học viên lúc {formatTime(item.entry.at)}) đã được tạo hay chưa.
              Hệ thống không tự gửi lại. Việc tạo đúng phiếu này bị khóa trên trình duyệt này, kể cả khi đóng hộp thoại,
              chuyển trang hoặc tải lại, và chỉ mở khi bạn xác nhận được phiếu đã tạo.
            </p>
            {returnedId !== undefined && (
              <p>
                Máy chủ trả về phiếu HT-{String(returnedId)} không khớp học viên hoặc nội dung đã chọn. Báo quản lý để kiểm
                tra phiếu đó.
              </p>
            )}
            <p className="font-normal">
              Nếu kiểm tra nhiều lần vẫn không rõ, báo quản lý hoặc bộ phận kỹ thuật kèm tiêu đề, học viên và thời điểm trên
              {item.entry.traceId ? ` (mã vết ${item.entry.traceId})` : ''} để đối chiếu trực tiếp trên máy chủ. Khóa này chỉ
              nằm trong trình duyệt này; không có tác dụng với máy hoặc trình duyệt khác. Sửa tiêu đề hoặc nội dung sẽ tạo một
              phiếu mới và có thể trùng phiếu trước.
            </p>
            {result && <p className={result.tone === 'warning' ? 'text-amber-100' : 'text-text-secondary'}>{result.text}</p>}
            {result?.candidates.map((ticket) => (
              <div
                key={ticket.id}
                data-testid="ticket-candidate"
                className="flex flex-col gap-1.5 rounded-md border border-white/[0.09] bg-black/20 px-3 py-2"
              >
                <span className="font-mono text-xs text-text-primary">
                  HT-{ticket.id} · {formatTime(ticket.createdAt)} · {ticket.status}
                </span>
                <span className="text-xs text-text-secondary">
                  {ticket.ownerName} · {TICKET_CATEGORY_META[ticket.category as keyof typeof TICKET_CATEGORY_META]?.label ?? ticket.category} · {ticket.title}
                </span>
                <span className="break-words text-xs font-normal text-text-secondary">
                  {(ticket.content ?? '').slice(0, EXCERPT_LENGTH)}
                  {(ticket.content ?? '').length > EXCERPT_LENGTH ? '…' : ''}
                </span>
                <div>
                  <Button type="button" variant="secondary" onClick={() => confirm(item.id, ticket)}>
                    Đây đúng là phiếu vừa tạo
                  </Button>
                </div>
              </div>
            ))}
            <div>
              <Button
                type="button"
                variant="secondary"
                isLoading={checkingId === item.id}
                loadingText="Đang kiểm tra…"
                onClick={() => void check(item)}
              >
                Kiểm tra phiếu
              </Button>
            </div>
          </div>
        )
      })}
    </div>
  )
}
