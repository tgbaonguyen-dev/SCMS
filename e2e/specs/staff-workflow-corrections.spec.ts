import { expect, test, type Page, type Route } from '@playwright/test'
import { isBackendReady, loginCached, SEEDED_ACCOUNTS } from '../helpers/auth.ts'

/**
 * Reception and manager workflow corrections, checked with every mutating call answered by the test itself
 * (route.fulfill), so nothing is written. Reads are either answered here (fixed data for exact assertions) or real
 * (settings), and the specs that need a backend skip when none is running.
 *
 * Covered here: needs-action dialogs, cash note limit, receipt choice on the orders tab, order codes on receipts,
 * notification labels, the payment audit filter and the opening-hours message. Flows that create real data
 * (ticket on behalf, duplicate email, primary coach restore) are in staff-workflow-corrections-live.spec.ts.
 */

test.beforeEach(() => {
  // The first page loads of a fresh stack are slow; the default 30 seconds is not enough for a cold login.
  test.setTimeout(90_000)
})

const json = (route: Route, status: number, body: unknown) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

const paged = <T,>(items: T[]) => ({ items, page: 1, pageSize: 50, totalCount: items.length })

async function openAs(page: Page, account: typeof SEEDED_ACCOUNTS.receptionist | typeof SEEDED_ACCOUNTS.manager, path: string) {
  await loginCached(page, account)
  await page.goto(path)
}

const queueItem = (overrides: Record<string, unknown>) => ({
  id: 41,
  type: 'ORDER',
  orderCode: 'ORD-QUEUE-41',
  memberId: 7,
  memberName: 'Học Viên Hàng Đợi',
  email: 'hang.doi@example.test',
  reason: 'AMOUNT_MISMATCH',
  receivedAmount: 300_000,
  createdAt: '2026-12-10T03:00:00Z',
  ...overrides,
})

test.describe('needs-action queue', () => {
  test('shows the reasons the backend writes in Vietnamese, with no raw code', async ({ page }) => {
    await page.route(/\/api\/billing\/needs-action(\?|$)/, (route) =>
      json(
        route,
        200,
        paged([
          queueItem({ id: 41, reason: 'LATE_NO_SEAT', orderCode: 'ORD-LATE' }),
          queueItem({ id: 42, type: 'PAYMENT', reason: 'DUPLICATE', orderCode: 'ORD-DUP' }),
          queueItem({ id: 43, type: 'ENROLLMENT', reason: 'MEMBER_CANCELLED', orderCode: 'ORD-CANCELLED' }),
        ]),
      ),
    )
    await openAs(page, SEEDED_ACCOUNTS.receptionist, '/reception/needs-action')
    await expect(page.getByText('Tiền chuyển khoản về trễ khi lớp học đã đủ sĩ số.')).toBeVisible()
    await expect(page.getByText('Phát hiện giao dịch thanh toán trùng lặp cho cùng một đơn hàng.')).toBeVisible()
    await expect(page.getByText('Học viên đã hủy đăng ký — chờ ghi nhận hoàn tiền.')).toBeVisible()
    for (const code of ['LATE_NO_SEAT', 'DUPLICATE', 'MEMBER_CANCELLED']) {
      await expect(page.getByText(code, { exact: false })).toHaveCount(0)
    }
  })

  test('a rejected transfer keeps the dialog open with its values and sends exactly one write', async ({ page }) => {
    const writes: string[] = []
    await page.route(/\/api\/billing\/needs-action(\?|$)/, (route) => json(route, 200, paged([queueItem({})])))
    await page.route(/\/api\/billing\/needs-action\/\d+\/resolve$/, (route) => {
      writes.push(route.request().postData() ?? '')
      return json(route, 409, { code: 'CLASS_FULL', message: 'Lớp đích đã đủ sĩ số.', traceId: 'trace-test' })
    })
    await openAs(page, SEEDED_ACCOUNTS.receptionist, '/reception/needs-action')
    await page.getByRole('button', { name: 'Chuyển lớp' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByPlaceholder('Nhập mã lớp đích (classId)...').fill('12')
    await dialog.getByPlaceholder('Khách đồng ý chuyển sang lớp khác...').fill('Học viên đồng ý đổi lớp')
    await dialog.getByRole('button', { name: 'Xác nhận chuyển lớp' }).click()

    await expect(dialog.getByTestId('needs-action-dialog-error')).toContainText('Lớp đích đã đủ sĩ số.')
    await expect(dialog.getByPlaceholder('Nhập mã lớp đích (classId)...')).toHaveValue('12')
    await expect(dialog.getByPlaceholder('Khách đồng ý chuyển sang lớp khác...')).toHaveValue('Học viên đồng ý đổi lớp')
    expect(writes).toHaveLength(1)
    expect(JSON.parse(writes[0])).toMatchObject({ action: 'TRANSFER_CLASS', targetClassId: 12 })
  })

  test('an unknown refund outcome is not retried and the dialog keeps the entered values', async ({ page }) => {
    const writes: string[] = []
    await page.route(/\/api\/billing\/needs-action(\?|$)/, (route) => json(route, 200, paged([queueItem({})])))
    await page.route(/\/api\/refunds$/, (route) => {
      if (route.request().method() !== 'POST') return route.fallback()
      writes.push(route.request().postData() ?? '')
      return json(route, 503, { code: 'UNAVAILABLE', message: 'Dịch vụ tạm thời gián đoạn.' })
    })
    // refund.record is not a default permission of the receptionist role, so the manager records the refund.
    await openAs(page, SEEDED_ACCOUNTS.manager, '/reception/needs-action')
    await page.getByRole('button', { name: 'Ghi nhận đã hoàn tiền' }).click()
    const dialog = page.getByRole('dialog')

    // A reference with a space is stopped before any write.
    await dialog.getByPlaceholder('VD: FT263370918273 hoặc PHIEUCHI012').fill('FT 123')
    await dialog.getByRole('button', { name: 'Xác nhận đã hoàn tiền' }).click()
    await expect(dialog.getByTestId('needs-action-dialog-error')).toContainText('chỉ gồm chữ và số')
    expect(writes).toHaveLength(0)

    await dialog.getByPlaceholder('VD: FT263370918273 hoặc PHIEUCHI012').fill('FT123456')
    await dialog.getByRole('button', { name: 'Xác nhận đã hoàn tiền' }).click()
    await expect(dialog.getByTestId('needs-action-dialog-error')).toContainText('Hệ thống không tự gửi lại')
    await expect(dialog.getByPlaceholder('VD: FT263370918273 hoặc PHIEUCHI012')).toHaveValue('FT123456')
    expect(writes).toHaveLength(1)
    expect(JSON.parse(writes[0])).toMatchObject({ referenceCode: 'FT123456', sourceType: 'ORDER', sourceId: 41 })
  })

  const resolved = { order: { id: 41, memberId: 7, status: 'RESOLVED' }, differenceOrder: null }
  const awaiting = {
    order: { id: 41, memberId: 7, status: 'NEEDS_REVIEW' },
    differenceOrder: {
      id: 90,
      orderCode: 'ORD-DIFF-90',
      memberId: 7,
      orderType: 'CLASS_DIFFERENCE',
      amount: 150_000,
      status: 'PENDING',
      expiresAt: '2026-12-20T03:00:00Z',
    },
  }
  const orderBody = (id: number, status: string, orderType = 'CLASS', overrides: Record<string, unknown> = {}) => ({
    id,
    orderCode: id === 41 ? 'ORD-QUEUE-41' : 'ORD-DIFF-90',
    memberId: 7,
    memberName: 'Học Viên Hàng Đợi',
    orderType,
    amount: id === 41 ? 300_000 : 150_000,
    status,
    createdAt: '2026-12-10T03:00:00Z',
    ...overrides,
  })

  async function openTransfer(page: Page) {
    await page.getByRole('button', { name: 'Chuyển lớp' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByPlaceholder('Nhập mã lớp đích (classId)...').fill('12')
    return dialog
  }

  async function submitTransfer(page: Page) {
    const dialog = await openTransfer(page)
    await dialog.getByRole('button', { name: 'Xác nhận chuyển lớp' }).click()
    return dialog
  }

  const unavailable = (route: Route) => json(route, 503, { code: 'UNAVAILABLE', message: 'Dịch vụ tạm thời gián đoạn.' })

  test('a transfer that needs an extra payment keeps the item, shows the order and closes every source action', async ({ page }) => {
    const writes: string[] = []
    await page.route(/\/api\/billing\/needs-action(\?|$)/, (route) => json(route, 200, paged([queueItem({})])))
    await page.route(/\/api\/billing\/needs-action\/\d+\/resolve$/, (route) => {
      writes.push(route.request().postData() ?? '')
      return json(route, 200, awaiting)
    })
    // The manager holds `refund.record`, so the refund action is rendered and must be closed as well.
    await openAs(page, SEEDED_ACCOUNTS.manager, '/reception/needs-action')
    await submitTransfer(page)
    const note = page.getByTestId('needs-action-awaiting-difference')
    await expect(note).toContainText('ORD-DIFF-90')
    await expect(note).toContainText('chưa chuyển lớp xong')
    await expect(page.getByText('Đã chuyển lớp cho')).toHaveCount(0)
    for (const name of ['Chuyển lớp', 'Chấp nhận đơn', 'Ghi nhận đã hoàn tiền']) {
      await expect(page.getByRole('button', { name })).toBeDisabled()
    }
    // The marker survives a full reload: nothing is re-enabled by remounting.
    await page.reload()
    await expect(page.getByTestId('needs-action-awaiting-difference')).toContainText('ORD-DIFF-90')
    for (const name of ['Chuyển lớp', 'Chấp nhận đơn', 'Ghi nhận đã hoàn tiền']) {
      await expect(page.getByRole('button', { name })).toBeDisabled()
    }
    expect(writes).toHaveLength(1)
  })

  test('an expired difference order, read back, lets the item be handled again', async ({ page }) => {
    let diffStatus = 'PENDING'
    await page.route(/\/api\/billing\/needs-action(\?|$)/, (route) => json(route, 200, paged([queueItem({})])))
    await page.route(/\/api\/billing\/needs-action\/\d+\/resolve$/, (route) => json(route, 200, awaiting))
    await page.route(/\/api\/orders\/41$/, (route) => json(route, 200, orderBody(41, 'NEEDS_REVIEW')))
    await page.route(/\/api\/orders\/90$/, (route) => json(route, 200, orderBody(90, diffStatus, 'CLASS_DIFFERENCE')))
    await openAs(page, SEEDED_ACCOUNTS.receptionist, '/reception/needs-action')
    await submitTransfer(page)
    const note = page.getByTestId('needs-action-awaiting-difference')
    await note.getByRole('button', { name: 'Kiểm tra lại' }).click()
    await expect(note).toContainText('vẫn đang chờ thanh toán')
    await expect(page.getByRole('button', { name: 'Chuyển lớp' })).toBeDisabled()
    diffStatus = 'EXPIRED'
    await note.getByRole('button', { name: 'Kiểm tra lại' }).click()
    await expect(page.getByTestId('needs-action-awaiting-difference')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Chuyển lớp' })).toBeEnabled()
  })

  test('a transfer that completes removes the item from the queue', async ({ page }) => {
    let completed = false
    await page.route(/\/api\/billing\/needs-action(\?|$)/, (route) =>
      json(route, 200, paged(completed ? [] : [queueItem({})])),
    )
    await page.route(/\/api\/billing\/needs-action\/\d+\/resolve$/, (route) => {
      completed = true
      return json(route, 200, resolved)
    })
    await openAs(page, SEEDED_ACCOUNTS.receptionist, '/reception/needs-action')
    await submitTransfer(page)
    await expect(page.getByText('Không còn mục nào chờ xử lý')).toBeVisible()
  })

  const mismatched: Array<[string, unknown]> = [
    ['an empty object', { ok: true }],
    ['another order id', { order: { id: 99, memberId: 7, status: 'RESOLVED' }, differenceOrder: null }],
    ['another member', { order: { id: 41, memberId: 8, status: 'RESOLVED' }, differenceOrder: null }],
    ['no differenceOrder key', { order: { id: 41, memberId: 7, status: 'RESOLVED' } }],
    ['a pending order for another type', { ...awaiting, differenceOrder: { ...awaiting.differenceOrder, orderType: 'CLASS' } }],
    ['a difference for another member', { ...awaiting, differenceOrder: { ...awaiting.differenceOrder, memberId: 8 } }],
    ['a negative difference amount', { ...awaiting, differenceOrder: { ...awaiting.differenceOrder, amount: -1 } }],
  ]
  for (const [name, body] of mismatched) {
    test(`a 2xx answer with ${name} is an unknown outcome: fenced, one write, nothing re-enabled`, async ({ page }) => {
      const writes: string[] = []
      await page.route(/\/api\/billing\/needs-action(\?|$)/, (route) => json(route, 200, paged([queueItem({})])))
      await page.route(/\/api\/billing\/needs-action\/\d+\/resolve$/, (route) => {
        writes.push(route.request().postData() ?? '')
        return json(route, 200, body)
      })
      await openAs(page, SEEDED_ACCOUNTS.receptionist, '/reception/needs-action')
      const dialog = await submitTransfer(page)
      await expect(dialog.getByTestId('needs-action-dialog-error')).toContainText('Hệ thống không tự gửi lại')
      await expect(dialog.getByTestId('needs-action-unresolved')).toBeVisible()
      await expect(dialog.getByRole('button', { name: 'Xác nhận chuyển lớp' })).toBeDisabled()
      expect(writes).toHaveLength(1)
    })
  }

  test('a refund acknowledgement for another reference or source is an unknown outcome', async ({ page }) => {
    const writes: string[] = []
    await page.route(/\/api\/billing\/needs-action(\?|$)/, (route) => json(route, 200, paged([queueItem({})])))
    await page.route(/\/api\/refunds$/, (route) => {
      if (route.request().method() !== 'POST') return route.fallback()
      writes.push(route.request().postData() ?? '')
      return json(route, 201, { id: 5, sourceType: 'ORDER', sourceId: 99, amount: 300_000, referenceCode: 'FT123456', transferDate: '2026-12-15' })
    })
    await openAs(page, SEEDED_ACCOUNTS.manager, '/reception/needs-action')
    await page.getByRole('button', { name: 'Ghi nhận đã hoàn tiền' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByPlaceholder('VD: FT263370918273 hoặc PHIEUCHI012').fill('FT123456')
    await dialog.getByRole('button', { name: 'Xác nhận đã hoàn tiền' }).click()
    await expect(dialog.getByTestId('needs-action-unresolved')).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Xác nhận đã hoàn tiền' })).toBeDisabled()
    expect(writes).toHaveLength(1)
  })

  test('an unknown transfer outcome stays fenced after closing the dialog, navigating and reloading; no read unlocks it', async ({ page }) => {
    const writes: string[] = []
    let orderStatus = 'NEEDS_REVIEW'
    let listed = true
    await page.route(/\/api\/billing\/needs-action(\?|$)/, (route) =>
      json(route, 200, paged(listed ? [queueItem({})] : [])),
    )
    await page.route(/\/api\/billing\/needs-action\/\d+\/resolve$/, (route) => {
      writes.push(route.request().postData() ?? '')
      return unavailable(route)
    })
    await page.route(/\/api\/orders\/41$/, (route) => json(route, 200, orderBody(41, orderStatus)))
    await openAs(page, SEEDED_ACCOUNTS.receptionist, '/reception/needs-action')
    const dialog = await submitTransfer(page)
    await expect(dialog.getByTestId('needs-action-unresolved')).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Xác nhận chuyển lớp' })).toBeDisabled()

    // Closing the dialog does not lift anything: the card keeps the fence and every action.
    await dialog.getByRole('button', { name: 'Hủy' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const card = page.getByTestId('needs-action-unresolved')
    await expect(card).toContainText('không tự gửi lại')
    await expect(card).toContainText('báo quản lý')
    await expect(page.getByRole('button', { name: 'Chuyển lớp' })).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Chấp nhận đơn' })).toBeDisabled()

    // Navigating away and back, and a full reload, keep it.
    await page.goto('/reception')
    await page.goto('/reception/needs-action')
    await expect(page.getByTestId('needs-action-unresolved')).toBeVisible()
    await page.reload()
    await expect(page.getByTestId('needs-action-unresolved')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Chuyển lớp' })).toBeDisabled()

    // The order is still in review: that is not evidence that the write failed, so nothing is lifted.
    await page.getByTestId('needs-action-unresolved').getByRole('button', { name: 'Kiểm tra lại' }).click()
    await expect(page.getByTestId('needs-action-unresolved')).toContainText('không chứng minh')
    await expect(page.getByRole('button', { name: 'Chuyển lớp' })).toBeDisabled()
    // The item missing from the queue is not evidence either (it may have been handled by someone else, or not yet listed).
    listed = false
    await page.reload()
    await expect(page.getByText('Không còn mục nào chờ xử lý')).toBeVisible()

    // A delayed commit shows up later: the order is RESOLVED, which is authoritative, and only then is the fence lifted.
    listed = true
    orderStatus = 'RESOLVED'
    await page.reload()
    await expect(page.getByTestId('needs-action-unresolved')).toBeVisible()
    listed = false
    await page.getByTestId('needs-action-unresolved').getByRole('button', { name: 'Kiểm tra lại' }).click()
    await expect(page.getByText('Không còn mục nào chờ xử lý')).toBeVisible()
    await expect(page.getByTestId('needs-action-unresolved')).toHaveCount(0)
    expect(writes).toHaveLength(1)
  })

  test('an unknown refund outcome is lifted only by the refund in the history, never by an empty read', async ({ page }) => {
    const writes: string[] = []
    let recorded = false
    await page.route(/\/api\/billing\/needs-action(\?|$)/, (route) => json(route, 200, paged(recorded ? [] : [queueItem({})])))
    await page.route(/\/api\/refunds$/, (route) => {
      if (route.request().method() !== 'POST') return route.fallback()
      writes.push(route.request().postData() ?? '')
      return unavailable(route)
    })
    await page.route(/\/api\/refunds\?/, (route) =>
      json(
        route,
        200,
        paged(
          recorded
            ? [{ id: 8, sourceType: 'ORDER', sourceId: 41, memberId: 7, amount: 300_000, referenceCode: 'FT123456' }]
            : [{ id: 7, sourceType: 'ORDER', sourceId: 41, memberId: 7, amount: 300_000, referenceCode: 'OTHER99' }],
        ),
      ),
    )
    await openAs(page, SEEDED_ACCOUNTS.manager, '/reception/needs-action')
    await page.getByRole('button', { name: 'Ghi nhận đã hoàn tiền' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByPlaceholder('VD: FT263370918273 hoặc PHIEUCHI012').fill('FT123456')
    await dialog.getByRole('button', { name: 'Xác nhận đã hoàn tiền' }).click()
    await expect(dialog.getByTestId('needs-action-unresolved')).toBeVisible()
    await page.reload()

    // First read: negative. The server may still be committing, so the fence stays.
    await page.getByTestId('needs-action-unresolved').getByRole('button', { name: 'Kiểm tra lại' }).click()
    await expect(page.getByTestId('needs-action-unresolved')).toContainText('Chưa thấy khoản hoàn tiền')
    await expect(page.getByRole('button', { name: 'Ghi nhận đã hoàn tiền' })).toBeDisabled()

    // The delayed commit appears: the refund is found, the fence is lifted and nothing is sent again.
    recorded = true
    await page.getByTestId('needs-action-unresolved').getByRole('button', { name: 'Kiểm tra lại' }).click()
    await expect(page.getByText('Không còn mục nào chờ xử lý')).toBeVisible()
    expect(writes).toHaveLength(1)
  })

  test('a failed check keeps the item locked', async ({ page }) => {
    const writes: string[] = []
    await page.route(/\/api\/billing\/needs-action(\?|$)/, (route) => json(route, 200, paged([queueItem({})])))
    await page.route(/\/api\/refunds$/, (route) => {
      if (route.request().method() !== 'POST') return route.fallback()
      writes.push(route.request().postData() ?? '')
      return unavailable(route)
    })
    await page.route(/\/api\/refunds\?/, (route) => json(route, 500, { code: 'ERR', message: 'Lỗi máy chủ.' }))
    await openAs(page, SEEDED_ACCOUNTS.manager, '/reception/needs-action')
    await page.getByRole('button', { name: 'Ghi nhận đã hoàn tiền' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByPlaceholder('VD: FT263370918273 hoặc PHIEUCHI012').fill('FT123456')
    await dialog.getByRole('button', { name: 'Xác nhận đã hoàn tiền' }).click()
    await dialog.getByRole('button', { name: 'Kiểm tra lại' }).click()
    await expect(dialog.getByTestId('needs-action-unresolved')).toContainText('Chưa đọc được')
    await expect(dialog.getByRole('button', { name: 'Xác nhận đã hoàn tiền' })).toBeDisabled()
    expect(writes).toHaveLength(1)
  })

  test('the fence belongs to the staff account: another account is not blocked, the first one still is', async ({ page, context }) => {
    await page.route(/\/api\/billing\/needs-action(\?|$)/, (route) => json(route, 200, paged([queueItem({})])))
    await page.route(/\/api\/billing\/needs-action\/\d+\/resolve$/, unavailable)
    await openAs(page, SEEDED_ACCOUNTS.receptionist, '/reception/needs-action')
    await submitTransfer(page)
    await expect(page.getByTestId('needs-action-unresolved').first()).toBeVisible()

    // Same browser profile, another account (shared localStorage): the fence is not applied to it.
    const other = await context.newPage()
    await other.route(/\/api\/billing\/needs-action(\?|$)/, (route) => json(route, 200, paged([queueItem({})])))
    await openAs(other, SEEDED_ACCOUNTS.manager, '/reception/needs-action')
    await expect(other.getByRole('button', { name: 'Chuyển lớp' })).toBeEnabled()
    await expect(other.getByTestId('needs-action-unresolved')).toHaveCount(0)
    await other.close()

    await page.reload()
    await expect(page.getByRole('button', { name: 'Chuyển lớp' })).toBeDisabled()
  })

  test('a RESOLVED, EXPIRED or CANCELLED status of the wrong order never lifts the fence', async ({ page }) => {
    // Each answer carries the status that would settle the operation, but it describes another order.
    const wrongSources: Array<[string, Record<string, unknown>]> = [
      ['another order id', { id: 99 }],
      ['another member', { memberId: 8 }],
      ['another order code', { orderCode: 'ORD-OTHER-1' }],
      ['a membership order (a transfer needs a class order)', { orderType: 'MEMBERSHIP' }],
      ['an unknown order type', { orderType: 'GIFT' }],
      ['a missing member', { memberId: undefined }],
    ]
    let override: Record<string, unknown> = {}
    const writes: string[] = []
    await page.route(/\/api\/billing\/needs-action(\?|$)/, (route) => json(route, 200, paged([queueItem({})])))
    await page.route(/\/api\/billing\/needs-action\/\d+\/resolve$/, (route) => {
      writes.push(route.request().postData() ?? '')
      return unavailable(route)
    })
    await page.route(/\/api\/orders\/41$/, (route) => json(route, 200, orderBody(41, 'RESOLVED', 'CLASS', override)))
    await openAs(page, SEEDED_ACCOUNTS.receptionist, '/reception/needs-action')
    const first = await submitTransfer(page)
    // The answer must have arrived before the page is reloaded (a reload during the request is itself an unknown outcome).
    await expect(first.getByTestId('needs-action-dialog-error')).toContainText('Hệ thống không tự gửi lại')
    for (const [name, change] of wrongSources) {
      override = change
      // A reload starts every case without the previous case's message (the fence itself is persisted).
      await page.reload()
      const notice = page.getByTestId('needs-action-unresolved')
      await notice.getByRole('button', { name: 'Kiểm tra lại' }).click()
      await expect(notice, name).toContainText(/Máy chủ trả về một đơn không khớp|Chưa đọc được hoặc chưa xác lập/)
      await expect(page.getByRole('button', { name: 'Chuyển lớp' }), name).toBeDisabled()
    }
    await expect(page.getByText('đã được xử lý')).toHaveCount(0)
    expect(writes).toHaveLength(1)
    // The right order is what settles it.
    override = {}
    await page.reload()
    await expect(page.getByTestId('needs-action-unresolved')).toBeVisible()
    await page.route(/\/api\/billing\/needs-action(\?|$)/, (route) => json(route, 200, paged([])))
    await page.getByTestId('needs-action-unresolved').getByRole('button', { name: 'Kiểm tra lại' }).click()
    await expect(page.getByText('Không còn mục nào chờ xử lý')).toBeVisible()
    expect(writes).toHaveLength(1)
  })

  test('an expired or cancelled difference order that is not the one created never lifts the fence', async ({ page }) => {
    const wrongDifferences: Array<[string, string, Record<string, unknown>]> = [
      ['another id', 'EXPIRED', { id: 91 }],
      ['another member', 'CANCELLED', { memberId: 8 }],
      ['another type', 'EXPIRED', { orderType: 'CLASS' }],
      ['another amount', 'CANCELLED', { amount: 1 }],
      ['another code', 'EXPIRED', { orderCode: 'ORD-DIFF-OTHER' }],
    ]
    let difference: Record<string, unknown> = {}
    let differenceStatus = 'PENDING'
    // Source order identity wrong while the difference is right: also keeps the fence.
    let source: Record<string, unknown> = {}
    await page.route(/\/api\/billing\/needs-action(\?|$)/, (route) => json(route, 200, paged([queueItem({})])))
    await page.route(/\/api\/billing\/needs-action\/\d+\/resolve$/, (route) => json(route, 200, awaiting))
    await page.route(/\/api\/orders\/41$/, (route) => json(route, 200, orderBody(41, 'NEEDS_REVIEW', 'CLASS', source)))
    await page.route(/\/api\/orders\/90$/, (route) =>
      json(route, 200, orderBody(90, differenceStatus, 'CLASS_DIFFERENCE', difference)),
    )
    await openAs(page, SEEDED_ACCOUNTS.receptionist, '/reception/needs-action')
    await submitTransfer(page)
    const note = page.getByTestId('needs-action-awaiting-difference')
    await expect(note).toBeVisible()
    // A reload before each case clears the previous case's message; the awaiting-difference fence is persisted.
    const attempt = async (name: string) => {
      await page.reload()
      await note.getByRole('button', { name: 'Kiểm tra lại' }).click()
      await expect(note, name).toContainText('không khớp')
      await expect(page.getByRole('button', { name: 'Chuyển lớp' }), name).toBeDisabled()
    }
    for (const [name, status, change] of wrongDifferences) {
      difference = change
      differenceStatus = status
      await attempt(name)
    }
    difference = {}
    differenceStatus = 'EXPIRED'
    source = { memberId: 8 }
    await attempt('a source order of another member')
    // Only the order that was created, with the source still waiting, lifts it.
    source = {}
    await page.reload()
    await note.getByRole('button', { name: 'Kiểm tra lại' }).click()
    await expect(page.getByTestId('needs-action-awaiting-difference')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Chuyển lớp' })).toBeEnabled()
  })

  test('a recorded refund of another member never lifts the refund fence', async ({ page }) => {
    await page.route(/\/api\/billing\/needs-action(\?|$)/, (route) => json(route, 200, paged([queueItem({})])))
    await page.route(/\/api\/refunds$/, (route) => {
      if (route.request().method() !== 'POST') return route.fallback()
      return unavailable(route)
    })
    await page.route(/\/api\/refunds\?/, (route) =>
      json(route, 200, paged([{ id: 9, sourceType: 'ORDER', sourceId: 41, memberId: 8, amount: 300_000, referenceCode: 'FT123456' }])),
    )
    await openAs(page, SEEDED_ACCOUNTS.manager, '/reception/needs-action')
    await page.getByRole('button', { name: 'Ghi nhận đã hoàn tiền' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByPlaceholder('VD: FT263370918273 hoặc PHIEUCHI012').fill('FT123456')
    await dialog.getByRole('button', { name: 'Xác nhận đã hoàn tiền' }).click()
    await dialog.getByRole('button', { name: 'Kiểm tra lại' }).click()
    await expect(dialog.getByTestId('needs-action-unresolved')).toContainText('chưa xác lập')
    await expect(dialog.getByRole('button', { name: 'Xác nhận đã hoàn tiền' })).toBeDisabled()
  })

  test('two tabs: a fence cleared in one tab is not restored by an unrelated write in the other', async ({ page, context }) => {
    const items = [queueItem({}), queueItem({ id: 42, orderCode: 'ORD-QUEUE-42' })]
    await page.route(/\/api\/billing\/needs-action(\?|$)/, (route) => json(route, 200, paged(items)))
    await page.route(/\/api\/billing\/needs-action\/\d+\/resolve$/, unavailable)
    await openAs(page, SEEDED_ACCOUNTS.receptionist, '/reception/needs-action')
    const cardA = (code: string) => page.locator('article', { hasText: code })
    await cardA('ORD-QUEUE-41').getByRole('button', { name: 'Chuyển lớp' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByPlaceholder('Nhập mã lớp đích (classId)...').fill('12')
    await dialog.getByRole('button', { name: 'Xác nhận chuyển lớp' }).click()
    await expect(dialog.getByTestId('needs-action-unresolved')).toBeVisible()
    await dialog.getByRole('button', { name: 'Hủy' }).click()
    await expect(cardA('ORD-QUEUE-41').getByTestId('needs-action-unresolved')).toBeVisible()

    // Tab B (same browser profile and account) sees the fence, then settles it with the matching RESOLVED order.
    const tabB = await context.newPage()
    await tabB.route(/\/api\/billing\/needs-action(\?|$)/, (route) => json(route, 200, paged(items)))
    await tabB.route(/\/api\/orders\/41$/, (route) => json(route, 200, orderBody(41, 'RESOLVED')))
    await openAs(tabB, SEEDED_ACCOUNTS.receptionist, '/reception/needs-action')
    const cardB = tabB.locator('article', { hasText: 'ORD-QUEUE-41' })
    await expect(cardB.getByTestId('needs-action-unresolved')).toBeVisible()
    await cardB.getByRole('button', { name: 'Kiểm tra lại' }).click()
    await expect(cardB.getByTestId('needs-action-unresolved')).toHaveCount(0)

    // Tab A learns about it from the storage change, without reloading.
    await expect(cardA('ORD-QUEUE-41').getByTestId('needs-action-unresolved')).toHaveCount(0)
    await expect(cardA('ORD-QUEUE-41').getByRole('button', { name: 'Chuyển lớp' })).toBeEnabled()

    // An unrelated write from tab A (a fence for another item) must not bring the cleared entry back.
    await cardA('ORD-QUEUE-42').getByRole('button', { name: 'Chấp nhận đơn' }).click()
    await expect(cardA('ORD-QUEUE-42').getByTestId('needs-action-unresolved')).toBeVisible()
    const stored = await page.evaluate(() => window.localStorage.getItem('scms.staffMutationLedger.v1'))
    const keys = Object.keys(JSON.parse(stored ?? '{}'))
    expect(keys.filter((key) => key.endsWith('|needs-action|ORDER:42'))).toHaveLength(1)
    expect(keys.filter((key) => key.endsWith('|needs-action|ORDER:41'))).toHaveLength(0)
    await tabB.reload()
    await expect(tabB.locator('article', { hasText: 'ORD-QUEUE-41' }).getByTestId('needs-action-unresolved')).toHaveCount(0)
    await expect(tabB.locator('article', { hasText: 'ORD-QUEUE-42' }).getByTestId('needs-action-unresolved')).toBeVisible()
  })

  test('a confirmed rejection lifts the fence and a corrected submission is sent once more', async ({ page }) => {
    const writes: string[] = []
    await page.route(/\/api\/billing\/needs-action(\?|$)/, (route) => json(route, 200, paged([queueItem({})])))
    await page.route(/\/api\/billing\/needs-action\/\d+\/resolve$/, (route) => {
      writes.push(route.request().postData() ?? '')
      return writes.length === 1
        ? json(route, 409, { code: 'CLASS_FULL', message: 'Lớp đích đã đủ sĩ số.', traceId: 'trace-test' })
        : json(route, 200, resolved)
    })
    await openAs(page, SEEDED_ACCOUNTS.receptionist, '/reception/needs-action')
    const dialog = await submitTransfer(page)
    await expect(dialog.getByTestId('needs-action-dialog-error')).toContainText('Lớp đích đã đủ sĩ số.')
    await expect(dialog.getByTestId('needs-action-unresolved')).toHaveCount(0)
    await dialog.getByPlaceholder('Nhập mã lớp đích (classId)...').fill('13')
    await dialog.getByRole('button', { name: 'Xác nhận chuyển lớp' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(writes).toHaveLength(2)
    expect(JSON.parse(writes[0])).toMatchObject({ targetClassId: 12 })
    expect(JSON.parse(writes[1])).toMatchObject({ targetClassId: 13 })
  })

  test('a confirmed refund followed by a failed refresh stays confirmed: one write, no fence, a separate warning', async ({ page }) => {
    const writes: string[] = []
    let recorded = false
    await page.route(/\/api\/billing\/needs-action(\?|$)/, (route) =>
      recorded ? json(route, 500, { code: 'ERR', message: 'Lỗi máy chủ.' }) : json(route, 200, paged([queueItem({})])),
    )
    await page.route(/\/api\/refunds$/, (route) => {
      if (route.request().method() !== 'POST') return route.fallback()
      writes.push(route.request().postData() ?? '')
      recorded = true
      return json(route, 201, { id: 12, sourceType: 'ORDER', sourceId: 41, amount: 300_000, referenceCode: 'FT123456', transferDate: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }), recordedBy: 1, createdAt: '2026-12-15T03:00:00Z' })
    })
    await openAs(page, SEEDED_ACCOUNTS.manager, '/reception/needs-action')
    await page.getByRole('button', { name: 'Ghi nhận đã hoàn tiền' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByPlaceholder('VD: FT263370918273 hoặc PHIEUCHI012').fill('FT123456')
    await dialog.getByRole('button', { name: 'Xác nhận đã hoàn tiền' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByText('Đã xử lý thành công, chưa tải lại được hàng đợi')).toBeVisible()
    await expect(page.getByText('ORD-QUEUE-41')).toHaveCount(0)
    await expect(page.getByTestId('needs-action-unresolved')).toHaveCount(0)
    await page.reload()
    await expect(page.getByTestId('needs-action-unresolved')).toHaveCount(0)
    expect(writes).toHaveLength(1)
  })
})

const order = (overrides: Record<string, unknown>) => ({
  id: 501,
  orderCode: 'ORD-501-REAL',
  orderType: 'CLASS',
  memberId: 7,
  memberName: 'Học Viên Đơn Hàng',
  itemName: 'Lớp thử nghiệm',
  amount: 300_000,
  status: 'PENDING',
  paymentMethod: null,
  createdAt: '2026-12-10T03:00:00Z',
  ...overrides,
})

const receipt = (overrides: Record<string, unknown>) => ({
  id: 900,
  receiptNo: 'RCP-900',
  orderId: 501,
  memberId: 7,
  kind: 'ORIGINAL',
  originalId: null,
  payerName: 'Học Viên Đơn Hàng',
  content: 'Lớp thử nghiệm',
  amount: 300_000,
  method: 'CASH',
  collectedByName: 'Lễ tân',
  issuedAt: '2026-12-10T04:00:00Z',
  reason: null,
  ...overrides,
})

test.describe('orders and receipts', () => {
  for (const [length, accepted] of [
    [149, true],
    [150, true],
    [151, false],
  ] as const) {
    test(`the cash note stops at 150 characters (${length} characters)`, async ({ page }) => {
      const writes: { note?: string }[] = []
      await page.route(/\/api\/orders(\?|$)/, (route) => json(route, 200, paged([order({})])))
      await page.route(/\/api\/invoices(\?|$)/, (route) => json(route, 200, paged([])))
      await page.route(/\/api\/orders\/501\/cash$/, (route) => {
        writes.push(JSON.parse(route.request().postData() ?? '{}'))
        return json(route, 200, {
          order: order({ status: 'PAID' }),
          invoice: receipt({}),
          changeAmount: 0,
        })
      })
      await openAs(page, SEEDED_ACCOUNTS.receptionist, '/reception/orders')
      await page.getByRole('button', { name: 'Thu tiền mặt' }).click()
      const dialog = page.getByRole('dialog')
      const note = dialog.getByPlaceholder('Ví dụ: Khách thanh toán đủ tại quầy sáng...')
      await expect(note).toHaveAttribute('maxlength', '150')
      await note.fill('n'.repeat(length))
      const typed = (await note.inputValue()).length
      expect(typed).toBe(accepted ? length : 150)
      await expect(dialog.getByTestId('cash-note-counter')).toHaveText(`${typed}/150`)
      await dialog.getByRole('button', { name: 'XÁC NHẬN THU TIỀN MẶT' }).click()
      await expect.poll(() => writes.length).toBe(1)
      expect((writes[0].note ?? '').length).toBe(typed)
      expect(writes[0].note!.length).toBeLessThanOrEqual(150)
    })
  }

  test('printing a paid order opens the latest adjustment receipt of that order only', async ({ page }) => {
    const pdfRequests: string[] = []
    await page.route(/\/api\/orders(\?|$)/, (route) => json(route, 200, paged([order({ status: 'PAID' })])))
    await page.route(/\/api\/invoices(\/\d+\/pdf)?(\?|$)/, (route) => {
      const url = new URL(route.request().url())
      const pdf = url.pathname.match(/\/api\/invoices\/(\d+)\/pdf$/)
      if (pdf) {
        pdfRequests.push(pdf[1])
        return route.fulfill({
          status: 200,
          contentType: 'application/pdf',
          body: '%PDF-1.4',
        })
      }
      return json(
        route,
        200,
        paged([
          receipt({ id: 901, receiptNo: 'RCP-901', kind: 'ORIGINAL', issuedAt: '2026-12-10T04:00:00Z' }),
          receipt({ id: 902, receiptNo: 'RCP-902', kind: 'ADJUSTMENT', originalId: 901, issuedAt: '2026-12-11T04:00:00Z' }),
          receipt({ id: 903, receiptNo: 'RCP-903', kind: 'ADJUSTMENT', originalId: 901, issuedAt: '2026-12-12T04:00:00Z' }),
          // Newer, but belongs to another order of the same member: it must never be picked.
          receipt({ id: 999, receiptNo: 'RCP-999', orderId: 502, kind: 'ADJUSTMENT', issuedAt: '2026-12-13T04:00:00Z' }),
        ]),
      )
    })
    await openAs(page, SEEDED_ACCOUNTS.receptionist, '/reception/orders')
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'In biên nhận PDF' }).click()
    // The file is named after the receipt that was chosen (RCP-903), never after the newer receipt of another order.
    expect((await download).suggestedFilename()).toBe('RCP-903.pdf')
    expect(pdfRequests).toEqual(['903'])
  })

  test('a voided order is reported instead of printing a cancelled receipt', async ({ page }) => {
    const pdfRequests: string[] = []
    await page.route(/\/api\/orders(\?|$)/, (route) => json(route, 200, paged([order({ status: 'PAID' })])))
    await page.route(/\/api\/invoices(\/\d+\/pdf)?(\?|$)/, (route) => {
      if (/\/pdf$/.test(route.request().url())) {
        pdfRequests.push(route.request().url())
        return route.fulfill({ status: 200, contentType: 'application/pdf', body: '%PDF-1.4' })
      }
      return json(
        route,
        200,
        paged([receipt({ id: 901 }), receipt({ id: 902, receiptNo: 'RCP-902', kind: 'VOID', originalId: 901 })]),
      )
    })
    await openAs(page, SEEDED_ACCOUNTS.receptionist, '/reception/orders')
    await page.getByRole('button', { name: 'In biên nhận PDF' }).click()
    await expect(page.getByText('Biên nhận của đơn này đã bị hủy')).toBeVisible()
    expect(pdfRequests).toEqual([])
  })

  test('the receipts tab shows the real order code, or says it is unknown', async ({ page }) => {
    await page.route(/\/api\/orders(\?|$)/, (route) => json(route, 200, paged([])))
    await page.route(/\/api\/orders\/501$/, (route) => json(route, 200, order({ id: 501, orderCode: 'ORD-501-REAL' })))
    await page.route(/\/api\/orders\/502$/, (route) => json(route, 404, { code: 'NOT_FOUND', message: 'Không tìm thấy đơn.' }))
    await page.route(/\/api\/invoices(\?|$)/, (route) =>
      json(
        route,
        200,
        paged([
          receipt({ id: 901, receiptNo: 'RCP-901', orderId: 501 }),
          receipt({ id: 902, receiptNo: 'RCP-902', orderId: 502 }),
        ]),
      ),
    )
    await openAs(page, SEEDED_ACCOUNTS.receptionist, '/reception/orders')
    await page.getByRole('tab', { name: /Biên nhận/ }).click()
    await expect(page.getByText('Đơn ORD-501-REAL')).toBeVisible()
    await expect(page.getByText('Mã đơn chưa xác định')).toHaveCount(1)
    // The numeric order id is never turned into a code.
    await expect(page.getByText(/Đơn (502|ORD-502)/)).toHaveCount(0)
  })
})

test('notifications show a Vietnamese label for the event types the backend writes', async ({ page }) => {
  const labels: Record<string, string> = {
    PAYMENT_REVIEW: 'Thanh toán cần xử lý',
    SESSION_RESCHEDULED: 'Buổi học đổi lịch',
    CLASS_COACH_CHANGED: 'Đổi HLV phụ trách lớp',
    TICKET_UPDATED: 'Phiếu hỗ trợ đổi trạng thái',
    AI_RECOMMENDATION_DONE: 'Gợi ý AI đã sẵn sàng',
  }
  await page.route(/\/api\/notifications\/me(\?|$)/, (route) =>
    json(route, 200, {
      unreadCount: Object.keys(labels).length,
      page: 1,
      pageSize: 20,
      totalCount: Object.keys(labels).length,
      items: Object.keys(labels).map((eventType, index) => ({
        id: index + 1,
        eventType,
        title: `Thông báo thử ${index + 1}`,
        content: 'Nội dung thông báo thử.',
        link: null,
        isRead: false,
        readAt: null,
        createdAt: '2026-12-10T03:00:00Z',
      })),
    }),
  )
  await openAs(page, SEEDED_ACCOUNTS.receptionist, '/notifications')
  for (const [code, label] of Object.entries(labels)) {
    await expect(page.getByText(label, { exact: true }).first()).toBeVisible()
    await expect(page.getByText(code, { exact: true })).toHaveCount(0)
  }
})

test('the audit entity filter offers payments and the request carries the PAYMENT value', async ({ page, request }) => {
  test.skip(!(await isBackendReady(request)), 'Backend API is not running')
  await loginCached(page, SEEDED_ACCOUNTS.manager)
  await page.goto('/manager/audit-logs')
  const entity = page.getByRole('combobox', { name: 'Đối tượng' })
  await entity.click()
  const option = page.getByRole('option', { name: 'Giao dịch thanh toán', exact: true })
  await expect(option).toBeVisible()
  const query = page.waitForRequest((r) => new URL(r.url()).pathname === '/api/audit-logs' && new URL(r.url()).searchParams.has('entityType'))
  await option.click()
  const sent = await query
  expect(new URL(sent.url()).searchParams.get('entityType')).toBe('PAYMENT')
})

test.describe('opening-hours message', () => {
  type Setting = { key: string; value: string; rowVersion: string }

  /** Real settings are read; the save is answered here, echoing the sent values unless `keepOldHours` is set. */
  async function stubSave(page: Page, keepOldHours: boolean) {
    let current: Setting[] = []
    await page.route(/\/api\/system-settings$/, async (route) => {
      if (route.request().method() === 'GET') {
        const response = await route.fetch()
        current = (await response.json()) as Setting[]
        return route.fulfill({ response, json: current })
      }
      const sent = (JSON.parse(route.request().postData() ?? '{}') as { items: { key: string; value: string }[] }).items
      current = current.map((setting) => {
        const change = sent.find((item) => item.key === setting.key)
        if (!change) return setting
        if (keepOldHours && setting.key === 'center.opening_hours') return setting
        return { ...setting, value: change.value }
      })
      return json(route, 200, current)
    })
  }

  test('does not claim the home page changed when a different group is saved', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    await stubSave(page, false)
    await loginCached(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/manager/settings')
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Nhóm: AI', exact: true }) }).last()
    await section.getByRole('button', { name: 'Sửa nhóm' }).click()
    const field = section.getByRole('spinbutton').first()
    const value = Number(await field.inputValue())
    await field.fill(String(value === 21 ? 22 : 21))
    await section.getByRole('button', { name: 'Lưu', exact: true }).click()
    await page.getByRole('button', { name: 'Xác nhận lưu' }).click()
    await expect(page.getByText('Đã lưu cấu hình hệ thống thành công và ghi nhận vào Nhật ký thao tác.')).toBeVisible()
    await expect(page.getByText('đã đồng bộ lên Trang chủ')).toHaveCount(0)
  })

  for (const [keepOldHours, claims] of [
    [false, true],
    [true, false],
  ] as const) {
    test(`opening hours ${claims ? 'echoed by the server: states the home page sync' : 'not echoed by the server: makes no sync claim'}`, async ({ page, request }) => {
      test.skip(!(await isBackendReady(request)), 'Backend API is not running')
      await stubSave(page, keepOldHours)
      await loginCached(page, SEEDED_ACCOUNTS.manager)
      await page.goto('/manager/settings')
      await page.getByRole('button', { name: 'Chỉnh sửa giờ mở cửa' }).click()
      const open = page.locator('input[aria-label^="Giờ mở "]:not([disabled])').first()
      await open.fill((await open.inputValue()) === '06:00' ? '06:30' : '06:00')
      await page.getByRole('button', { name: 'Lưu giờ mở cửa' }).click()
      await page.getByRole('button', { name: 'Xác nhận lưu' }).click()
      await expect(page.getByText('Đã lưu cấu hình hệ thống thành công và ghi nhận vào Nhật ký thao tác.')).toBeVisible()
      await expect(page.getByText('đã đồng bộ lên Trang chủ')).toHaveCount(claims ? 1 : 0)
    })
  }
})

test.describe('ticket created for a member at the desk', () => {
  const member = { id: 7, fullName: 'Học Viên Tại Quầy', email: 'tai.quay@example.test', memberCode: 'M000007', status: 'ACTIVE' }

  async function openDialog(page: Page) {
    await page.route(/\/api\/members\?/, (route) => json(route, 200, paged([member])))
    await page.route(/\/api\/support-tickets(\?|$)/, (route) => {
      if (route.request().method() === 'GET') return json(route, 200, paged([]))
      return route.fallback()
    })
    await openAs(page, SEEDED_ACCOUNTS.receptionist, '/reception/support')
    await page.getByRole('button', { name: 'Tạo phiếu hộ học viên' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(/^Tìm học viên/).fill('tai.quay')
    await dialog.getByRole('button', { name: 'Tìm học viên', exact: true }).click()
    await dialog.getByRole('button', { name: /Học Viên Tại Quầy/ }).click()
    await expect(dialog.getByTestId('ticket-on-behalf-member')).toContainText('M000007')
    await dialog.getByLabel(/^Tiêu đề/).fill('Hỏi về gói tập')
    await dialog.getByLabel('Nội dung phiếu').fill('Học viên hỏi về gia hạn gói tập tại quầy.')
    return dialog
  }

  test('sends the selected member as the ticket owner and never offers the facility category', async ({ page }) => {
    const writes: Record<string, unknown>[] = []
    await page.route(/\/api\/support-tickets$/, (route) => {
      if (route.request().method() !== 'POST') return route.fallback()
      writes.push(JSON.parse(route.request().postData() ?? '{}'))
      return json(route, 201, { id: 301, ownerId: 7, category: 'PAYMENT', title: 'Hỏi về gói tập', content: 'Học viên hỏi về gia hạn gói tập tại quầy.', status: 'NEW' })
    })
    const dialog = await openDialog(page)
    await dialog.getByRole('combobox', { name: 'Loại phiếu' }).click()
    await expect(page.getByRole('option', { name: 'Thanh toán', exact: true })).toBeVisible()
    await expect(page.getByRole('option', { name: 'Cơ sở vật chất' })).toHaveCount(0)
    await page.getByRole('option', { name: 'Thanh toán', exact: true }).click()
    await dialog.getByRole('button', { name: 'Tạo phiếu', exact: true }).click()
    await expect(dialog).toHaveCount(0)
    expect(writes).toHaveLength(1)
    expect(writes[0]).toMatchObject({ ownerId: 7, category: 'PAYMENT', title: 'Hỏi về gói tập' })
  })

  test('an unknown outcome is not retried and the entered values stay in the dialog', async ({ page }) => {
    const writes: string[] = []
    await page.route(/\/api\/support-tickets$/, (route) => {
      if (route.request().method() !== 'POST') return route.fallback()
      writes.push(route.request().postData() ?? '')
      return json(route, 503, { code: 'UNAVAILABLE', message: 'Dịch vụ tạm thời gián đoạn.' })
    })
    const dialog = await openDialog(page)
    await dialog.getByRole('button', { name: 'Tạo phiếu', exact: true }).click()
    await expect(dialog.getByTestId('ticket-on-behalf-error')).toContainText('không tự gửi lại')
    await expect(dialog.getByLabel(/^Tiêu đề/)).toHaveValue('Hỏi về gói tập')
    await expect(dialog.getByTestId('ticket-on-behalf-member')).toContainText('Học Viên Tại Quầy')
    expect(writes).toHaveLength(1)
    // Locked until the member's tickets are read: the create button cannot send the form again.
    await expect(dialog.getByRole('button', { name: 'Tạo phiếu', exact: true })).toBeDisabled()
    await expect(dialog.getByRole('button', { name: 'Kiểm tra phiếu' })).toBeVisible()
  })

  const sentContent = 'Học viên hỏi về gia hạn gói tập tại quầy.'
  const sentTicket = { ownerId: 7, category: 'PAYMENT', title: 'Hỏi về gói tập', content: sentContent }
  const ticketBody = (overrides: Record<string, unknown> = {}) => ({
    id: 302,
    ownerName: 'Học Viên Tại Quầy',
    status: 'NEW',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...sentTicket,
    ...overrides,
  })
  const unavailable = (route: Route) => json(route, 503, { code: 'UNAVAILABLE', message: 'Dịch vụ tạm thời gián đoạn.' })

  async function reselect(page: Page) {
    await page.getByRole('button', { name: 'Tạo phiếu hộ học viên' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(/^Tìm học viên/).fill('tai.quay')
    await dialog.getByRole('button', { name: 'Tìm học viên', exact: true }).click()
    await dialog.getByRole('button', { name: /Học Viên Tại Quầy/ }).click()
    await dialog.getByLabel(/^Tiêu đề/).fill('Hỏi về gói tập')
    await dialog.getByLabel('Nội dung phiếu').fill('Học viên hỏi về gia hạn gói tập tại quầy.')
    return dialog
  }

  const badAcknowledgements: Array<[string, unknown]> = [
    ['no ticket id', { accepted: true }],
    ['a zero id', ticketBody({ id: 0 })],
    ['another owner', ticketBody({ ownerId: 8 })],
    ['another title', ticketBody({ title: 'Việc khác' })],
    ['another category', ticketBody({ category: 'CLASS' })],
    ['other content', ticketBody({ content: 'Nội dung khác hẳn.' })],
    ['untrimmed content', ticketBody({ content: `${sentContent} ` })],
    ['no content', ticketBody({ content: undefined })],
  ]
  for (const [name, body] of badAcknowledgements) {
    test(`a 201 answer with ${name} is an unknown outcome: the returned ticket is not opened and creation stays fenced`, async ({ page }) => {
      const writes: string[] = []
      await page.route(/\/api\/support-tickets$/, (route) => {
        if (route.request().method() !== 'POST') return route.fallback()
        writes.push(route.request().postData() ?? '')
        return json(route, 201, body)
      })
      const dialog = await openDialog(page)
      await dialog.getByRole('button', { name: 'Tạo phiếu', exact: true }).click()
      await expect(dialog.getByTestId('ticket-on-behalf-error')).toContainText('không tự gửi lại')
      await expect(page.getByRole('dialog')).toHaveCount(1)
      await expect(dialog.getByRole('button', { name: 'Tạo phiếu', exact: true })).toBeDisabled()
      expect(writes).toHaveLength(1)
    })
  }

  test('an unknown outcome stays fenced after closing and reopening the dialog, navigating and reloading', async ({ page }) => {
    const writes: string[] = []
    await page.route(/\/api\/support-tickets$/, (route) => {
      if (route.request().method() !== 'POST') return route.fallback()
      writes.push(route.request().postData() ?? '')
      return unavailable(route)
    })
    const dialog = await openDialog(page)
    await dialog.getByRole('button', { name: 'Tạo phiếu', exact: true }).click()
    await expect(dialog.getByTestId('ticket-unresolved')).toBeVisible()
    await dialog.getByRole('button', { name: 'Hủy' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)

    // Visible on the page without the dialog.
    await expect(page.getByTestId('ticket-unresolved')).toContainText('Hỏi về gói tập')

    // Reopened with the same member and text: still closed.
    const reopened = await reselect(page)
    await expect(reopened.getByRole('button', { name: 'Tạo phiếu', exact: true })).toBeDisabled()
    await reopened.getByRole('button', { name: 'Hủy' }).click()

    // Navigation and a full reload keep it.
    await page.goto('/reception')
    await page.goto('/reception/support')
    await expect(page.getByTestId('ticket-unresolved')).toBeVisible()
    await page.reload()
    await expect(page.getByTestId('ticket-unresolved')).toBeVisible()
    const afterReload = await reselect(page)
    await expect(afterReload.getByRole('button', { name: 'Tạo phiếu', exact: true })).toBeDisabled()

    // A different ticket for the same member is a different operation and is not blocked.
    await afterReload.getByLabel(/^Tiêu đề/).fill('Một câu hỏi khác')
    await expect(afterReload.getByRole('button', { name: 'Tạo phiếu', exact: true })).toBeEnabled()
    expect(writes).toHaveLength(1)
  })

  test('a read that finds no ticket, or a failed read, never unlocks; a delayed ticket is only a candidate the staff member confirms', async ({ page }) => {
    const writes: string[] = []
    let phase: 'empty' | 'failed' | 'committed' = 'empty'
    const dialog = await openDialog(page)
    await page.route(/\/api\/support-tickets(\?|$)/, (route) => {
      if (route.request().method() === 'POST') {
        writes.push(route.request().postData() ?? '')
        return unavailable(route)
      }
      if (phase === 'failed') return json(route, 500, { code: 'ERR', message: 'Lỗi máy chủ.' })
      return json(route, 200, paged(phase === 'committed' ? [ticketBody({ id: 411 })] : []))
    })
    await page.route(/\/api\/support-tickets\/411$/, (route) => json(route, 200, ticketBody({ id: 411 })))
    await dialog.getByRole('button', { name: 'Tạo phiếu', exact: true }).click()
    const notice = dialog.getByTestId('ticket-unresolved')

    await notice.getByRole('button', { name: 'Kiểm tra phiếu' }).click()
    await expect(notice).toContainText('không chứng minh phiếu chưa được tạo')
    await expect(dialog.getByRole('button', { name: 'Tạo phiếu', exact: true })).toBeDisabled()

    phase = 'failed'
    await notice.getByRole('button', { name: 'Kiểm tra phiếu' }).click()
    await expect(notice).toContainText('Chưa đọc được hoặc chưa đối chiếu được danh sách phiếu')
    await expect(dialog.getByRole('button', { name: 'Tạo phiếu', exact: true })).toBeDisabled()

    // The server finishes later: a matching ticket is shown as a candidate, nothing is unlocked by itself.
    phase = 'committed'
    await notice.getByRole('button', { name: 'Kiểm tra phiếu' }).click()
    await expect(dialog.getByTestId('ticket-candidate')).toContainText('HT-411')
    await expect(dialog.getByTestId('ticket-candidate')).toContainText('Học Viên Tại Quầy')
    await expect(dialog.getByTestId('ticket-candidate')).toContainText(sentContent)
    await expect(dialog.getByRole('button', { name: 'Tạo phiếu', exact: true })).toBeDisabled()
    await dialog.getByRole('button', { name: 'Đây đúng là phiếu vừa tạo' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByTestId('ticket-unresolved')).toHaveCount(0)
    expect(writes).toHaveLength(1)
  })

  test('a ticket with the same header but other content, or unreadable content, is never a candidate', async ({ page }) => {
    let detailMode: 'other' | 'unreadable' | 'untrimmed' = 'other'
    const dialog = await openDialog(page)
    await page.route(/\/api\/support-tickets(\?|$)/, (route) => {
      if (route.request().method() === 'POST') return unavailable(route)
      return json(route, 200, paged([ticketBody({ id: 421 })]))
    })
    await page.route(/\/api\/support-tickets\/421$/, (route) => {
      if (detailMode === 'unreadable') return json(route, 500, { code: 'ERR', message: 'Lỗi máy chủ.' })
      return json(route, 200, ticketBody({ id: 421, content: detailMode === 'other' ? 'Một yêu cầu hoàn toàn khác.' : `${sentContent} ` }))
    })
    await dialog.getByRole('button', { name: 'Tạo phiếu', exact: true }).click()
    await expect(dialog.getByTestId('ticket-unresolved')).toBeVisible()
    for (const mode of ['other', 'unreadable', 'untrimmed'] as const) {
      detailMode = mode
      // A fresh dialog per case: the check message lives in the dialog, the fence in the browser.
      await page.getByRole('dialog').getByRole('button', { name: 'Hủy' }).click()
      const fresh = await reselect(page)
      const notice = fresh.getByTestId('ticket-unresolved')
      await notice.getByRole('button', { name: 'Kiểm tra phiếu' }).click()
      await expect(notice, mode).toContainText('Chưa thấy phiếu nào khớp cả tiêu đề lẫn nội dung')
      if (mode === 'unreadable') await expect(notice).toContainText('không đọc được chi tiết')
      await expect(fresh.getByTestId('ticket-candidate'), mode).toHaveCount(0)
      await expect(fresh.getByRole('button', { name: 'Tạo phiếu', exact: true }), mode).toBeDisabled()
    }
  })

  test('a response that fails after a delay keeps the time the attempt began', async ({ page }) => {
    const dialog = await openDialog(page)
    let failedAt = 0
    await page.route(/\/api\/support-tickets$/, async (route) => {
      if (route.request().method() !== 'POST') return route.fallback()
      await new Promise((resolve) => setTimeout(resolve, 1500))
      failedAt = Date.now()
      return unavailable(route)
    })
    const before = Date.now()
    await dialog.getByRole('button', { name: 'Tạo phiếu', exact: true }).click()
    await expect(dialog.getByTestId('ticket-on-behalf-error')).toBeVisible()
    await expect(dialog.getByTestId('ticket-unresolved')).toBeVisible()
    const stored = await page.evaluate(() => window.localStorage.getItem('scms.staffMutationLedger.v1'))
    const entries = Object.values(JSON.parse(stored ?? '{}')) as Array<{ state: string; at: number }>
    expect(entries).toHaveLength(1)
    expect(entries[0].state).toBe('unknown')
    // The start time (written before the POST) survives the error handler, which ran at least a second later.
    expect(entries[0].at).toBeGreaterThanOrEqual(before)
    expect(entries[0].at).toBeLessThan(failedAt - 1000)

    // A ticket committed during the delay is inside the reconciliation window, and the check lists it with its details.
    const committedAt = new Date(before + 500).toISOString()
    await page.route(/\/api\/support-tickets(\?|$)/, (route) => {
      if (route.request().method() === 'POST') return unavailable(route)
      return json(route, 200, paged([ticketBody({ id: 431, createdAt: committedAt })]))
    })
    await page.route(/\/api\/support-tickets\/431$/, (route) => json(route, 200, ticketBody({ id: 431, createdAt: committedAt })))
    await dialog.getByRole('button', { name: 'Kiểm tra phiếu' }).click()
    await expect(dialog.getByTestId('ticket-candidate')).toContainText('HT-431')
  })

  test('the ticket fence belongs to the staff account', async ({ page, context }) => {
    await page.route(/\/api\/support-tickets$/, (route) => {
      if (route.request().method() !== 'POST') return route.fallback()
      return unavailable(route)
    })
    const dialog = await openDialog(page)
    await dialog.getByRole('button', { name: 'Tạo phiếu', exact: true }).click()
    await expect(dialog.getByTestId('ticket-unresolved')).toBeVisible()

    // The manager (same browser profile, other account) holds ticket.handle and member.view as well.
    const other = await context.newPage()
    await other.route(/\/api\/members\?/, (route) => json(route, 200, paged([member])))
    await openAs(other, SEEDED_ACCOUNTS.manager, '/reception/support')
    await expect(other.getByTestId('ticket-unresolved')).toHaveCount(0)
    const managerDialog = await reselect(other)
    await expect(managerDialog.getByRole('button', { name: 'Tạo phiếu', exact: true })).toBeEnabled()
    await other.close()
  })

  test('a confirmed rejection lifts the fence and the corrected ticket is sent', async ({ page }) => {
    const writes: string[] = []
    await page.route(/\/api\/support-tickets$/, (route) => {
      if (route.request().method() !== 'POST') return route.fallback()
      writes.push(route.request().postData() ?? '')
      return writes.length === 1
        ? json(route, 400, { code: 'VALIDATION_ERROR', message: 'Nội dung phiếu không hợp lệ.' })
        : json(route, 201, ticketBody({ content: 'Học viên hỏi về gia hạn gói tập, đã bổ sung thông tin.' }))
    })
    const dialog = await openDialog(page)
    await dialog.getByRole('button', { name: 'Tạo phiếu', exact: true }).click()
    await expect(dialog.getByTestId('ticket-on-behalf-error')).toContainText('Nội dung phiếu không hợp lệ.')
    await expect(dialog.getByTestId('ticket-unresolved')).toHaveCount(0)
    await dialog.getByLabel('Nội dung phiếu').fill('Học viên hỏi về gia hạn gói tập, đã bổ sung thông tin.')
    await dialog.getByRole('button', { name: 'Tạo phiếu', exact: true }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(writes).toHaveLength(2)
  })
})
