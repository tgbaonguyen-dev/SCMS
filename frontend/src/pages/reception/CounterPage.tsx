import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Button } from '@/components/ui/Button'
import { DeskRegistrationForm, type DeskMember } from './DeskRegistrationForm'
import { managementControl } from '@/components/management/managementPresentation'
import { getPublicMembershipPlansApi, purchaseMembershipApi } from '@/features/membership/api/membershipApi'
import { createEnrollmentApi, getPublicClassesApi } from '@/features/scheduling/api/schedulingApi'
import { createOrderQrApi, getOrderDetailApi, type BackendOrderDto } from '@/features/payments/api/paymentsApi'
import { httpRequest } from '@/lib/http/httpClient'
import { formatVnd } from '@/utils/currency'
import { formatDateTimeVn } from '@/utils/date'
import { transactionStatuses } from '@/utils/enumLabels'

interface Product { id: number; name: string; price: number }
const title = 'font-display text-3xl font-bold text-text-primary'
const panel = 'grid min-w-0 gap-4 rounded border border-border-default bg-bg-surface p-5'
const errorText = (err: unknown) => err instanceof Error ? err.message : 'Chưa thể hoàn tất thao tác.'

export function CounterPage({ permissions, onNavigate }: { permissions: string[]; onNavigate: (path: string) => void }) {
  const [register, setRegister] = useState(false)
  const [member, setMember] = useState<DeskMember>()
  const [matches, setMatches] = useState<DeskMember[]>()
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [kind, setKind] = useState(permissions.includes('membership.sell') ? 'plan' : 'class')
  const [products, setProducts] = useState<Product[]>([])
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!member) return
    const controller = new AbortController()
    async function load() {
      if (kind === 'plan') return getPublicMembershipPlansApi(controller.signal)
      const items: Product[] = []
      for (let page = 1; ; page++) {
        const result = await getPublicClassesApi({ page, pageSize: 50 }, controller.signal)
        items.push(...result.items)
        if (!result.items.length || items.length >= result.totalCount) return items
      }
    }
    void load().then(rows => { if (!controller.signal.aborted) setProducts(rows) })
      .catch(err => { if (!controller.signal.aborted) setError(errorText(err)) })
    return () => controller.abort()
  }, [kind, member, attempt])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const values = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setError('')
    setNotice('')
    try {
      if (member) {
        const product = Number(values.product)
        const result = kind === 'plan'
          ? await purchaseMembershipApi({ memberId: member.id, planId: product, paymentMethod: 'VIETQR' })
          : await createEnrollmentApi({ memberId: member.id, classId: product, paymentMethod: 'VIETQR' })
        if (result.orderId) {
          let qrError = ''
          try { await createOrderQrApi(result.orderId) } catch (err) { qrError = errorText(err) }
          onNavigate('/reception/orders?orderId=' + result.orderId + (qrError ? '&qrFailed=1' : ''))
        } else setNotice('Đã đăng ký lớp miễn phí cho ' + member.fullName + '.')
      } else {
        setMatches(undefined)
        const result = await httpRequest<{ items: DeskMember[] }>('/api/members/lookup', { query: { search: String(values.search).trim(), pageSize: 20 } })
        setMatches(result.items)
      }
    } catch (err) { setError(errorText(err)) } finally { setBusy(false) }
  }

  return <section className="grid gap-5">
    <h1 className={title}>Phục vụ tại quầy</h1>
    {!member && <div className="flex flex-wrap gap-3">
      {permissions.includes('member.view') && <Button disabled={busy} variant={!register ? 'primary' : 'secondary'} onClick={() => { setRegister(false); setError('') }}>Tìm học viên</Button>}
      {permissions.includes('member.register') && <Button disabled={busy} variant={register ? 'primary' : 'secondary'} onClick={() => { setRegister(true); setError('') }}>Thêm học viên</Button>}
    </div>}
    {error && <p role="alert" className="text-status-danger">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {!member && register && permissions.includes('member.register') ? <div className={panel}>
      <DeskRegistrationForm busy={busy} setBusy={setBusy} onCreated={created => {
        setMember(created)
        setNotice('Đã tạo tài khoản và gửi mật khẩu tạm qua email. Học viên sẽ đổi mật khẩu khi đăng nhập lần đầu.')
      }} />
    </div> : <form key={member?.id} className={panel} onSubmit={submit}>
      {member ? <>
        <h2 className="text-xl font-bold">{member.fullName} · {member.memberCode}</h2>
        <p>{member.email}</p>
        <Button disabled={busy} variant="secondary" onClick={() => { setMember(undefined); setMatches(undefined); setNotice(''); setError('') }}>Chọn học viên khác</Button>
        <label>Loại đơn <select className={managementControl} disabled={busy} value={kind} onChange={e => {
          if (kind !== e.target.value) {
            setProducts([])
            setKind(e.target.value)
            setError('')
          }
        }}>
          {permissions.includes('membership.sell') && <option value="plan">Gói thành viên</option>}
          {permissions.includes('enrollment.create') && <option value="class">Đăng ký lớp</option>}
        </select></label>
        <label>{kind === 'plan' ? 'Gói thành viên' : 'Lớp học'} <select key={kind} required name="product" className={managementControl} defaultValue="">
          <option value="" disabled>Chọn từ danh sách</option>{products.map(p => <option key={p.id} value={p.id}>{p.name} · {formatVnd(p.price)}</option>)}
        </select></label>
        {!products.length && <Button variant="secondary" onClick={() => { setError(''); setAttempt(attempt + 1) }}>Tải lại danh sách</Button>}
        <Button type="submit" disabled={busy || !products.length || !permissions.includes('payment.qr') || !permissions.includes(kind === 'plan' ? 'membership.sell' : 'enrollment.create')}>Xác nhận đăng ký</Button>
      </> : permissions.includes('member.view') ? <>
        <label className="grid gap-1">Tên, mã học viên, email hoặc số điện thoại<input name="search" className={managementControl} required /></label>
        <Button type="submit" disabled={busy}>Tra cứu</Button>
        {matches?.length === 0 && <p role="status">Không tìm thấy học viên.</p>}
        {matches?.map(m => <Button disabled={busy} variant="secondary" key={m.id} onClick={() => { setMember(m); setError('') }}>{m.fullName} · {m.memberCode} · {m.email}</Button>)}
      </> : <p>Chọn tác vụ được cấp quyền để tiếp tục.</p>}
    </form>}
  </section>
}

export function DeskOrderDetail({ id, canIssue }: { id: string; canIssue: boolean }) {
  const [order, setOrder] = useState<BackendOrderDto>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [checkedAt, setCheckedAt] = useState(() => Date.now())
  const [qrError, setQrError] = useState(new URLSearchParams(location.search).has('qrFailed') ? 'Đã tạo đơn. Chưa cấp được mã QR.' : '')
  const refresh = useCallback(async (signal?: AbortSignal) => {
    const item = await getOrderDetailApi(id, signal)
    if (!signal?.aborted) { setCheckedAt(Date.now()); setOrder(item); setError('') }
    return item
  }, [id])
  useEffect(() => {
    const controller = new AbortController()
    let timer: number
    async function poll() {
      try {
        const item = await refresh(controller.signal)
        if (item.status !== 'PENDING') return
      } catch (err) { if (!controller.signal.aborted) { setOrder(undefined); setError(errorText(err)) } }
      if (!controller.signal.aborted) timer = window.setTimeout(poll, 3000)
    }
    void poll()
    return () => { controller.abort(); clearTimeout(timer) }
  }, [refresh])
  async function issue() {
    setBusy(true)
    try { await createOrderQrApi(id); setQrError(''); await refresh() } catch (err) { setQrError(errorText(err)) }
    finally { setBusy(false) }
  }
  const pending = order?.status === 'PENDING' && Date.parse(order.expiresAt) > checkedAt
  return <section className={panel}><h1 className={title}>Chi tiết đơn hàng</h1>
    {error && <p role="alert">{error}</p>}
    {!order && !error && <p role="status">Đang tải đơn hàng…</p>}
    {order && <><h2 className="text-xl">{order.orderCode} · {formatVnd(order.amount)}</h2>
      <p>Học viên: {order.memberName}</p>
      <p>{order.itemName ?? (order.orderType === 'MEMBERSHIP' ? 'Gói thành viên' : order.orderType === 'CLASS' ? 'Đăng ký lớp' : 'Chênh lệch chuyển lớp')}</p>
      <p role="status">{order.status === 'PENDING' && !pending ? 'Hết hạn' : transactionStatuses[order.status]?.label ?? 'Chưa xác định'}</p>
      {order.paidAt && <p>Đã thanh toán lúc {formatDateTimeVn(order.paidAt)}</p>}
      <p>Hạn thanh toán: {formatDateTimeVn(order.expiresAt)}</p>
      {pending && (order.qrContent ? <div><QRCodeSVG role="img" aria-label="Mã VietQR thanh toán tại quầy" value={order.qrContent} size={230} marginSize={4}/>
        <p>{order.accountName} · {order.accountNumber}</p><p>Nội dung chuyển khoản: {order.transferContent}</p></div>
        : canIssue && <Button disabled={busy} onClick={issue}>Tạo mã VietQR</Button>)}
      {pending && qrError && <p role="alert">{qrError}</p>}
    </>}
  </section>
}
