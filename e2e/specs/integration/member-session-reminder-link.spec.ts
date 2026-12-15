import { expect, test, type Page } from '@playwright/test'
import { E2E_API_BASE_URL, getApiToken, loginCached, SEEDED_ACCOUNTS, trackPageErrors } from '../../helpers/auth.ts'
import { FX } from '../../helpers/integration/fixtures.ts'
import { runGuardedSql } from '../../helpers/integration/db.ts'

/**
 * UC29 session reminder: the notification links to /member/schedule?sessionId={id}, which must open that session's detail
 * dialog once the schedule has loaded. Real API (member An, enrolled in the fixture class); only the notification list is
 * faked in the click test, because the reminder itself is created by a scheduled backend job.
 */

interface ScheduleSession {
  sessionId: number
  className: string
  seqNo: number
}

async function ownSessions(request: import('@playwright/test').APIRequestContext): Promise<ScheduleSession[]> {
  const token = await getApiToken(request, SEEDED_ACCOUNTS.member.email)
  const res = await request.get(`${E2E_API_BASE_URL}/api/members/me/schedule`, { headers: { Authorization: `Bearer ${token}` } })
  expect(res.ok()).toBeTruthy()
  const sessions = ((await res.json()) as { sessions: ScheduleSession[] }).sessions
  expect(sessions.length, 'member An must have sessions in the fixture class').toBeGreaterThan(0)
  return sessions
}

/** A session of a class member An does not attend (the fixture's foreign class). */
function foreignSessionId(): number {
  const out = runGuardedSql(
    `\\pset tuples_only on\n\\pset format unaligned\nSELECT id FROM sessions WHERE class_id = ${FX.foreignClassId} ORDER BY seq_no LIMIT 1;\n`,
  ).trim()
  const id = Number(out.split('\n').pop())
  expect(Number.isInteger(id) && id > 0, `foreign class ${FX.foreignClassId} must have a session`).toBe(true)
  return id
}

const dialog = (page: Page) => page.getByRole('dialog')
const failureToast = (page: Page) => page.getByText('Không mở được buổi học')

test.describe('UC29 session reminder deep link', () => {
  test('direct navigation opens the matching session once; dismissing it keeps it closed', async ({ page, request }) => {
    const pageErrors = trackPageErrors(page)
    const [target] = await ownSessions(request)
    await loginCached(page, SEEDED_ACCOUNTS.member)

    await page.goto(`/member/schedule?sessionId=${target.sessionId}`)
    await expect(dialog(page)).toBeVisible()
    await expect(dialog(page)).toContainText(target.className)
    await expect(dialog(page)).toContainText(`Buổi ${target.seqNo}/`)
    await expect(failureToast(page)).toHaveCount(0)

    // Closing the dialog consumes the parameter: the URL is clean and the dialog stays closed.
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toHaveCount(0)
    await expect.poll(() => new URL(page.url()).search).toBe('')
    await page.getByRole('button', { name: /^Tháng$/ }).click()
    await page.getByRole('button', { name: /^Danh sách$/ }).click()
    await expect(dialog(page)).toHaveCount(0)
    await page.reload()
    await expect(page.getByRole('heading', { name: /LỊCH HỌC CỦA TÔI/i })).toBeVisible()
    await expect(dialog(page)).toHaveCount(0)
    expect(pageErrors).toEqual([])
  })

  test('clicking the reminder notification opens that session, again after it was dismissed, and for another reminder', async ({
    page,
    request,
  }) => {
    const sessions = await ownSessions(request)
    expect(sessions.length).toBeGreaterThanOrEqual(2)
    const [first, second] = sessions
    const reminder = (id: number, session: ScheduleSession) => ({
      id,
      eventType: 'SESSION_REMINDER',
      title: `Nhắc buổi học ${session.className} #${id}`,
      content: 'Buổi học của bạn sắp bắt đầu.',
      link: `/member/schedule?sessionId=${session.sessionId}`,
      isRead: false,
      readAt: null,
      createdAt: new Date().toISOString(),
    })
    const items = [reminder(9501, first), reminder(9502, second)]
    // Only the notification list (and its mark-as-read call) is faked.
    await page.route('**/api/notifications/me*', (route) =>
      route.fulfill({ json: { unreadCount: items.length, items, page: 1, pageSize: 20, totalCount: items.length } }),
    )
    await page.route(/\/api\/notifications\/\d+\/read$/, (route) => route.fulfill({ status: 204 }))

    await loginCached(page, SEEDED_ACCOUNTS.member)
    await page.goto('/member/schedule')
    await expect(page.getByRole('heading', { name: /LỊCH HỌC CỦA TÔI/i })).toBeVisible()
    await expect(dialog(page)).toHaveCount(0)

    const openReminder = async (title: string) => {
      await page.getByRole('button', { name: /^Thông báo( \d+\+?)?$/ }).click()
      await page.getByRole('menuitem', { name: new RegExp(title) }).click()
    }
    await openReminder(items[0].title)
    await expect(dialog(page)).toContainText(first.className)
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toHaveCount(0)

    // The same reminder again, and a different one, both open their session although the page never reloaded.
    await openReminder(items[0].title)
    await expect(dialog(page)).toContainText(first.className)
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toHaveCount(0)
    await openReminder(items[1].title)
    await expect(dialog(page)).toContainText(second.className)
    await expect(dialog(page)).toContainText(`Buổi ${second.seqNo}/`)

    await dialog(page).getByRole('button', { name: 'Lớp của tôi' }).click()
    await expect(page).toHaveURL(/\/member\/my-classes\/\d+$/)
    await page.goBack()
    await expect(page).toHaveURL(/\/member\/schedule$/)
    await expect(dialog(page)).toHaveCount(0)
  })

  test('missing, malformed, unknown and inaccessible session ids open nothing and say so safely', async ({ page, request }) => {
    const pageErrors = trackPageErrors(page)
    const own = await ownSessions(request)
    const foreign = foreignSessionId()
    expect(own.some((s) => s.sessionId === foreign), 'the foreign session must not be in the member schedule').toBe(false)
    await loginCached(page, SEEDED_ACCOUNTS.member)

    // No parameter: a normal schedule page, no dialog, no message.
    await page.goto('/member/schedule')
    await expect(page.getByRole('heading', { name: /LỊCH HỌC CỦA TÔI/i })).toBeVisible()
    await expect(dialog(page)).toHaveCount(0)
    await expect(failureToast(page)).toHaveCount(0)

    for (const bad of ['abc', '0', '-5', '999999999', '<b>x</b>', String(foreign)]) {
      await page.goto(`/member/schedule?sessionId=${encodeURIComponent(bad)}`)
      await expect(failureToast(page).first()).toBeVisible()
      await expect(dialog(page)).toHaveCount(0)
      await expect.poll(() => new URL(page.url()).search).toBe('')
      // The id is never echoed back into the page.
      if (bad.includes('<')) await expect(page.locator('body')).not.toContainText(bad)
    }
    expect(pageErrors).toEqual([])
  })

  // INTERCEPTED: the schedule read fails first; the link must wait and then open the session after a successful refresh.
  test('a failed schedule read does not consume the link; the session opens after the schedule loads', async ({ page, request }) => {
    const [target] = await ownSessions(request)
    let fail = true
    await page.route('**/api/members/me/schedule*', (route) =>
      fail ? route.fulfill({ status: 500, json: { code: 'INTERNAL_ERROR', message: 'Lịch học lỗi.' } }) : route.continue(),
    )
    await loginCached(page, SEEDED_ACCOUNTS.member)
    await page.goto(`/member/schedule?sessionId=${target.sessionId}`)
    await expect(page.getByRole('heading', { name: /LỊCH HỌC CỦA TÔI/i })).toBeVisible()
    await expect(dialog(page)).toHaveCount(0)
    await expect(failureToast(page)).toHaveCount(0)
    await page.waitForLoadState('networkidle')
    expect(page.url(), 'a failed read keeps the link pending').toContain(`sessionId=${target.sessionId}`)
    fail = false
    await page.reload()
    await expect(dialog(page)).toContainText(target.className)
  })
})
