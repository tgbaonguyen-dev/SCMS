import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { E2E_API_BASE_URL, getApiToken, loginCached, SEEDED_ACCOUNTS, trackPageErrors } from '../../helpers/auth.ts'
import { FX } from '../../helpers/integration/fixtures.ts'

/**
 * UC46 / UC47 class messages: recipient scope and read statistics. Real API on the runner-owned stack, except where a
 * test says otherwise. Messages cannot be deleted through the API, so each run leaves uniquely titled messages in the
 * disposable database. The class has two enrolled members (An and Linh).
 */

interface MessageRow {
  id: number
  title: string
  isClassWide: boolean
  readCount: number
  totalRecipients: number
  recipientNames: string[]
}

async function listMessages(request: APIRequestContext, token: string): Promise<MessageRow[]> {
  const res = await request.get(`${E2E_API_BASE_URL}/api/classes/${FX.classId}/messages?pageSize=100`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  expect(res.ok()).toBeTruthy()
  return ((await res.json()) as { items: MessageRow[] }).items
}

async function openComposer(page: Page) {
  await loginCached(page, SEEDED_ACCOUNTS.coach)
  await page.goto(`/coach/classes/${FX.classId}`)
  await page.getByRole('button', { name: 'Gửi thông báo / bài tập' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  return dialog
}

/** Records every message POST of the page (body already parsed). */
function recordSends(page: Page): Array<Record<string, unknown>> {
  const bodies: Array<Record<string, unknown>> = []
  page.on('request', (req) => {
    if (req.method() === 'POST' && req.url().endsWith(`/api/classes/${FX.classId}/messages`)) {
      bodies.push(JSON.parse(req.postData() ?? '{}') as Record<string, unknown>)
    }
  })
  return bodies
}

test.describe('UC46/UC47 class message recipients and read progress', () => {
  test('whole-class and one-member messages send the right scope; the coach sees read counts and recipient names', async ({
    page,
    request,
  }) => {
    const pageErrors = trackPageErrors(page)
    const sends = recordSends(page)
    const stamp = Date.now()
    const classTitle = `E2E ca lop ${stamp}`
    const personalTitle = `E2E ca nhan ${stamp}`

    // 1. Whole class (the default scope): no memberIds in the request.
    let dialog = await openComposer(page)
    await dialog.getByLabel(/^Tiêu đề/).fill(classTitle)
    await dialog.getByLabel(/^Nội dung chi tiết/).fill('Thông báo cho cả lớp.')
    await dialog.getByRole('button', { name: 'XEM LẠI VÀ GỬI' }).click()
    await expect(dialog.getByTestId('c07-confirm')).toContainText(/cả lớp \(\d+ học viên đang theo học\)/)
    await dialog.getByRole('button', { name: 'XÁC NHẬN GỬI' }).click()
    await expect(page.getByText(/Đã gửi (bài tập về nhà|thông báo lớp)/).last()).toBeVisible()
    expect(sends).toHaveLength(1)
    expect(sends[0].recipientScope).toBe('CLASS')
    expect(sends[0].memberIds).toBeUndefined()

    // 2. One member: the picker is a single choice, choosing a second member replaces the first.
    await page.getByRole('button', { name: 'Gửi thông báo / bài tập' }).click()
    dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: 'Gửi riêng 1 học viên' }).click()
    const group = dialog.getByRole('radiogroup', { name: 'Học viên nhận tin' })
    await expect(group.getByRole('radio')).toHaveCount(2)
    await group.getByRole('radio').first().check()
    await group.getByRole('radio').nth(1).check()
    await expect(group.getByRole('radio', { checked: true })).toHaveCount(1)
    await group.locator('label', { hasText: FX.an.name }).getByRole('radio').check()
    await expect(group.getByRole('radio', { checked: true })).toHaveCount(1)
    await expect(group.locator('label', { hasText: FX.an.name }).getByRole('radio')).toBeChecked()
    await dialog.getByLabel(/^Tiêu đề/).fill(personalTitle)
    await dialog.getByLabel(/^Nội dung chi tiết/).fill('Tin riêng cho một học viên.')
    await dialog.getByRole('button', { name: 'XEM LẠI VÀ GỬI' }).click()
    await expect(dialog.getByTestId('c07-confirm')).toContainText('gửi riêng tới 1 học viên')
    await dialog.getByRole('button', { name: 'XÁC NHẬN GỬI' }).click()
    await expect(page.getByText(/Đã gửi (bài tập về nhà|thông báo lớp)/).last()).toBeVisible()
    expect(sends).toHaveLength(2)
    expect(sends[1].recipientScope).toBe('MEMBER')
    expect(sends[1].memberIds).toEqual([FX.an.id])

    // 3. Member An opens both messages (UC47), then the coach reads the statistics from the server.
    const coachToken = await getApiToken(request, SEEDED_ACCOUNTS.coach.email)
    const memberToken = await getApiToken(request, SEEDED_ACCOUNTS.member.email)
    const before = await listMessages(request, coachToken)
    const classMsg = before.find((m) => m.title === classTitle)
    const personalMsg = before.find((m) => m.title === personalTitle)
    expect(classMsg?.isClassWide).toBe(true)
    expect(classMsg?.totalRecipients).toBeGreaterThanOrEqual(2)
    expect(classMsg?.recipientNames).toEqual([])
    expect(personalMsg?.isClassWide).toBe(false)
    expect(personalMsg?.totalRecipients).toBe(1)
    for (const message of [classMsg, personalMsg]) {
      const read = await request.post(`${E2E_API_BASE_URL}/api/coach-messages/${message?.id}/mark-read`, {
        headers: { Authorization: `Bearer ${memberToken}` },
      })
      expect(read.status()).toBe(204)
    }
    const after = await listMessages(request, coachToken)
    const classStats = after.find((m) => m.title === classTitle)
    const personalStats = after.find((m) => m.title === personalTitle)
    expect(classStats?.readCount).toBe(1)
    expect(personalStats?.readCount).toBe(1)
    expect(personalStats?.recipientNames).toEqual([FX.an.name])

    await page.reload()
    await page.getByRole('button', { name: /^Tin đã gửi/ }).click()
    const list = page.getByRole('region', { name: 'Tin đã gửi' })
    const classRow = list.getByRole('listitem').filter({ hasText: classTitle })
    await expect(classRow).toContainText(`${classStats?.readCount}/${classStats?.totalRecipients} đã xem`)
    await expect(classRow).toContainText('Cả lớp')
    const personalRow = list.getByRole('listitem').filter({ hasText: personalTitle })
    await expect(personalRow).toContainText('1/1 đã xem')
    await expect(personalRow).toContainText(`Gửi riêng: ${FX.an.name}`)
    expect(pageErrors).toEqual([])
  })

  test('a personal message without exactly one member is stopped in the form and never calls the API', async ({ page, request }) => {
    const sends = recordSends(page)
    const dialog = await openComposer(page)
    await dialog.getByLabel(/^Tiêu đề/).fill(`E2E khong nguoi nhan ${Date.now()}`)
    await dialog.getByLabel(/^Nội dung chi tiết/).fill('Chưa chọn học viên.')
    await dialog.getByRole('button', { name: 'Gửi riêng 1 học viên' }).click()
    // The picker offers radios only: a second member can never be added on top of the first.
    await expect(dialog.getByRole('radiogroup', { name: 'Học viên nhận tin' }).getByRole('checkbox')).toHaveCount(0)
    await dialog.getByRole('button', { name: 'XEM LẠI VÀ GỬI' }).click()
    await expect(page.getByRole('alert').filter({ hasText: 'đúng 1 học viên' })).toBeVisible()
    await expect(dialog.getByTestId('c07-confirm')).toHaveCount(0)
    expect(sends).toHaveLength(0)

    // The server enforces the same rule (the reason for the client-side check): two members are refused with HTTP 400.
    const token = await getApiToken(request, SEEDED_ACCOUNTS.coach.email)
    const res = await request.post(`${E2E_API_BASE_URL}/api/classes/${FX.classId}/messages`, {
      headers: { Authorization: `Bearer ${token}` },
      data: {
        recipientScope: 'MEMBER',
        memberIds: [FX.an.id, FX.linh.id],
        title: 'E2E hai nguoi',
        content: 'Không được gửi.',
        isHomework: false,
        sendEmail: false,
      },
    })
    expect(res.status()).toBe(400)
  })
})
