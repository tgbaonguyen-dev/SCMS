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
