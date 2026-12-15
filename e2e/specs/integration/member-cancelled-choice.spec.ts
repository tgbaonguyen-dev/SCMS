import { expect, test, type Page, type Request, type Route } from '@playwright/test'
import { loginCached, loginViaUi, trackPageErrors } from '../../helpers/auth.ts'
import { chooseOption } from '../../helpers/base-ui-select.ts'
import {
  AN,
  cancelLinhOrder,
  CHEAP_TARGET_A,
  ensureMemberPublicFixtures,
  LINH,
  linhPendingOrders,
  noticeClassName,
  noticeId,
  noticePrice,
  postChoice,
  PRICEY_TARGET,
} from '../../helpers/integration/member-public-data.ts'

const SESSION_STORAGE_KEY = 'scms.auth.session'
const CHOICE_URL = '**/api/enrollments/*/cancelled-class-choice'

/** The amount as plain text or as the digit-by-digit accessible text of the animated number ("7 0 0 . 0 0 0 ₫"). */
const vnd = (amount: number): RegExp =>
  new RegExp(
    `${amount
      .toLocaleString('vi-VN')
      .split('')
      .map((ch) => (ch === '.' ? '\\.' : ch))
      .join('\\s*')}\\s*₫`,
  )

/** A promise the test resolves by hand, to hold a request open while it inspects the screen. */
function gate(): { wait: Promise<void>; open: () => void } {
  let open!: () => void
  const wait = new Promise<void>((resolve) => {
    open = resolve
  })
  return { wait, open }
}

function countChoicePosts(page: Page): { count: () => number; bodies: () => unknown[] } {
  const seen: Request[] = []
  page.on('request', (req) => {
    if (req.method() === 'POST' && /\/api\/enrollments\/\d+\/cancelled-class-choice$/.test(req.url())) seen.push(req)
  })
  return { count: () => seen.length, bodies: () => seen.map((req) => req.postDataJSON() as unknown) }
}

async function openNotice(page: Page, id: number): Promise<void> {
  await page.goto(`/member/enrollments/${id}/resolve`)
}

async function startRefundConfirmation(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'CHỌN HOÀN TIỀN' }).click()
  await expect(page.getByRole('button', { name: 'XÁC NHẬN HOÀN TIỀN' })).toBeVisible()
}

const transferSelect = (page: Page) => page.getByRole('combobox', { name: /Chọn lớp thay thế đang mở/ })

async function selectTarget(page: Page, className: string): Promise<void> {
  await chooseOption(transferSelect(page), new RegExp(className.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
}

test.describe('M10 cancelled class choice — real API', () => {
  test.beforeAll(() => {
    ensureMemberPublicFixtures()
  })

  test('shows the real class, amount, reason and the API deadline with the BR-6 wording', async ({ page, request }) => {
    const pageErrors = trackPageErrors(page)
    await loginCached(page, LINH)
    await openNotice(page, await noticeId(request, 1))

    await expect(page.getByText(noticeClassName(1)).first()).toBeVisible()
    // The amount card is an animated number; the confirmation step prints the same server amount as plain text.
    await page.getByRole('button', { name: 'CHỌN HOÀN TIỀN' }).click()
    await expect(page.getByText(new RegExp(`Xác nhận chọn hoàn tiền ${vnd(noticePrice(1)).source}`))).toBeVisible()
    await page.getByRole('button', { name: 'QUAY LẠI' }).click()
    await expect(page.getByText('Lý do hủy E2E số 1')).toBeVisible()
    await expect(page.getByText(/Hạn chọn phương án: \d{2}\/\d{2}\/\d{4}/).first()).toBeVisible()
    await expect(page.getByText('Quản lý sẽ quyết định phương án xử lý', { exact: false })).toBeVisible()
    // The period is configurable and the API exposes only the deadline, so no fixed number of days is claimed.
    await expect(page.getByText('7 ngày')).toHaveCount(0)
    await expect(page.getByText(/tự động hoàn/i)).toHaveCount(0)
    expect(pageErrors).toEqual([])
  })

  test('a notice id that is not awaiting a choice never shows another class', async ({ page }) => {
    await loginCached(page, LINH)
    await openNotice(page, 999999)
    await expect(page.getByText('không còn chờ xử lý hoặc không tồn tại')).toBeVisible()
    await expect(page.getByText(/E2E Lớp Hủy/)).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'CHỌN HOÀN TIỀN' })).toHaveCount(0)
  })

  test('refund: both choices lock while pending, one request is sent, a duplicate is refused by the backend', async ({
    page,
    request,
  }) => {
    await loginCached(page, LINH)
    const id = await noticeId(request, 2)
    const posts = countChoicePosts(page)
    const held = gate()
    await page.route(CHOICE_URL, async (route: Route) => {
      await held.wait
      await route.continue()
    })
    await openNotice(page, id)
    await startRefundConfirmation(page)
    const confirm = page.getByRole('button', { name: 'XÁC NHẬN HOÀN TIỀN' })
    await confirm.dblclick()

    const sending = page.getByRole('button', { name: 'ĐANG GỬI...' })
    await expect(sending).toBeDisabled()
    await expect(sending).toHaveAttribute('aria-busy', 'true')
    // Switching to the other choice is impossible while the request is open.
    await expect(page.getByRole('button', { name: /CHỌN CHUYỂN LỚP MIỄN PHÍ|CHUYỂN LỚP & TRẢ THÊM/ })).toBeDisabled()
    await expect(transferSelect(page)).toBeDisabled()
    await sending.click({ force: true }).catch(() => undefined)
    expect(posts.count()).toBe(1)

    held.open()
    await expect(page.getByText('ĐÃ CHỌN HOÀN TIỀN 100%').first()).toBeVisible()
    expect(posts.count()).toBe(1)
    expect(posts.bodies()[0]).toMatchObject({ choice: 'REFUND' })

    // Backend duplicate behaviour: the enrolment left AWAITING_CHOICE, so a second choice is a 400 (status lock).
    const duplicate = await postChoice(request, id, { choice: 'REFUND' })
    expect(duplicate.status()).toBe(400)
    expect(((await duplicate.json()) as { message: string }).message).toContain('không còn chờ chọn')
  })

  test('a failed choice leaves both choices usable and the retry succeeds', async ({ page, request }) => {
    await loginCached(page, LINH)
    const posts = countChoicePosts(page)
    let failNext = true
    await page.route(CHOICE_URL, async (route: Route) => {
      if (failNext) {
        failNext = false
        await route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ code: 'BUSINESS_RULE_VIOLATION', message: 'boom' }) })
        return
      }
      await route.continue()
    })
    await openNotice(page, await noticeId(request, 3))
    await startRefundConfirmation(page)
    await page.getByRole('button', { name: 'XÁC NHẬN HOÀN TIỀN' }).click()

    await expect(page.getByText('Không thể thực hiện phương án đã chọn')).toBeVisible()
    await expect(page.getByRole('button', { name: 'XÁC NHẬN HOÀN TIỀN' })).toBeEnabled()
    await expect(transferSelect(page)).toBeEnabled()
    expect(posts.count()).toBe(1)

    await page.getByRole('button', { name: 'XÁC NHẬN HOÀN TIỀN' }).click()
    await expect(page.getByText('ĐÃ CHỌN HOÀN TIỀN 100%').first()).toBeVisible()
    expect(posts.count()).toBe(2)
  })

  test('a failed refresh after an accepted choice never resends the mutation', async ({ page, request }) => {
    await loginCached(page, LINH)
    const posts = countChoicePosts(page)
    let dashboardDown = false
    await page.route('**/api/members/me/dashboard', async (route: Route) => {
      if (dashboardDown) {
        await route.fulfill({ status: 500, contentType: 'application/json', body: '{}' })
        return
      }
      await route.continue()
    })
    await openNotice(page, await noticeId(request, 4))
    await startRefundConfirmation(page)
    dashboardDown = true
    await page.getByRole('button', { name: 'XÁC NHẬN HOÀN TIỀN' }).click()

    await expect(page.getByText('Yêu cầu đã được ghi nhận nhưng chưa làm mới được dữ liệu')).toBeVisible()
    await expect(page.getByText('ĐÃ CHỌN HOÀN TIỀN 100%').first()).toBeVisible()
    expect(posts.count()).toBe(1)
    // The member is never asked to choose again.
    await expect(page.getByRole('button', { name: 'CHỌN HOÀN TIỀN' })).toHaveCount(0)

    const retry = page.getByRole('button', { name: 'Thử lại', exact: true })
    await retry.click()
    // The failed retry ends with the same warning and an enabled button again (not while it is "Đang thử lại...").
    await expect(retry).toBeEnabled()
    await expect(page.getByText('Yêu cầu đã được ghi nhận nhưng chưa làm mới được dữ liệu')).toBeVisible()
    expect(posts.count()).toBe(1)

    dashboardDown = false
    await retry.click()
    await expect(page.getByText('Yêu cầu đã được ghi nhận nhưng chưa làm mới được dữ liệu')).toHaveCount(0)
    expect(posts.count()).toBe(1)
  })

  test('transfer to a cheaper class is free, sends the target and returns to the schedule', async ({ page, request }) => {
    const pageErrors = trackPageErrors(page)
    await loginCached(page, LINH)
    const posts = countChoicePosts(page)
    await openNotice(page, await noticeId(request, 5))
    await selectTarget(page, CHEAP_TARGET_A)
    await expect(page.getByText('0 ₫ (Miễn phí)')).toBeVisible()
    await page.getByRole('button', { name: 'CHỌN CHUYỂN LỚP MIỄN PHÍ' }).click()
    await page.getByRole('button', { name: 'ĐỒNG Ý CHUYỂN LỚP' }).click()

    await expect(page).toHaveURL(/\/member\/schedule$/)
    expect(posts.count()).toBe(1)
    expect(posts.bodies()[0]).toMatchObject({ choice: 'TRANSFER' })
    expect(pageErrors).toEqual([])
  })

  test('an expired deadline disables both choices and says the Manager decides', async ({ page, request }) => {
    await loginCached(page, LINH)
    await openNotice(page, await noticeId(request, 8))
    await expect(page.getByText('Đã quá thời hạn chọn phương án').first()).toBeVisible()
    await expect(page.getByText('Quản lý sẽ quyết định phương án xử lý', { exact: false })).toBeVisible()
    await expect(page.getByRole('button', { name: 'CHỌN HOÀN TIỀN' })).toBeDisabled()
    await expect(transferSelect(page)).toBeDisabled()
  })

  test('a failed notice read is a retryable error, never "no notices"', async ({ page, request }) => {
    await loginCached(page, LINH)
    const id = await noticeId(request, 1)
    let down = true
    await page.route('**/api/members/me/dashboard', async (route: Route) => {
      if (down) {
        await route.fulfill({ status: 500, contentType: 'application/json', body: '{}' })
        return
      }
      await route.continue()
    })
    await openNotice(page, id)
    await expect(page.getByText('Không tải được thông báo hủy lớp từ máy chủ')).toBeVisible()
    await expect(page.getByText('không còn chờ xử lý hoặc không tồn tại')).toHaveCount(0)
    down = false
    await page.getByRole('button', { name: 'Thử lại' }).click()
    await expect(page.getByRole('button', { name: 'CHỌN HOÀN TIỀN' })).toBeEnabled()
  })

  test('a sign-in change while the request is open does not show the result to the other account', async ({
    page,
    request,
    browser,
  }) => {
    await loginCached(page, LINH)
    const id = await noticeId(request, 9)
    const held = gate()
    await page.route(CHOICE_URL, async (route: Route) => {
      await held.wait
      await route.continue()
    })
    // Stored session of another member, obtained through the real login screen.
    const context = await browser.newContext()
    const otherPage = await context.newPage()
    await loginViaUi(otherPage, AN)
    const otherSession = await otherPage.evaluate((key) => window.localStorage.getItem(key), SESSION_STORAGE_KEY)
    await context.close()
    expect(otherSession).toBeTruthy()

    await openNotice(page, id)
    await startRefundConfirmation(page)
    await page.getByRole('button', { name: 'XÁC NHẬN HOÀN TIỀN' }).click()
    await expect(page.getByRole('button', { name: 'ĐANG GỬI...' })).toBeDisabled()
    await page.evaluate(([key, value]) => window.localStorage.setItem(key, value), [SESSION_STORAGE_KEY, otherSession as string])
    held.open()

    // The answer belongs to the earlier sign-in: no success panel, toast or error for the new one.
    await expect(page.getByRole('button', { name: 'ĐANG GỬI...' })).toHaveCount(0)
    await expect(page.getByText('ĐÃ CHỌN HOÀN TIỀN 100%')).toHaveCount(0)
    await expect(page.getByText('Đã gửi yêu cầu hoàn tiền 100%')).toHaveCount(0)
    await expect(page.getByText('Không thể thực hiện phương án đã chọn')).toHaveCount(0)
  })

  test('a lost response after the server committed keeps both choices locked and never resends', async ({ page, request }) => {
    await loginCached(page, LINH)
    const id = await noticeId(request, 7)
    const posts = countChoicePosts(page)
    await page.route(CHOICE_URL, async (route: Route) => {
      // The request really reaches the backend and commits; only the answer is lost.
      await route.fetch()
      await route.abort('failed')
    })
    await openNotice(page, id)
    await startRefundConfirmation(page)
    await page.getByRole('button', { name: 'XÁC NHẬN HOÀN TIỀN' }).click()

    await expect(page.getByText('Chưa xác định được kết quả')).toBeVisible()
    await expect(page.getByRole('button', { name: 'CHỌN HOÀN TIỀN' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'XÁC NHẬN HOÀN TIỀN' })).toHaveCount(0)
    expect(posts.count()).toBe(1)

    // Read-only check: the notice no longer awaits a choice, so the screen says so without claiming which choice applied.
    await page.getByRole('button', { name: 'Thử lại', exact: true }).click()
    await expect(page.getByText('Thông báo này không còn chờ bạn chọn')).toBeVisible()
    await expect(page.getByText('ĐÃ CHỌN HOÀN TIỀN 100%')).toHaveCount(0)
    expect(posts.count()).toBe(1)
    // The backend really holds the first (lost) answer: the enrolment left AWAITING_CHOICE.
    expect((await postChoice(request, id, { choice: 'REFUND' })).status()).toBe(400)
  })

  test('a lost request that never reached the server stays unresolved: a read-only check alone never unlocks it', async ({ page, request }) => {
    await loginCached(page, LINH)
    const id = await noticeId(request, 1)
    const posts = countChoicePosts(page)
    await page.route(CHOICE_URL, (route: Route) => route.abort('failed'))
    await openNotice(page, id)
    await startRefundConfirmation(page)
    await page.getByRole('button', { name: 'XÁC NHẬN HOÀN TIỀN' }).click()

    await expect(page.getByText('Chưa xác định được kết quả')).toBeVisible()
    await expect(page.getByRole('button', { name: 'CHỌN HOÀN TIỀN' })).toHaveCount(0)
    expect(posts.count()).toBe(1)

    // A read that itself fails keeps the lock and says so.
    await page.route('**/api/members/me/dashboard', (route: Route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }))
    await page.getByRole('button', { name: 'Thử lại', exact: true }).click()
    await expect(page.getByText(/Chưa kiểm tra lại được/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'CHỌN HOÀN TIỀN' })).toHaveCount(0)

    // A complete read that still lists the notice and shows no order proves nothing about the earlier request.
    await page.unroute('**/api/members/me/dashboard')
    await page.getByRole('button', { name: 'Thử lại', exact: true }).click()
    await expect(page.getByText(/không có thông tin nào cho biết yêu cầu trước đó đã được xử lý hay chưa/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'CHỌN HOÀN TIỀN' })).toHaveCount(0)
    expect(posts.count()).toBe(1)
  })

  test('a server error is not proof of failure either: choices stay locked until the read-only check', async ({ page, request }) => {
    await loginCached(page, LINH)
    const id = await noticeId(request, 1)
    const posts = countChoicePosts(page)
    await page.route(CHOICE_URL, (route: Route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }))
    await openNotice(page, id)
    await startRefundConfirmation(page)
    await page.getByRole('button', { name: 'XÁC NHẬN HOÀN TIỀN' }).click()
    await expect(page.getByText('Chưa xác định được kết quả')).toBeVisible()
    await expect(page.getByRole('button', { name: 'CHỌN HOÀN TIỀN' })).toHaveCount(0)
    expect(posts.count()).toBe(1)
  })

  test('a reload during an unresolved mutation keeps both choices locked and never resends', async ({ page, request }) => {
    await loginCached(page, LINH)
    const id = await noticeId(request, 1)
    const posts = countChoicePosts(page)
    const held = gate()
    await page.route(CHOICE_URL, async (route: Route) => {
      await held.wait
      await route.abort('failed').catch(() => undefined)
    })
    await openNotice(page, id)
    await startRefundConfirmation(page)
    await page.getByRole('button', { name: 'XÁC NHẬN HOÀN TIỀN' }).click()
    await expect(page.getByRole('button', { name: 'ĐANG GỬI...' })).toBeDisabled()

    // The page is reloaded while the request is open: the answer can never arrive.
    await page.reload()
    held.open()
    await expect(page.getByText('Chưa xác định được kết quả')).toBeVisible()
    await expect(page.getByRole('button', { name: 'CHỌN HOÀN TIỀN' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /CHỌN CHUYỂN LỚP MIỄN PHÍ|CHUYỂN LỚP & TRẢ THÊM/ })).toHaveCount(0)

    // Route navigation and a second reload keep the lock; nothing is sent again.
    await page.goto('/member/schedule')
    await openNotice(page, id)
    await expect(page.getByText('Chưa xác định được kết quả')).toBeVisible()
    await page.reload()
    await expect(page.getByText('Chưa xác định được kết quả')).toBeVisible()
    await expect(page.getByRole('button', { name: 'CHỌN HOÀN TIỀN' })).toHaveCount(0)
    expect(posts.count()).toBe(1)
  })

  const UNUSABLE_200: Array<[string, string]> = [
    ['an empty object', '{}'],
    ['a truncated body', '{"enrollmentId": 1, "status": "AWAIT'],
    ['another status', '{"enrollmentId": 1, "classId": 1, "memberId": 1, "className": "x", "status": "ENROLLED"}'],
  ]
  for (const [label, body] of UNUSABLE_200) {
    test(`HTTP 200 with ${label} is not a successful refund: the outcome stays unresolved`, async ({ page, request }) => {
      await loginCached(page, LINH)
      const id = await noticeId(request, 1)
      const posts = countChoicePosts(page)
      await page.route(CHOICE_URL, (route: Route) => route.fulfill({ status: 200, contentType: 'application/json', body }))
      await openNotice(page, id)
      await startRefundConfirmation(page)
      await page.getByRole('button', { name: 'XÁC NHẬN HOÀN TIỀN' }).click()
      await expect(page.getByText('Chưa xác định được kết quả')).toBeVisible()
      await expect(page.getByText('ĐÃ CHỌN HOÀN TIỀN 100%')).toHaveCount(0)
      await expect(page.getByText('Đã gửi yêu cầu hoàn tiền 100%')).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'CHỌN HOÀN TIỀN' })).toHaveCount(0)
      expect(posts.count()).toBe(1)
    })
  }

  test('HTTP 200 for a transfer without the contract fields is not a successful transfer', async ({ page, request }) => {
    await loginCached(page, LINH)
    const id = await noticeId(request, 1)
    const posts = countChoicePosts(page)
    await page.route(CHOICE_URL, (route: Route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'ENROLLED' }) }),
    )
    await openNotice(page, id)
    await selectTarget(page, CHEAP_TARGET_A)
    await page.getByRole('button', { name: 'CHỌN CHUYỂN LỚP MIỄN PHÍ' }).click()
    await page.getByRole('button', { name: 'ĐỒNG Ý CHUYỂN LỚP' }).click()
    await expect(page.getByText('Chưa xác định được kết quả')).toBeVisible()
    await expect(page).not.toHaveURL(/\/member\/schedule$/)
    await expect(page.getByRole('button', { name: 'CHỌN CHUYỂN LỚP MIỄN PHÍ' })).toHaveCount(0)
    expect(posts.count()).toBe(1)
  })

  const NOT_A_BUSINESS_REJECTION: Array<[string, number, string]> = [
    ['a 400 without the backend error code', 400, JSON.stringify({ message: 'bad gateway text' })],
    ['a 409 concurrency conflict', 409, JSON.stringify({ code: 'CONCURRENCY_CONFLICT', message: 'x' })],
  ]
  for (const [label, status, body] of NOT_A_BUSINESS_REJECTION) {
    test(`${label} is not a confirmed rejection: the outcome stays unresolved`, async ({ page, request }) => {
      await loginCached(page, LINH)
      const id = await noticeId(request, 1)
      const posts = countChoicePosts(page)
      await page.route(CHOICE_URL, (route: Route) => route.fulfill({ status, contentType: 'application/json', body }))
      await openNotice(page, id)
      await startRefundConfirmation(page)
      await page.getByRole('button', { name: 'XÁC NHẬN HOÀN TIỀN' }).click()
      await expect(page.getByText('Chưa xác định được kết quả')).toBeVisible()
      expect(posts.count()).toBe(1)
    })
  }

  test('an incomplete dashboard is a read error: it never closes a notice or lifts the lock', async ({ page, request }) => {
    await loginCached(page, LINH)
    const id = await noticeId(request, 1)
    // Open read: 200 without the collections must not read as "no notices".
    await page.route('**/api/members/me/dashboard', (route: Route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ todoItems: [] }) }),
    )
    await openNotice(page, id)
    await expect(page.getByText('Không tải được thông báo hủy lớp từ máy chủ')).toBeVisible()
    await expect(page.getByText('không còn chờ xử lý hoặc không tồn tại')).toHaveCount(0)
    await page.unroute('**/api/members/me/dashboard')

    // Reconcile read: an unresolved choice stays locked when the answer is incomplete.
    await page.route(CHOICE_URL, (route: Route) => route.abort('failed'))
    await page.getByRole('button', { name: 'Thử lại', exact: true }).click()
    await startRefundConfirmation(page)
    await page.getByRole('button', { name: 'XÁC NHẬN HOÀN TIỀN' }).click()
    await expect(page.getByText('Chưa xác định được kết quả')).toBeVisible()
    await page.route('**/api/members/me/dashboard', (route: Route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }),
    )
    await page.getByRole('button', { name: 'Thử lại', exact: true }).click()
    await expect(page.getByText(/chưa đầy đủ/).first()).toBeVisible()
    await expect(page.getByText('Thông báo này không còn chờ bạn chọn')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'CHỌN HOÀN TIỀN' })).toHaveCount(0)
  })

  test('the unresolved lock is scoped to the account, survives a new sign-in and holds no credentials', async ({
    page,
    request,
    browser,
  }) => {
    await loginCached(page, LINH)
    const id = await noticeId(request, 1)
    await page.route(CHOICE_URL, (route: Route) => route.abort('failed'))
    await openNotice(page, id)
    await startRefundConfirmation(page)
    await page.getByRole('button', { name: 'XÁC NHẬN HOÀN TIỀN' }).click()
    await expect(page.getByText('Chưa xác định được kết quả')).toBeVisible()

    const stored = await page.evaluate(() => window.localStorage.getItem('scms.m10.choiceLedger.v1'))
    expect(stored).toBeTruthy()
    expect(stored).not.toMatch(/token|bearer|password|@kinetra/i)
    const entries = JSON.parse(stored as string) as Record<string, { state: string; choice: string }>
    expect(Object.keys(entries)).toHaveLength(1)
    expect(Object.values(entries)[0]).toMatchObject({ choice: 'REFUND' })

    // Another account in a browser holding the same stored entry is not affected by it (separate context, real sign-in).
    const context = await browser.newContext()
    const otherPage = await context.newPage()
    await loginViaUi(otherPage, AN)
    await otherPage.evaluate(([key, value]) => window.localStorage.setItem(key, value), ['scms.m10.choiceLedger.v1', stored as string])
    await otherPage.goto('/member')
    await openNotice(otherPage, id)
    await expect(otherPage.getByText('Chưa xác định được kết quả')).toHaveCount(0)
    await expect(otherPage.getByText('không còn chờ xử lý hoặc không tồn tại')).toBeVisible()
    // The other account's reads never touched the first account's entry.
    expect(await otherPage.evaluate(() => window.localStorage.getItem('scms.m10.choiceLedger.v1'))).toBe(stored)

    // The first account signs in again with a brand-new sign-in: the lock is still there.
    const anSession = await otherPage.evaluate((key) => window.localStorage.getItem(key), SESSION_STORAGE_KEY)
    await otherPage.evaluate((key) => window.localStorage.removeItem(key), SESSION_STORAGE_KEY)
    await loginViaUi(otherPage, LINH)
    const relogin = await otherPage.evaluate((key) => window.localStorage.getItem(key), SESSION_STORAGE_KEY)
    expect(relogin).not.toBe(anSession)
    await openNotice(otherPage, id)
    await expect(otherPage.getByText('Chưa xác định được kết quả')).toBeVisible()
    await expect(otherPage.getByRole('button', { name: 'CHỌN HOÀN TIỀN' })).toHaveCount(0)
    await context.close()
  })

  test('a lost paid-transfer response resolves to the existing difference order, survives reload and resumes without a duplicate POST', async ({
    page,
    request,
  }) => {
    await loginCached(page, LINH)
    const posts = countChoicePosts(page)
    const id = await noticeId(request, 6)
    await page.route(CHOICE_URL, async (route: Route) => {
      // The transfer commits (a pending difference order is created) and only the answer is lost.
      await route.fetch()
      await route.abort('failed')
    })
    await openNotice(page, id)
    await selectTarget(page, PRICEY_TARGET)
    await expect(page.getByText(vnd(1_500_000 - noticePrice(6))).first()).toBeVisible()
    await page.getByRole('button', { name: /CHUYỂN LỚP & TRẢ THÊM/ }).click()
    await page.getByRole('button', { name: 'ĐỒNG Ý CHUYỂN LỚP' }).click()
    await expect(page.getByText('Chưa xác định được kết quả')).toBeVisible()
    expect(posts.count()).toBe(1)
    await page.unroute(CHOICE_URL)

    const [order] = await linhPendingOrders(request)
    expect(order?.orderType).toBe('CLASS_DIFFERENCE')
    try {
      // Valid authoritative reconciliation: the notice awaits and a difference order exists, so the order is resumed.
      await page.getByRole('button', { name: 'Thử lại', exact: true }).click()
      await expect(page.getByText('Bạn đang có đơn chênh lệch chuyển lớp chờ thanh toán')).toBeVisible()
      await expect(page.getByText(order.orderCode).first()).toBeVisible()
      await expect(page.getByRole('button', { name: 'CHỌN HOÀN TIỀN' })).toBeDisabled()
      await expect(transferSelect(page)).toBeDisabled()

      // Navigation away, reopening and reload keep the same state.
      await page.goto('/member/schedule')
      await openNotice(page, id)
      await expect(page.getByText('Bạn đang có đơn chênh lệch chuyển lớp chờ thanh toán')).toBeVisible()
      await page.reload()
      await expect(page.getByText('Bạn đang có đơn chênh lệch chuyển lớp chờ thanh toán')).toBeVisible()
      await expect(page.getByRole('button', { name: 'CHỌN HOÀN TIỀN' })).toBeDisabled()

      // Payment resumes the existing order: no second order and no second choice request.
      await page.getByRole('button', { name: 'TIẾP TỤC THANH TOÁN' }).click()
      await expect(page).toHaveURL(/\/member\/payments\/qr/)
      await expect(page.getByText(order.orderCode).first()).toBeVisible()
      expect(posts.count()).toBe(1)
      expect(await linhPendingOrders(request)).toHaveLength(1)
      // The backend refuses a conflicting choice while the order is pending.
      expect((await postChoice(request, id, { choice: 'REFUND' })).status()).toBe(409)

      // The order is gone from a later complete read (simulated expiry; the server data is untouched) and the notice awaits again:
      // the choice that created it is settled, so the lock is lifted by that authoritative read and not before.
      await page.route('**/api/members/me/dashboard', async (route: Route) => {
        const response = await route.fetch()
        const body = (await response.json()) as { pendingOrders: unknown[] }
        await route.fulfill({ response, json: { ...body, pendingOrders: [] } })
      })
      await openNotice(page, id)
      await expect(page.getByRole('button', { name: 'CHỌN HOÀN TIỀN' })).toBeEnabled()
      expect(posts.count()).toBe(1)
    } finally {
      await cancelLinhOrder(request, order.orderId)
    }
  })
})
