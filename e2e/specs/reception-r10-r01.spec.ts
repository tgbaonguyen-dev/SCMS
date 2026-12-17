import { expect, test } from '@playwright/test'
import {
  E2E_API_BASE_URL,
  getApiToken,
  isBackendReady,
  loginViaUi,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from '../helpers/auth.ts'
import { installWriteGuard } from '../helpers/write-guard.ts'


// Writes data: verified fail-closed against the disposable stack of e2e/runner.mjs (see helpers/write-guard.ts).
installWriteGuard()

test.describe('SCMS-85: R10 Support Queue Handling & R01 Counter Check-in / Membership Adjust', () => {
  test('R10 handles ticket full UC17 flow: NEW -> IN_PROGRESS -> reply -> DONE (locked)', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    // Create a fresh ticket as Member so Receptionist has a clean NEW ticket to process
    const memberToken = await getApiToken(request, SEEDED_ACCOUNTS.member.email)
    const uniqueTitle = `E2E SCMS-85 Ticket ${Date.now()}`
    const png = await page.screenshot({ clip: { x: 0, y: 0, width: 32, height: 32 } })
    const image = { contentType: 'image/png', content: png.toString('base64') }
    for (const images of [
      [image, image, image, image],
      [{ ...image, contentType: 'image/jpeg' }],
      [{ ...image, content: Buffer.concat([png, Buffer.alloc(5 * 1024 * 1024)]).toString('base64') }],
    ]) {
      const invalid = await request.post(`${E2E_API_BASE_URL}/api/support-tickets`, {
        headers: { Authorization: `Bearer ${memberToken}` },
        data: { category: 'OTHER', title: uniqueTitle, content: 'Kiểm tra ảnh', images },
      })
      expect(invalid.status()).toBe(400)
    }
    const createRes = await request.post(`${E2E_API_BASE_URL}/api/support-tickets`, {
      headers: { Authorization: `Bearer ${memberToken}` },
      data: {
        category: 'OTHER',
        images: [image, image, image],
        title: uniqueTitle,
        content: 'Học viên cần hỗ trợ kiểm tra lịch tập cho bài test E2E.',
      },
    })
    expect(createRes.status()).toBe(201)
    const created = (await createRes.json()) as { id: number }

    await loginViaUi(page, SEEDED_ACCOUNTS.receptionist)
    await page.goto('/reception/support')
    await expect(page.getByRole('heading', { name: 'Hàng đợi phiếu hỗ trợ' })).toBeVisible({
      timeout: 10000,
    })

    // Select the newly created ticket
    await page.getByRole('button', { name: new RegExp(uniqueTitle) }).click()
    await expect(page.getByRole('heading', { name: uniqueTitle })).toBeVisible({ timeout: 10000 })
    await expect(page.getByRole('button', { name: 'Tiếp nhận xử lý' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Gửi phản hồi' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Đánh dấu đã xong' })).toHaveCount(0)

    await page.getByRole('button', { name: 'Xem ảnh minh chứng 3' }).click()
    const preview = page.getByRole('dialog', { name: 'Ảnh minh chứng' })
    await expect(preview.getByRole('img')).toHaveJSProperty('naturalWidth', 32)
    await page.keyboard.press('Escape')
    await expect(preview).toHaveCount(0)

    // Transition NEW -> IN_PROGRESS
    const inProgressPromise = page.waitForResponse(
      (res) =>
        res.url().endsWith(`/api/support-tickets/${created.id}/status`) &&
        res.request().method() === 'PATCH',
    )
    await page.getByRole('button', { name: 'Tiếp nhận xử lý' }).click()
    expect((await inProgressPromise).status()).toBe(200)
    await expect(page.getByRole('button', { name: 'Tiếp nhận xử lý' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Gửi phản hồi' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Đánh dấu đã xong' })).toHaveCount(0)

    // Send a reply
    const replyContent = `Lễ tân đã kiểm tra và phản hồi (${Date.now()}).`
    await page.locator(`#reply-ticket-${created.id}`).fill(replyContent)
    const replyPromise = page.waitForResponse(
      (res) =>
        res.url().endsWith(`/api/support-tickets/${created.id}/replies`) &&
        res.request().method() === 'POST',
    )
    await page.getByRole('button', { name: 'Gửi phản hồi' }).click()
    expect((await replyPromise).status()).toBe(201)
    await expect(page.getByText(replyContent)).toBeVisible({ timeout: 10000 })
    await expect(page.getByRole('button', { name: 'Đánh dấu đã xong' })).toBeVisible()

    // Transition IN_PROGRESS -> DONE (locks ticket)
    const donePromise = page.waitForResponse(
      (res) =>
        res.url().endsWith(`/api/support-tickets/${created.id}/status`) &&
        res.request().method() === 'PATCH',
    )
    await page.getByRole('button', { name: 'Đánh dấu đã xong' }).click()
    expect((await donePromise).status()).toBe(200)

    await expect(page.getByTestId('ticket-done-lock')).toBeVisible({ timeout: 10000 })
    await expect(page.getByRole('button', { name: 'Gửi phản hồi' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Đánh dấu đã xong' })).toHaveCount(0)

    expect(pageErrors).toEqual([])
  })

  test('R01 Counter supports 1-click check-in and membership days adjustment with permission gating', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    // Manager has both checkin.create and membership.adjust permissions
    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/reception/counter')
    await expect(page.getByRole('heading', { name: 'Tra Cứu Học Viên' })).toBeVisible({
      timeout: 10000,
    })

    // Look up seeded member
    await page.getByLabel('Tên, mã học viên, email hoặc số điện thoại').fill('member.an@kinetra.local')
    await page.getByRole('button', { name: 'Tra cứu' }).click()
    await page.getByRole('button', { name: /member\.an@kinetra\.local/i }).click()

    // 1-click check-in
    const checkInBtn = page.getByRole('button', { name: 'Check-in vào phòng' })
    await expect(checkInBtn).toBeVisible({ timeout: 10000 })
    const checkInPromise = page.waitForResponse(
      (res) => res.url().endsWith('/api/check-ins') && res.request().method() === 'POST',
    )
    await checkInBtn.click()
    const checkInRes = await checkInPromise
    expect(checkInRes.status()).toBe(201)
    await expect(page.getByText(/Check-in thành công/i)).toBeVisible({ timeout: 10000 })

    const nextVisit = () => page.waitForResponse(
      res => res.url().endsWith('/api/check-ins') && res.request().method() === 'POST',
    )
    const repeated = nextVisit()
    await checkInBtn.click()
    expect((await repeated).status()).toBe(409)
    const confirmed = nextVisit()
    await page.getByRole('button', { name: 'Ghi thêm', exact: true }).click()
    const second = await confirmed
    expect(second.request().postDataJSON()).toMatchObject({ force: true })
    expect(second.status()).toBe(201)

    // Membership adjust modal (when seeded member has an ACTIVE/PENDING_START membership)
    const adjustBtn = page.getByRole('button', { name: 'Cộng bù ngày gói' })
    if (await adjustBtn.isVisible()) {
      await adjustBtn.click()
      await expect(
        page.getByRole('heading', { name: 'Cộng bù ngày gói thành viên' }),
      ).toBeVisible()
      await page.locator('input[type="number"]').fill('1')
      await page.locator('textarea').fill('Cộng bù 1 ngày kiểm thử E2E SCMS-85')
      const adjustPromise = page.waitForResponse(
        (res) =>
          /\/api\/memberships\/\d+\/adjust-days$/.test(res.url()) &&
          res.request().method() === 'POST',
      )
      await page.getByRole('button', { name: 'Xác nhận cộng bù' }).click()
      expect((await adjustPromise).status()).toBe(200)
      await expect(page.getByText(/Đã cộng bù \+1 ngày/i).first()).toBeVisible({ timeout: 10000 })
    }

    expect(pageErrors).toEqual([])
  })
})
