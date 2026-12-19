import { expect, test } from '@playwright/test'
import { E2E_API_BASE_URL, getApiToken, loginCached, SEEDED_ACCOUNTS, trackPageErrors } from '../helpers/auth.ts'
import { chooseOption, selectTrigger } from '../helpers/base-ui-select.ts'
import { pickDate } from '../helpers/date-picker.ts'

const ISO_DAY = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)

// The plan is built from a mocked preview and is never saved, so the spec writes nothing.
test('a slot chosen for one session is locked for the other sessions of the same closure plan', async ({ page, request }) => {
  const errors = trackPageErrors(page)
  const token = await getApiToken(request, SEEDED_ACCOUNTS.manager.email)
  const rooms = await (await request.get(`${E2E_API_BASE_URL}/api/rooms?page=1&pageSize=100`, {
    headers: { Authorization: `Bearer ${token}` },
  })).json() as { items: { id: number; name: string; status: string; capacity: number; sports: { id: number }[] }[] }
  const room = rooms.items.find(item => item.status === 'ACTIVE' && item.capacity >= 1 && item.sports.length > 0)
  test.skip(!room, 'needs an active room that hosts a sport')
  if (!room) return

  const day = ISO_DAY(20)
  const session = (id: number, seqNo: number) => ({
    sessionId: id, classId: 9000 + id, className: `Lớp thử ${id}`, seqNo,
    startsAt: `${day}T10:00:00+07:00`, endsAt: `${day}T11:30:00+07:00`,
    roomId: room.id, roomName: room.name, coachId: 9000 + id, coachName: `HLV thử ${id}`,
    sportId: room.sports[0].id, capacity: 1, scheduledCount: 5, enrolledCount: 1, suggestedStart: null,
  })
  await page.route('**/api/room-closures/preview-conflicts', route =>
    route.fulfill({ json: { affectedSessions: [session(1, 3), session(2, 4)] } }))

  await loginCached(page, SEEDED_ACCOUNTS.manager)
  await page.goto('/manager/room-closures')
  await page.getByTestId('new-closure').click()
  await pickDate(page.getByTestId('closure-start-date'), ISO_DAY(19))
  await page.getByTestId('closure-note').fill('Kiểm tra khóa ô lịch')
  await page.getByTestId('preview-closure').click()

  await chooseOption(selectTrigger(page, /Xử lý Lớp thử 1, buổi 3/), 'Đổi phòng hoặc dời lịch')
  const dialog = page.getByRole('dialog')
  const grid = dialog.getByTestId('slot-grid').first()
  const free = grid.getByRole('button', { name: /Chọn$/ }).first()
  await expect(free).toBeEnabled()
  const cell = (await free.getAttribute('aria-label'))?.replace(/ Chọn$/, '') ?? ''
  await free.click()
  await expect(grid.getByRole('button', { pressed: true })).toHaveCount(1)

  await chooseOption(selectTrigger(page, /Xử lý Lớp thử 2, buổi 4/), 'Đổi phòng hoặc dời lịch')
  const second = dialog.getByTestId('slot-grid').nth(1)
  const taken = second.getByRole('button', { name: new RegExp(`^${cell.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} `) })
  await expect(taken).toBeDisabled()
  await expect(taken).toHaveAttribute('aria-label', /Đã xếp · Lớp thử 1 · Buổi 3/)
  expect(errors).toEqual([])
})

const sessionAt = (id: number, startsAt: Date, minutes: number, room: { id: number; name: string; sports: { id: number }[] }) => ({
  sessionId: id, classId: 9000 + id, className: `Lớp thử ${id}`, seqNo: 2,
  startsAt: startsAt.toISOString(), endsAt: new Date(startsAt.getTime() + minutes * 60_000).toISOString(),
  roomId: room.id, roomName: room.name, coachId: 9000 + id, coachName: `HLV thử ${id}`,
  sportId: room.sports[0].id, capacity: 1, scheduledCount: 5, enrolledCount: 1, suggestedStart: null as string | null,
})

async function firstRoom(request: import('@playwright/test').APIRequestContext, token: string) {
  const rooms = await (await request.get(`${E2E_API_BASE_URL}/api/rooms?page=1&pageSize=100`, {
    headers: { Authorization: `Bearer ${token}` },
  })).json() as { items: { id: number; name: string; status: string; sports: { id: number }[] }[] }
  return rooms.items.find(item => item.status === 'ACTIVE' && item.sports.length > 0)
}

test('a session that starts within the policy hours needs the emergency flag before the plan can be saved', async ({ page, request }) => {
  const token = await getApiToken(request, SEEDED_ACCOUNTS.manager.email)
  const room = await firstRoom(request, token)
  test.skip(!room, 'needs an active room that hosts a sport')
  if (!room) return
  await page.route('**/api/room-closures/preview-conflicts', route =>
    route.fulfill({ json: { affectedSessions: [sessionAt(1, new Date(Date.now() + 3 * 3_600_000), 90, room)] } }))
  await loginCached(page, SEEDED_ACCOUNTS.manager)
  await page.goto('/manager/room-closures')
  await page.getByTestId('new-closure').click()
  await pickDate(page.getByTestId('closure-start-date'), ISO_DAY(1))
  await page.getByTestId('closure-note').fill('Kiểm tra quy tắc sát giờ')
  await page.getByTestId('preview-closure').click()

  const submit = page.getByRole('dialog').locator('button[type="submit"]')
  await chooseOption(selectTrigger(page, /Xử lý Lớp thử 1, buổi 2/), 'Hủy buổi, không tự động bù')
  await page.getByRole('textbox', { name: /Lý do/ }).fill('Phòng bảo trì đột xuất')
  await expect(page.getByText(/chưa đầy \d+ giờ/).first()).toBeVisible()
  await expect(submit).toBeDisabled()
  await page.getByRole('checkbox', { name: /Cho phép thay đổi sát giờ/ }).check()
  await expect(page.getByText(/chưa đầy \d+ giờ\. Hãy bật/)).toHaveCount(0)
  await expect(submit).toBeEnabled()
})

test('a session pushed to the end outside the opening hours is refused before saving', async ({ page, request }) => {
  const token = await getApiToken(request, SEEDED_ACCOUNTS.manager.email)
  const room = await firstRoom(request, token)
  const settings = await (await request.get(`${E2E_API_BASE_URL}/api/system-settings`, {
    headers: { Authorization: `Bearer ${token}` },
  })).json() as { key: string; value: string }[]
  const hours = JSON.parse(settings.find(item => item.key === 'center.opening_hours')?.value ?? '[]') as { day: number; open: string; closed: boolean }[]
  test.skip(!room || !hours.length || hours.every(item => item.closed || item.open <= '03:00'), 'needs opening hours that start after 03:00')
  if (!room) return
  const day = ISO_DAY(310)
  const original = new Date(`${day}T10:00:00+07:00`)
  const early = `${ISO_DAY(330)}T03:00:00+07:00`
  await page.route('**/api/holiday-closures/preview-conflicts', route =>
    route.fulfill({ json: { affectedSessions: [{ ...sessionAt(1, original, 90, room), suggestedStart: early }] } }))
  await loginCached(page, SEEDED_ACCOUNTS.manager)
  await page.goto('/manager/holidays')
  await page.getByTestId('new-closure').click()
  await page.getByTestId('holiday-name').fill('Kiểm tra giờ mở cửa')
  await pickDate(page.getByTestId('closure-start-date'), day)
  await page.getByTestId('preview-closure').click()

  await chooseOption(selectTrigger(page, /Xử lý Lớp thử 1, buổi 2/), 'Xếp lịch sau buổi cuối')
  await expect(page.getByText(/ngoài giờ mở cửa|đóng cửa/).first()).toBeVisible()
  await expect(page.getByRole('dialog').locator('button[type="submit"]')).toBeDisabled()
})
