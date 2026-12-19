import { expect, test, type Page } from '@playwright/test'
import { chooseOption, selectTrigger } from '../helpers/base-ui-select.ts'
import { loginCached, loginViaUi, SEEDED_ACCOUNTS } from '../helpers/auth.ts'
import { findOnTablePage } from '../helpers/table-page.ts'
import { clearDate, datePickerTrigger, pickDate } from '../helpers/date-picker.ts'
import { sortBy, sortHeader } from '../helpers/table-sort.ts'

async function mockManager(page: Page, extraPermissions: string[] = []) {
  const account = SEEDED_ACCOUNTS.manager
  const user = { id: 1, fullName: 'Demo', email: account.email, roleCode: 'MANAGER', permissions: ['receipt.print', 'report.class', 'report.revenue', ...extraPermissions] }
  await page.route(url => url.pathname.startsWith('/api/'), route => route.abort())
  await page.route('**/api/auth/login', route => route.fulfill({ json: {
    user, accessToken: 'test-session', expiresAt: new Date(Date.now() + 3600000).toISOString(),
  } }))
  await page.route('**/api/auth/me', route => route.fulfill({ json: user }))
  await loginViaUi(page, account)
}

test('order review status shows the reconciliation label and retains the API code', async ({ page }) => {
  await mockManager(page)
  await page.route('**/api/orders?*', route => route.fulfill({ json: {
    items: [{ id: 1, orderCode: 'DH001', status: 'NEEDS_REVIEW', memberId: 2, memberName: 'An',
      amount: 50000, orderType: 'CLASS', createdAt: '2026-12-15T10:00:00Z' }],
    totalCount: 1,
  } }))
  await page.goto('/reception/orders')
  await expect(page.getByRole('row', { name: /DH001/ }).getByText('Chờ đối soát')).toBeVisible()
  await page.getByRole('combobox').filter({ hasText: 'Tất cả trạng thái' }).click()
  const request = page.waitForRequest(req => req.url().includes('/api/orders?') && req.url().includes('NEEDS_REVIEW'))
  await page.getByRole('option', { name: 'Chờ đối soát' }).click()
  await request
})

test('reconciliation table shows the date column and filters by it', async ({ page }) => {
  await mockManager(page, ['refund.record'])
  const item = (id: number, createdAt: string) => ({
    id, type: 'UNDERPAID', sourceType: 'ORDER', sourceId: id, referenceCode: `DH${id}`, memberId: id,
    memberName: `Hoc vien ${id}`, memberCode: `M${id}`, targetName: 'Goi tap', expectedAmount: 500000,
    receivedAmount: 450000, reason: 'Thieu tien', createdAt,
  })
  const all = [item(1, '2026-12-10T03:00:00Z'), item(2, '2026-12-15T03:00:00Z'), item(3, '2026-12-17T03:00:00Z')]
  await page.route('**/api/billing/needs-action?*', route => route.fulfill({ json: { items: all, totalCount: all.length } }))
  await page.goto('/manager/needs-action')
  await expect(page.getByRole('columnheader', { name: 'Ngày' })).toBeVisible()
  await expect(page.getByRole('cell', { name: '10/12/2026' })).toBeVisible()
  await expect(page.locator('tbody tr')).toHaveCount(3)
  await page.getByLabel('Từ ngày').fill('15/12/2026')
  await expect(page.locator('tbody tr')).toHaveCount(2)
  await page.getByLabel('Đến ngày').fill('15/12/2026')
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await expect(page.getByText('15/12/2026')).toBeVisible()
  await page.getByLabel('Đến ngày').fill('14/12/2026')
  await expect(page.getByText('Từ ngày phải trước hoặc bằng Đến ngày.')).toBeVisible()
  await page.getByRole('button', { name: 'Xóa bộ lọc' }).click()
  await expect(page.locator('tbody tr')).toHaveCount(3)
})

test('manager reconciliation page uses consistent title, count and empty message', async ({ page }) => {
  await mockManager(page, ['refund.record'])
  await page.route('**/api/billing/needs-action?*', route => route.fulfill({ json: { items: [], totalCount: 0 } }))
  await page.goto('/manager/needs-action')
  await expect(page.getByTestId('billing-keyword')).toBeVisible()
  await expect(page).toHaveTitle(/Đối soát/)
  await expect(page.getByText('Không có mục nào phù hợp với bộ lọc.')).toBeVisible()
  const counter = page.locator('span').filter({ hasText: 'mục chờ đối soát' })
  await expect(counter).toBeVisible()
  await expect(counter.locator('strong')).toMatchAriaSnapshot('- strong: "0"')
  const history = page.getByRole('region', { name: 'Lịch sử hoàn tiền' })
  await expect(history).toHaveCount(0)
  await page.route('**/api/transactions?*', route => route.fulfill({ json: { items: [], totalCount: 0 } }))
  await page.route('**/api/refunds?*', route => route.fulfill({ json: {
    items: [{ id: 1, sourceType: 'ENROLLMENT', memberName: 'Chi', amount: 650000,
      transferDate: '2026-12-15', referenceCode: 'FT123', recordedByName: 'Quản lý' }],
    totalCount: 1,
  } }))
  await page.goto('/manager/transactions')
  const label = 'Lịch Sử Giao Dịch & Hoàn Tiền'
  await expect(page.getByRole('heading', { name: label })).toBeVisible()
  await expect(page.getByRole('button', { name: label })).toBeVisible()
  await expect(page).toHaveTitle(/Lịch sử giao dịch & hoàn tiền/)
  await expect(history.getByRole('searchbox', { name: 'Tìm khoản hoàn tiền' })).toBeVisible()
  await expect(history.getByRole('cell', { name: 'Chi', exact: true })).toBeVisible()
  await history.getByRole('button', { name: 'Chi tiết khoản hoàn FT123' }).click()
  await expect(page.getByRole('dialog', { name: 'Chi tiết khoản hoàn tiền' }).getByText('FT123')).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'Đóng', exact: true }).click()
  await expect(history.getByRole('combobox', { name: 'Nguồn hoàn tiền' })).toBeVisible()
  await expect(sortHeader(history, 'Ngày chuyển tiền')).toBeVisible()
})

test('reception registration opens from the menu and header while lookup remains available', async ({ page }) => {
  const account = SEEDED_ACCOUNTS.receptionist
  const user = { id: 1, fullName: 'Demo', email: account.email, roleCode: 'RECEPTIONIST', permissions: ['member.register', 'member.view'] }
  await page.route(url => url.pathname.startsWith('/api/'), route => route.abort())
  await page.route('**/api/auth/login', route => route.fulfill({ json: {
    user, accessToken: 'test-session', expiresAt: new Date(Date.now() + 3600000).toISOString(),
  } }))
  await page.route('**/api/auth/me', route => route.fulfill({ json: user }))
  await loginViaUi(page, account)
  await expect(page.getByRole('button', { name: /Phục vụ tại quầy/i })).toHaveCount(0)
  const registration = /Đăng ký học viên mới/i
  await page.locator('main').getByRole('button', { name: registration }).click()
  await expect(page.getByLabel('Họ và tên')).toBeVisible()
  await page.goto('/reception')
  const lookupLink = page.getByTestId('nav-/reception/counter')
  await lookupLink.click()
  await expect(lookupLink).toHaveAttribute('aria-current', 'page')
  const lookup = page.getByLabel(/Tên, mã học viên/)
  const submit = page.getByRole('button', { name: 'Tra cứu', exact: true })
  await expect(lookup).toHaveAttribute('maxlength', '100')
  await lookup.fill('   ')
  await expect(submit).toBeDisabled()
  await page.route('**/api/members?*', route => route.fulfill({ json: { items: [], totalCount: 0 } }))
  for (const term of ['A', 'An']) {
    await lookup.fill(term)
    const sent = page.waitForRequest(req => new URL(req.url()).searchParams.get('search') === term)
    await submit.click()
    await sent
    await expect(page.getByText('Không tìm thấy học viên.')).toBeVisible()
  }
  const registrationLink = page.locator('aside').getByRole('button', { name: registration })
  await expect(registrationLink.locator('svg.lucide-user-plus')).toBeVisible()
  await registrationLink.click()
  await expect(registrationLink).toHaveAttribute('aria-current', 'page')
  await expect(lookupLink).not.toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('heading', { name: registration }).first()).toBeVisible()
  await expect(page.getByLabel('Họ và tên')).toBeVisible()
})

for (const role of ['coach', 'receptionist'] as const) {
  test(`no manual refresh buttons for ${role}`, async ({ page }) => {
    const account = SEEDED_ACCOUNTS[role]
    const user = { id: 1, fullName: 'Demo', email: account.email, roleCode: role.toUpperCase(), permissions: ['report.cash_own', 'ticket.handle'] }
    await page.route(url => url.pathname.startsWith('/api/'), route => route.abort())
    await page.route('**/api/auth/login', route => route.fulfill({ json: {
      user, accessToken: 'test-session', expiresAt: new Date(Date.now() + 3600000).toISOString(),
    } }))
    await page.route('**/api/auth/me', route => route.fulfill({ json: user }))
    await page.route('**/api/classes?*', route => route.fulfill({ json: { items: [], totalCount: 0 } }))
    await loginViaUi(page, account)
    const refresh = page.getByRole('button', { name: /làm mới|tải lại/i })
    if (role === 'coach') {
      await expect(page.getByText('Lịch dạy tuần này')).toBeVisible()
      await expect(refresh).toHaveCount(0)
      await expect(page.getByText(/Hồ sơ HLV/i)).toHaveCount(0)
      await page.goto('/coach/profile')
      await expect(page.getByRole('button', { name: 'Sửa hồ sơ' })).toHaveCount(0)
    } else {
      await page.goto('/reception/cash-summary')
      await expect(page.getByRole('button', { name: 'In bảng kê chốt quỹ' })).toBeVisible()
      await expect(refresh).toHaveCount(0)
      await page.goto('/reception/support')
      await expect(page.getByRole('heading', { name: /Hàng Đợi Phiếu Hỗ Trợ/i })).toBeVisible()
      await expect(refresh).toHaveCount(0)
    }
  })
}

test('manager review columns match their headings', async ({ page }) => {
  await mockManager(page)
  await page.route('**/api/reviews?*', route => route.fulfill({ json: {
    items: [{ id: 1, className: 'Yoga D01', coachName: 'Hân', memberName: 'Chi',
      classRating: 5, coachRating: 4, createdAt: '2026-12-13T03:00:00Z', comment: 'Dễ hiểu' }],
    totalCount: 1,
  } }))
  await page.goto('/manager/reviews')
  await expect(page.getByText('Điểm TB lớp', { exact: true })).toBeVisible()
  await expect(page.getByText('Điểm TB HLV', { exact: true })).toBeVisible()
  await expect(page.getByRole('columnheader')).toHaveText(['Lớp học', 'Huấn luyện viên', 'Học viên', 'Sao lớp', 'Sao HLV', 'Thời gian', 'Nhận xét'])
  await expect(page.getByRole('cell')).toHaveText(['Yoga D01', 'Hân', 'Chi', '5★', '4★', '13/12/2026 10:00', ''])
  await page.getByRole('button', { name: 'Xem nhận xét của Chi' }).click()
  await expect(page.getByRole('dialog').getByText('Dễ hiểu', { exact: true })).toBeVisible()
})

test('class and attendance reports separate sport and coach columns', async ({ page }) => {
  await mockManager(page)
  const shared = { classId: 1, sportName: 'Bơi lội', coachName: 'Nguyễn Minh' }
  await page.route('**/api/reports/classes?*', route => route.fulfill({ json: {
    averageOccupancyRate: 0.5, classes: [{ ...shared, name: 'Lớp A', status: 'OPEN', capacity: 10,
      averageClassRating: null, averageCoachRating: 4.5,
      enrolledCount: 5, occupancyRate: 0.5, standardSessions: 10, actualSessions: 10, completedSessions: 3, unrecordedSessions: 0 }],
  } }))
  await page.route('**/api/reports/attendance?*', route => route.fulfill({ json: {
    present: 5, late: 0, absent: 0, attendanceRate: 1,
    classes: [{ ...shared, className: 'Lớp A', present: 5, late: 0, absent: 0, attendanceRate: 1 }],
  } }))
  for (const tab of ['classes', 'attendance']) {
    await page.goto('/manager/reports?tab=' + tab)
    const headers = page.getByRole('columnheader')
    await expect(headers.nth(1)).toHaveText('Môn học')
    await expect(headers.nth(2)).toHaveText('Huấn luyện viên')
    const cells = page.getByRole('row', { name: /Lớp A/ }).getByRole('cell')
    await expect(cells.nth(1)).toHaveText(shared.sportName)
    await expect(cells.nth(2)).toHaveText(shared.coachName)
    if (tab === 'classes') {
      await expect(headers.nth(8)).toHaveText('Điểm lớp')
      await expect(headers.nth(9)).toHaveText('Điểm HLV')
      await expect(cells.nth(8)).toHaveText('—')
      await expect(cells.nth(9)).toHaveText('4.5★')
    }
  }
})

test('room closure start and end stay in separate single-line columns in Vietnam time', async ({ page }) => {
  await mockManager(page)
  await page.route('**/api/rooms?*', route => route.fulfill({ json: { items: [], totalCount: 0 } }))
  await page.route('**/api/room-closures?*', route => route.fulfill({ json: {
    items: [{ id: 1, roomName: 'Yoga 01', roomId: 1, status: 'ACTIVE', closureType: 'MAINTENANCE',
      startsAt: '2026-12-26T13:00:00+07:00', endsAt: '2026-12-26T17:00:00+07:00' },
    { id: 2, roomName: 'Yoga 02', roomId: 2, status: 'ACTIVE', closureType: 'MAINTENANCE',
      startsAt: '2026-12-26T16:00:00Z', endsAt: '2026-12-26T18:00:00Z' }],
    totalCount: 2,
  } }))
  await page.goto('/manager/room-closures')
  await expect(page.getByRole('heading', { name: 'Khóa Phòng' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Khóa Phòng', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /Tạo lịch khóa phòng/i })).toBeVisible()
  // Below 2xl the closure type column is hidden, so start and end are the second and third visible cells.
  const cells = (name: RegExp) => page.getByRole('row', { name }).getByRole('cell')
  await expect(cells(/Yoga 01/).nth(1)).toHaveText('26/12/2026 13:00', { useInnerText: true })
  await expect(cells(/Yoga 01/).nth(2)).toHaveText('26/12/2026 17:00', { useInnerText: true })
  await expect(cells(/Yoga 01/).nth(1)).toHaveCSS('white-space', 'nowrap')
  await expect(cells(/Yoga 02/).nth(1)).toHaveText('26/12/2026 23:00', { useInnerText: true })
  await expect(cells(/Yoga 02/).nth(2)).toHaveText('27/12/2026 01:00', { useInnerText: true })
})

test('manager equipment uses units from the catalog', async ({ page }) => {
  await mockManager(page)
  await page.route('**/api/equipment-units', route => route.fulfill({ json: [{ id: 1, name: 'bộ' }, { id: 2, name: 'bó' }] }))
  const items: { id: number, name: string, category: string, unit: string }[] = []
  await page.route('**/api/rooms?*', route => route.fulfill({ json: { items: [], totalCount: 0 } }))
  await page.route('**/api/equipment?*', route => route.fulfill({ json: { items, totalCount: items.length } }))
  await page.route(/\/api\/equipment(?:\/1)?$/, route => {
    if (route.request().method() !== 'GET') items[0] = { ...route.request().postDataJSON(), id: 1 }
    return route.fulfill({ json: items[0] })
  })
  await page.goto('/manager/equipment')
  await page.getByRole('button', { name: 'Thêm thiết bị' }).click()
  const dialog = page.getByRole('dialog')
  const name = dialog.getByLabel(/Tên thiết bị/)
  const unit = dialog.getByRole('combobox', { name: /Đơn vị tính/ })
  const save = dialog.getByRole('button', { name: 'Lưu' })
  const category = dialog.getByTestId('equipment-category')
  await name.fill('Dây nhảy')
  await chooseOption(category, 'Dụng cụ bổ trợ')
  await chooseOption(unit, 'bộ')
  await save.click()
  await page.getByRole('button', { name: 'Sửa thiết bị Dây nhảy' }).click()
  await expect(name).toHaveValue('Dây nhảy')
  await expect(category).toHaveText('Dụng cụ bổ trợ')
  await expect(unit).toHaveText('bộ')
  await name.fill('Dây tập dài')
  await chooseOption(unit, 'bó')
  await save.click()
  await page.getByRole('button', { name: 'Sửa thiết bị Dây tập dài' }).click()
  await expect(name).toHaveValue('Dây tập dài')
  await expect(unit).toHaveText('bó')
})

test('manager equipment lists group and unit as columns and room allocations in the detail dialog', async ({ page }) => {
  await mockManager(page)
  const items = [
    { id: 1, name: 'Thảm tập', category: 'TRAINING_ACCESSORY', unit: 'tấm' },
    { id: 2, name: 'Bóng tập', category: 'TRAINING_ACCESSORY', unit: 'quả' },
  ]
  const rooms = ['Yoga 01', 'Studio 02'].map((name, index) => ({
    id: index + 1, name, equipments: [{ equipmentId: 1, totalQty: 5 + index, brokenQty: 1 }],
  }))
  await page.route('**/api/equipment?*', route => route.fulfill({ json: { items, totalCount: items.length } }))
  await page.route('**/api/rooms?*', route => route.fulfill({ json: { items: rooms, totalCount: rooms.length } }))
  await page.goto('/manager/equipment')
  const table = page.getByRole('region', { name: 'Danh mục thiết bị' })
  for (const header of ['Nhóm', 'Đơn vị', 'Đã lắp', 'Hư hỏng']) {
    await expect(table.getByRole('columnheader', { name: header })).toBeVisible()
  }
  const row = table.getByRole('row', { name: /Thảm tập/ })
  await expect(row.getByRole('cell', { name: 'tấm', exact: true })).toBeVisible()
  await expect(row.getByText('Yoga 01', { exact: false })).toBeHidden()
  await row.getByRole('button', { name: 'Chi tiết thiết bị Thảm tập' }).click()
  const dialog = page.getByRole('dialog', { name: 'Thảm tập' })
  await expect(dialog.getByText('Yoga 01')).toBeVisible()
  await expect(dialog.getByText('4/5 hoạt động')).toBeVisible()
  await expect(dialog.getByText('5/6 hoạt động')).toBeVisible()
  await dialog.getByRole('button', { name: 'Đóng', exact: true }).click()
  await table.getByRole('row', { name: /Bóng tập/ }).getByRole('button', { name: 'Chi tiết thiết bị Bóng tập' }).click()
  await expect(page.getByRole('dialog', { name: 'Bóng tập' }).getByText('Thiết bị chưa được lắp ở phòng nào.')).toBeVisible()
})

test('manager room types come from the catalog', async ({ page }) => {
  await mockManager(page)
  const sport = { id: 1, name: 'Yoga', status: 'ACTIVE' }
  await page.route('**/api/room-types', route => route.fulfill({ json: [{ id: 1, name: 'Phòng Pilates' }, { id: 2, name: 'Phòng Yoga' }] }))
  const rooms: { id: number, roomType: string }[] = []
  await page.route('**/api/equipment?*', route => route.fulfill({ json: { items: [], totalCount: 0 } }))
  await page.route('**/api/sports?*', route => route.fulfill({ json: { items: [sport], totalCount: 1 } }))
  await page.route('**/api/rooms?*', route => route.fulfill({ json: { items: rooms, totalCount: rooms.length } }))
  await page.route(/\/api\/rooms(?:\/1)?$/, route => {
    if (route.request().method() !== 'GET') {
      rooms[0] = { ...route.request().postDataJSON(), id: 1, status: 'ACTIVE', sports: [sport], equipments: [], closures: [] }
    }
    return route.fulfill({ json: rooms[0] })
  })
  await page.goto('/manager/rooms')
  await page.getByRole('button', { name: 'Thêm phòng mới' }).click()
  const dialog = page.getByRole('dialog')
  const type = dialog.getByRole('combobox', { name: /Loại phòng/ })
  await dialog.getByPlaceholder('Yoga 01').fill('Studio 01')
  await dialog.getByPlaceholder('Ví dụ 30').fill('20')
  await dialog.getByText('Yoga', { exact: true }).click()
  await chooseOption(type, 'Phòng Pilates')
  await dialog.getByText('Tạo phòng', { exact: true }).click()
  await expect(dialog.getByText('Phòng Pilates', { exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Đóng hộp thoại' }).click()
  await page.getByRole('button', { name: 'Lưới' }).click()
  const roomCard = page.getByRole('list', { name: 'Danh sách phòng' }).getByRole('listitem').filter({ hasText: 'Studio 01' })
  // Sports, capacity and equipment counts live in the detail dialog, not on the card.
  await expect(roomCard.getByText('Yoga', { exact: true })).toHaveCount(0)
  await expect(roomCard).not.toContainText('Sức chứa')
  await expect(roomCard).not.toContainText('thiết bị')
  await expect(roomCard.getByRole('button', { name: 'Chi tiết phòng Studio 01' })).toBeVisible()
  const edit = page.getByRole('button', { name: 'Sửa phòng Studio 01' })
  await edit.click()
  await expect(type).toHaveText('Phòng Pilates')
  await type.click()
  await page.getByRole('option', { name: 'Phòng Yoga' }).click()
  await expect(dialog.getByPlaceholder('Nhập loại phòng')).toHaveCount(0)
  await dialog.getByText('Lưu', { exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(rooms[0].roomType).toBe('Phòng Yoga')
  await edit.click()
  await expect(type).toHaveText('Phòng Yoga')
})

test('manager edits the selected coach profile from staff management', async ({ page }) => {
  await mockManager(page)
  const coach = { id: 42, fullName: 'Nguyễn Minh An', email: 'coach@example.test', roleCode: 'COACH', status: 'ACTIVE' }
  const reception = { ...coach, id: 7, fullName: 'Lê Lan', roleCode: 'RECEPTIONIST' }
  let profile = { userId: coach.id, fullName: coach.fullName, bio: 'Yoga', yearsExperience: 4,
    specialties: 'Yoga', avatarUrl: null, certifications: ['Yoga 200'] }
  await page.route('**/api/staff?*', route => route.fulfill({ json: {
    items: [reception, coach], totalCount: 2, page: 1, pageSize: 5,
  } }))
  await page.route('**/api/coaches/42/profile', route => {
    if (route.request().method() === 'PUT') profile = { ...profile, ...route.request().postDataJSON() }
    return route.fulfill({ json: profile })
  })
  await page.route('**/api/coaches/42/reviews/summary', route => route.fulfill({ json: {
    reviewCount: 4, meetsMinReviews: true, avgCoachRating: 4.5, anonymousComments: [],
  } }))
  await page.goto('/manager/staff')
  const open = page.getByRole('button', { name: /Hồ sơ HLV/ })
  await expect(open).toHaveCount(1)
  await open.click()
  const dialog = page.getByRole('dialog', { name: 'Hồ sơ HLV' })
  await expect(dialog.getByText(coach.fullName)).toBeVisible()
  await expect(dialog.getByTestId('coach-rating')).toContainText('4,5 / 5,0')
  await dialog.getByRole('button', { name: 'Sửa hồ sơ' }).click()
  await dialog.getByLabel('Giới thiệu ngắn').fill('HLV Yoga nâng cao')
  await dialog.getByRole('button', { name: 'Lưu hồ sơ công khai' }).click()
  await expect(page.getByText('Đã cập nhật hồ sơ Huấn luyện viên')).toBeVisible()
  await expect(dialog.getByText('HLV Yoga nâng cao')).toBeVisible()
  await dialog.getByRole('button', { name: 'Đóng hộp thoại' }).click()
  await open.click()
  await expect(dialog.getByText('HLV Yoga nâng cao')).toBeVisible()
})

test('manager staff directory omits specialty and assignment columns', async ({ page }) => {
  await mockManager(page)
  await page.route('**/api/staff?*', route => route.fulfill({ json: {
    items: [{ id: 2, fullName: 'Nguyễn Minh An', email: 'coach@example.test', roleCode: 'COACH',
      status: 'ACTIVE', specialty: 'Yoga', assignment: '1 lớp đang phụ trách' }],
    totalCount: 1, page: 1, pageSize: 5,
  } }))
  await page.goto('/manager/staff')
  const table = page.getByRole('region', { name: 'Danh sách nhân sự' })
  await expect(table.getByRole('columnheader')).toHaveText([
    'Họ và tên', 'Email', 'Số điện thoại', 'Vai trò', 'Trạng thái', 'Thao tác',
  ])
  await expect(table.getByRole('row', { name: /Nguyễn Minh An/ }).getByRole('cell')).toHaveCount(6)
})

test('manager member directory separates expiry and omits PAR-Q+ status', async ({ page }) => {
  await mockManager(page)
  await page.route('**/api/classes?*', route => route.fulfill({ json: { items: [], totalCount: 0 } }))
  const items = [1, 2].map(id => ({
    id, fullName: `Hội viên ${id}`, email: `member${id}@example.test`, memberCode: `M00000${id}`,
    membershipStatus: id === 1 ? 'ACTIVE' : null, membershipEndDate: id === 1 ? '2027-03-06' : null,
    hasDeclaration: id === 1, activeClassCount: 0, status: 'ACTIVE',
  }))
  await page.route('**/api/members?*', route => route.fulfill({ json: { items, totalCount: 2, page: 1, pageSize: 5 } }))
  await page.goto('/manager/members')
  const table = page.getByRole('region', { name: 'Danh sách thành viên' })
  // The member code column gives way below 2xl (1536px) so the table fits without scrolling.
  await expect(table.getByRole('columnheader')).toHaveText([
    'Họ và tên', 'Email', 'Gói thành viên', 'Ngày hết hạn', 'Trạng thái', 'Thao tác',
  ])
  await page.setViewportSize({ width: 1600, height: 900 })
  await expect(table.getByRole('columnheader')).toHaveText([
    'Họ và tên', 'Mã HV', 'Email', 'Gói thành viên', 'Ngày hết hạn', 'Trạng thái', 'Thao tác',
  ])
  await expect(page.getByTestId('member-1').getByRole('cell', { name: 'Đang sử dụng', exact: true })).toBeVisible()
  await expect(page.getByTestId('member-1').getByRole('cell', { name: '06/03/2027', exact: true })).toBeVisible()
  await expect(page.getByTestId('member-2').getByRole('cell', { name: '—', exact: true })).toBeVisible()
  await expect(table.getByText(/Đã khai báo|Chưa khai báo/)).toHaveCount(0)
})

test('dashboard keeps net revenue consistent across ranges and refund-only days', async ({ page }) => {
  await mockManager(page)
  await page.route('**/api/reports/dashboard', route => route.fulfill({ json: {
    revenueThisMonth: 999999, revenueToday: 0, activeMemberships: 0, classOccupancy: [],
    activeClasses: 0, averageOccupancyRate: 0, attendanceRateLast30Days: 0,
  } }))
  await page.route('**/api/reports/revenue?*', route => {
    const params = new URL(route.request().url()).searchParams
    const days = 1 + (Date.parse(params.get('toDate')!) - Date.parse(params.get('fromDate')!)) / 86400000
    const gross = days === 7 ? 0 : days === 14 ? 5000000 : 17360000
    const net = gross - 3250000
    const plans = days === 30 ? 7190000 : 0
    return route.fulfill({ json: {
      grossAmount: gross, refundedAmount: 3250000, netAmount: net,
      byMethod: [{ key: 'CASH', amount: gross }], cashByCollector: [],
      netByOrderType: [{ key: 'MEMBERSHIP', amount: plans }, { key: 'CLASS', amount: net - plans }],
      netByMethod: [{ key: 'CASH', amount: net }],
      periods: [{ date: params.get('toDate'), grossAmount: gross, refundedAmount: 3250000, netAmount: net }],
    } })
  })
  await page.goto('/manager')
  for (const [days, total] of [[30, '14.110.000 ₫'], [14, '1.750.000 ₫'], [7, '-3.250.000 ₫']] as const) {
    await page.getByRole('button', { name: days + ' ngày', exact: true }).click()
    await expect(page.getByRole('button', { name: /Doanh thu thuần/ })).toContainText(total)
    for (const heading of ['Doanh thu thuần theo ngày', 'Nguồn doanh thu thuần']) {
      const section = page.locator('section').filter({ has: page.getByRole('heading', { name: heading }) }).last()
      await expect(section.getByText(total, { exact: true }).first()).toBeVisible()
    }
    if (days === 30) await expect(page.getByText('6.920.000 ₫', { exact: true })).toBeVisible()
    if (days === 7) {
      const sources = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Nguồn doanh thu thuần' }) }).last()
      await expect(sources.getByText('-3.250.000 ₫', { exact: true })).toHaveCount(3)
    }
  }
  await page.getByRole('button', { name: /Doanh thu thuần/ }).click()
  await expect(page).toHaveURL(/range=7d/)
  const start = await datePickerTrigger(page, 'Từ ngày').inputValue()
  const end = await datePickerTrigger(page, 'Đến ngày').inputValue()
  const parse = (value: string) => Date.parse(value.split('/').reverse().join('-'))
  expect(parse(end) - parse(start)).toBe(6 * 86400000)
})

test('manager opens occupancy, attendance and revenue cards', async ({ page }) => {
  await mockManager(page)
  const classOccupancy = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1, name: `Lớp mẫu ${i + 1}`, status: i ? 'OPEN' : 'ONGOING', enrolledCount: i === 4 ? 0 : i + 1, capacity: 10,
  }))
  await page.route('**/api/reports/dashboard', route => route.fulfill({ json: {
    classOccupancy, activeClasses: 12, averageOccupancyRate: 0.35, activeMemberships: 0,
    revenueThisMonth: 500000, attendanceRateLast30Days: 1, ordersNeedingReview: 0,
  } }))
  await page.goto('/manager')
  const preview = page.getByRole('region', { name: 'Sĩ số từng lớp' })
  await expect(preview.getByRole('button', { name: /Lớp mẫu/ })).toHaveCount(5)
  expect(await preview.locator('ul').evaluate((node) => node.scrollHeight)).toBe(
    await preview.locator('ul').evaluate((node) => node.clientHeight),
  )
  await expect(page.getByRole('button', { name: /làm mới|tải lại/i })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Cần xử lý', exact: true })).toHaveCount(0)
  await expect(preview.getByRole('button', { name: /Lớp mẫu 5/ })).toContainText('0 / 10')
  await page.getByRole('button', { name: '7 ngày', exact: true }).click()
  await expect(preview.getByRole('button', { name: /Lớp mẫu 5/ })).toContainText('0 / 10')
  await preview.getByRole('button', { name: 'Xem tất cả' }).click()
  await expect(page.getByRole('heading', { name: 'Sĩ số các lớp đang mở' })).toBeVisible()
  const occupancyUrl = page.url()
  await page.getByRole('button', { name: 'Về tổng quan' }).click()
  await page.getByRole('button', { name: /Sĩ số các lớp/ }).click()
  await expect(page).toHaveURL(occupancyUrl)
  await expect(page.getByRole('button', { name: /Lớp mẫu/ })).toHaveCount(10)
  await expect(page.getByRole('row', { name: /Lớp mẫu 1 / })).toContainText('1 / 10')
  await expect(page.getByText('Đang diễn ra', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Trang sau' }).click()
  await expect(page.getByRole('cell', { name: '12 / 10 · 120%' })).toBeVisible()
  await page.getByRole('button', { name: 'Về tổng quan' }).click()
  await page.getByRole('button', { name: /Điểm danh \(30 ngày\)/ }).click()
  await expect(page.getByRole('tab', { name: 'Điểm danh' })).toHaveAttribute('aria-selected', 'true')
  const date = async (label: string) => {
    const [d, m, y] = (await datePickerTrigger(page, label).inputValue()).split('/').map(Number)
    return Date.UTC(y, m - 1, d)
  }
  expect(await date('Đến ngày') - await date('Từ ngày')).toBe(29 * 86400000)
  await page.goBack()
  await page.getByRole('button', { name: /Doanh thu thuần/ }).click()
  await expect(page.getByRole('tab', { name: 'Doanh thu' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('button', { name: /làm mới|tải lại/i })).toHaveCount(0)
  expect(await date('Đến ngày') - await date('Từ ngày')).toBe(29 * 86400000)
})

test('manager opens paginated active memberships from the dashboard', async ({ page }) => {
  await mockManager(page)
  await page.route('**/api/reports/dashboard', route => route.fulfill({ json: {
    activeMemberships: 6, newMembersThisMonth: 2, membershipsPurchasedThisMonth: 8, activeClasses: 2, averageOccupancyRate: 0.4,
    revenueThisMonth: 100000, revenueToday: 20000, attendanceRateLast30Days: 1, ordersNeedingReview: 0,
  } }))
  await page.route('**/api/reports/active-memberships?*', route => {
    const current = Number(new URL(route.request().url()).searchParams.get('page'))
    const items = Array.from({ length: 6 }, (_, index) => ({
      id: index + 1, memberName: `Học viên ${index + 1}`, memberCode: `M00000${index + 1}`,
      planName: 'Gói 1 tháng', startDate: '2026-12-01', endDate: '2026-12-30',
    })).slice((current - 1) * 5, current * 5)
    return route.fulfill({ json: { items, page: current, pageSize: 5, totalCount: 6 } })
  })
  await page.goto('/manager')
  const card = page.getByRole('button', { name: /Gói đang hoạt động/i })
  await page.route('**/api/reports/purchased-memberships?*', route => {
    const current = Number(new URL(route.request().url()).searchParams.get('page'))
    const items = Array.from({ length: 8 }, (_, index) => ({
      id: index + 1, memberName: `Người mua ${index + 1}`, memberCode: `M00000${index + 1}`,
      planName: 'Gói nối tiếp', purchasedOn: '2026-12-15', status: 'PENDING_START',
      startDate: '2027-01-01', endDate: '2027-01-30',
    })).slice((current - 1) * 5, current * 5)
    return route.fulfill({ json: { items, page: current, pageSize: 5, totalCount: 8 } })
  })
  await page.getByRole('button', { name: '+8 gói mới tháng này' }).click()
  await expect(page).toHaveURL(/view=purchased-memberships/)
  await expect(page.getByText('Gói nối tiếp')).toHaveCount(5)
  await expect(page.getByText('15/12/2026', { exact: true })).toHaveCount(5)
  await page.getByRole('button', { name: 'Trang sau' }).click()
  await expect(page.getByText('Người mua 8')).toBeVisible()
  await expect(page.getByText('Gói nối tiếp')).toHaveCount(3)
  await page.goBack()
  await expect(card).toBeVisible()
  await expect(page.getByRole('button', { name: /Doanh thu thuần/ })).toContainText('Doanh thu hôm nay: 20.000 ₫')
  await expect(page.getByText(/Lượt vào hôm nay:|Lớp ít học viên:|Chờ xử lý:/)).toHaveCount(0)
  await card.click()
  await expect(page.getByText('Gói 1 tháng')).toHaveCount(5)
  await page.getByRole('button', { name: 'Trang sau' }).click()
  await expect(page.getByText('Học viên 6')).toBeVisible()
  await expect(page.getByText('Gói 1 tháng')).toHaveCount(1)
  await page.reload()
  await expect(page.getByText('Gói 1 tháng')).toHaveCount(5)
  await page.getByRole('button', { name: 'Về tổng quan' }).click()
  await expect(card).toBeVisible()
})

for (const count of [5, 7]) {
  test(`membership history always shows the page controls with ${count} records`, async ({ page }) => {
    await loginCached(page, SEEDED_ACCOUNTS.member)
    const history = Array.from({ length: count }, (_, i) => ({
      id: i + 1, planId: 1, planName: `Gói thử ${i + 1}`, durationDays: 30,
      startDate: '2026-01-01', endDate: '2026-01-30', price: 20000, status: 'EXPIRED',
    }))
    await page.route('**/api/memberships/me', route => route.fulfill({ json: {
      maxRemainingDays: 180, activeMembership: null, queuedMemberships: [], history,
    } }))
    await page.goto('/member/memberships')
    const section = page.getByRole('region', { name: 'Lịch sử gói' })
    const rows = section.getByText(/^Gói thử /)
    const next = section.getByRole('button', { name: 'Trang sau' })
    const prev = section.getByRole('button', { name: 'Trang trước' })
    await expect(rows).toHaveCount(5)
    if (count === 5) {
      await expect(section.getByText('Hiển thị 1–5 / 5')).toBeVisible()
      await expect(section.getByLabel('Đến trang')).toHaveValue('1')
      await expect(prev).toBeDisabled()
      await expect(next).toBeDisabled()
    } else {
      await expect(section.getByText(`Hiển thị 1–5 / ${count}`)).toBeVisible()
      await expect(prev).toBeDisabled()
      await next.click()
      await expect(rows).toHaveText(['Gói thử 6', 'Gói thử 7'])
      await expect(next).toBeDisabled()
      await prev.click()
      await expect(rows).toHaveCount(5)
    }
  })
}

test('seven transactions split into five and two on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await loginCached(page, SEEDED_ACCOUNTS.member)
  const transactions = Array.from({ length: 7 }, (_, index) => ({
    orderId: index + 1, orderCode: `TEST-${index + 1}`, orderCreatedAt: '2026-12-12T10:00:00Z',
    method: 'VIETQR', status: 'CANCELLED', amount: 20000, paidAt: null, qrCreatedAt: null,
    transactionCode: null, providerTxnId: null,
  }))
  await page.route('**/api/transactions?*', async (route) => {
    const query = new URL(route.request().url()).searchParams
    const current = Number(query.get('page'))
    const pageSize = Number(query.get('pageSize'))
    const items = transactions.slice((current - 1) * pageSize, current * pageSize)
    await route.fulfill({ json: { page: current, pageSize, totalCount: transactions.length, items } })
  })
  await page.goto('/member/transactions')
  const rows = page.getByRole('rowheader')
  const next = page.getByRole('button', { name: 'Trang sau' })
  const previous = page.getByRole('button', { name: 'Trang trước' })
  await expect(rows).toHaveText(['TEST-1', 'TEST-2', 'TEST-3', 'TEST-4', 'TEST-5'])
  await expect(page.getByText('Hiển thị 1–5 / 7')).toBeVisible()
  await expect(previous).toBeDisabled()
  await next.click()
  await expect(rows).toHaveText(['TEST-6', 'TEST-7'])
  await expect(page.getByText('Hiển thị 6–7 / 7')).toBeVisible()
  await expect(next).toBeDisabled()
  await previous.click()
  await expect(rows).toHaveCount(5)
})

test('receipt filters use the available width and accept typed and calendar dates', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 })
  await loginCached(page, SEEDED_ACCOUNTS.member)
  await page.goto('/member/receipts')
  const search = page.getByPlaceholder(/Tìm mã biên nhận/)
  await expect(search).toBeVisible()
  expect((await search.boundingBox())!.width).toBeGreaterThan(500)
  const from = datePickerTrigger(page, 'Từ ngày')
  const to = datePickerTrigger(page, 'Đến ngày')
  await from.pressSequentially('01122026')
  await expect(from).toHaveValue('01/12/2026')
  const filtered = page.waitForRequest(request => {
    const url = new URL(request.url())
    return url.pathname === '/api/invoices' && url.searchParams.get('fromDate') === '2026-12-01'
      && url.searchParams.get('toDate') === '2026-12-15'
  })
  await pickDate(to, '2026-12-15')
  await filtered
  await page.setViewportSize({ width: 390, height: 844 })
  for (const field of [search, from, to]) {
    await expect(field).toBeVisible()
    const rect = (await field.boundingBox())!
    expect(rect.x + rect.width).toBeLessThanOrEqual(390)
    expect(rect.width).toBeGreaterThan(76)
  }
  await clearDate(from)
})

test('member receipt search includes records beyond the first page', async ({ page }) => {
  await loginCached(page, SEEDED_ACCOUNTS.member)
  const receipts = Array.from({ length: 7 }, (_, index) => ({
    id: index + 1, orderId: index + 1, orderCode: `DH-TEST-${index + 1}`, receiptNo: `BN-TEST-${index + 1}`, payerName: 'Demo',
    content: 'Yoga', amount: 20000, method: 'CASH', kind: 'ORIGINAL', issuedAt: '2026-12-12T10:00:00Z',
  }))
  await page.route(/\/api\/invoices(\?|$)/, route => {
    const query = new URL(route.request().url()).searchParams
    const current = Number(query.get('page'))
    const pageSize = Number(query.get('pageSize'))
    const items = receipts.slice((current - 1) * pageSize, current * pageSize)
    return route.fulfill({ json: { items, page: current, pageSize, totalCount: receipts.length } })
  })
  await page.route(/\/api\/invoices\/\d+$/, route =>
    route.fulfill({ json: receipts[Number(route.request().url().split('/').pop()) - 1] }))
  await page.goto('/member/receipts')
  await expect(page.getByText('Hiển thị 1–5 / 7')).toBeVisible()
  await page.getByPlaceholder(/Tìm mã biên nhận/).fill('BN-TEST-7')
  await expect(page.getByText('#BN-TEST-7', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('#BN-TEST-1', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Trang sau' })).toBeDisabled()
  await expect(page.getByLabel('Đến trang')).toHaveValue('1')
  await page.getByPlaceholder(/Tìm mã biên nhận/).fill('DH-TEST-6')
  await expect(page.getByText('#BN-TEST-6', { exact: true }).first()).toBeVisible()
})

test('opening hours keep all seven days visible and reject invalid drafts before confirmation', async ({ page }) => {
  await mockManager(page)
  const hours = Array.from({ length: 7 }, (_, i) => ({ day: i + 1, open: '06:00', close: '21:00', closed: false }))
  await page.route('**/api/system-settings', route => route.fulfill({ json: [
    { key: 'center.opening_hours', value: JSON.stringify(hours), group: 'CENTER' },
  ] }))
  await page.goto('/manager/settings')
  await page.getByRole('button', { name: 'Chỉnh sửa giờ mở cửa' }).click()
  const rows = page.locator('tbody tr')
  const first = page.getByRole('textbox', { name: /^Giờ mở / }).first()
  const last = page.getByRole('textbox', { name: /^Giờ mở / }).last()
  const save = page.getByRole('button', { name: 'Lưu giờ mở cửa' })
  await expect(rows).toHaveCount(7)
  await expect(first).toHaveValue('06:00')
  await last.fill('24:00')
  await save.click()
  await expect(page.getByText(/Giờ mở \/ đóng phải đúng định dạng/)).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(last).toHaveValue('24:00')
  await last.fill('7:5')
  await save.click()
  await expect(page.getByRole('dialog')).toContainText('07:05')
})

test('a twelve-session class shows ten and then two sessions', async ({ page }) => {
  await mockManager(page)
  const sessions = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1, seqNo: i + 1, sessionType: 'REGULAR', status: 'SCHEDULED',
    startsAt: new Date(Date.UTC(2026, 11, 16 + i, 1)).toISOString(),
    endsAt: new Date(Date.UTC(2026, 11, 16 + i, 2)).toISOString(),
    coachName: 'An', roomName: 'A', isSubstitute: false,
  }))
  await page.route('**/api/classes/1', route => route.fulfill({ json: {
    id: 1, name: 'Bơi ếch cơ bản', status: 'OPEN', sessions, roster: [],
    maxStudents: 15, enrolledCount: 0, coachName: 'An', roomName: 'A', price: 0,
    startDate: '2026-12-16', endDate: '2026-12-27', daysOfWeek: [1, 3, 5],
    startTime: '08:00', endTime: '09:00',
  } }))
  await page.goto('/manager/classes/1')
  const rows = page.locator('tbody tr')
  const next = page.getByRole('button', { name: 'Trang sau' })
  for (const first of [1, 11]) {
    if (first !== 1) await next.click()
    await expect(rows).toHaveCount(first === 11 ? 2 : 10)
    await expect(rows.first()).toHaveAttribute('data-testid', `class-session-${first}`)
  }
  await expect(next).toBeDisabled()
  await page.reload()
  await findOnTablePage(page, page.getByTestId('class-session-12'))
})

test('orders and receipts have independent pages and reset on filter changes', async ({ page }) => {
  await mockManager(page)
  await page.route(/\/api\/(orders|invoices)\?/, route => {
    const url = new URL(route.request().url())
    const current = Number(url.searchParams.get('page'))
    const pageSize = Number(url.searchParams.get('pageSize'))
    const items = Array.from({ length: 7 }, (_, i) => ({
      id: i + 1, orderId: i + 1, orderCode: `DH${i + 1}`, receiptNo: `BN${i + 1}`,
      payerName: 'Demo', memberId: 9, memberName: 'Demo', memberCode: 'M09',
      orderType: 'CLASS', status: 'PAID', kind: 'ORIGINAL', method: 'CASH', amount: 20000,
      issuedAt: '2026-12-01T10:00:00Z', createdAt: '2026-12-01T10:00:00Z',
    })).slice((current - 1) * pageSize, current * pageSize)
    return route.fulfill({ json: { items, page: current, pageSize, totalCount: 7 } })
  })
  await page.goto('/reception/orders')
  const rows = page.locator('tbody tr')
  await expect(rows).toHaveCount(5)
  await page.getByRole('button', { name: 'Trang sau' }).click()
  await expect(rows).toHaveCount(2)
  await expect(rows.first()).toContainText('DH6')
  await page.getByRole('tab', { name: /Biên nhận/ }).click()
  await expect(rows).toHaveCount(5)
  await page.getByRole('button', { name: 'Trang sau' }).click()
  await expect(rows).toHaveCount(2)
  await expect(rows.first()).toContainText('BN6')
  await page.getByRole('tab', { name: /Đơn hàng/ }).click()
  await expect(rows.first()).toContainText('DH6')
  await page.getByRole('button', { name: 'Hôm nay', exact: true }).click()
  await expect(rows).toHaveCount(5)
})

test('support queue gates accept, reply, and done actions by ticket step', async ({ page }) => {
  await mockManager(page, ['ticket.handle'])
  const tickets = [
    {
      id: 101,
      ownerId: 10,
      ownerName: 'Nguyễn Văn An',
      category: 'PAYMENT',
      title: 'Phiếu mới chưa tiếp nhận',
      content: 'Cần kiểm tra đơn.',
      status: 'NEW',
      createdAt: '2026-12-17T02:00:00Z',
      updatedAt: '2026-12-17T02:00:00Z',
      replies: [],
    },
    {
      id: 102,
      ownerId: 10,
      ownerName: 'Nguyễn Văn An',
      category: 'CLASS',
      title: 'Phiếu đang xử lý chưa có phản hồi',
      content: 'Cần đổi lịch.',
      status: 'IN_PROGRESS',
      createdAt: '2026-12-17T02:05:00Z',
      updatedAt: '2026-12-17T02:05:00Z',
      replies: [],
    },
    {
      id: 103,
      ownerId: 10,
      ownerName: 'Nguyễn Văn An',
      category: 'OTHER',
      title: 'Phiếu đang xử lý đã có phản hồi',
      content: 'Hỏi thêm thông tin.',
      status: 'IN_PROGRESS',
      createdAt: '2026-12-17T02:10:00Z',
      updatedAt: '2026-12-17T02:10:00Z',
      replies: [
        {
          id: 501,
          ticketId: 103,
          authorId: 2,
          authorName: 'Lê Thị Lan',
          content: 'Đã kiểm tra và hướng dẫn.',
          createdAt: '2026-12-17T02:15:00Z',
        },
      ],
    },
    {
      id: 104,
      ownerId: 10,
      ownerName: 'Nguyễn Văn An',
      category: 'FACILITY',
      title: 'Phiếu đã hoàn tất',
      content: 'Đã sửa xong.',
      status: 'DONE',
      createdAt: '2026-12-17T02:20:00Z',
      updatedAt: '2026-12-17T02:25:00Z',
      replies: [
        {
          id: 502,
          ticketId: 104,
          authorId: 2,
          authorName: 'Lê Thị Lan',
          content: 'Hoàn tất xử lý.',
          createdAt: '2026-12-17T02:24:00Z',
        },
      ],
    },
  ]
  await page.route('**/api/support-tickets?*', route =>
    route.fulfill({ json: { items: tickets, page: 1, pageSize: 5, totalCount: tickets.length } }),
  )
  await page.route(/\/api\/support-tickets\/\d+$/, route => {
    const id = Number(route.request().url().split('/').pop())
    const found = tickets.find(ticket => ticket.id === id)
    return route.fulfill({ json: found })
  })

  await page.goto('/manager/support')

  // Step 1: NEW -> only Tiếp nhận xử lý
  await page.getByRole('button', { name: /Phiếu mới chưa tiếp nhận/ }).click()
  await expect(page.getByRole('button', { name: 'Tiếp nhận xử lý' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Gửi phản hồi' })).toHaveCount(0)
  await expect(page.locator('#reply-ticket-101')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Đánh dấu đã xong' })).toHaveCount(0)

  // Step 2: IN_PROGRESS with 0 replies -> reply form visible, Đánh dấu đã xong hidden
  await page.getByRole('button', { name: /Phiếu đang xử lý chưa có phản hồi/ }).click()
  await expect(page.getByRole('button', { name: 'Tiếp nhận xử lý' })).toHaveCount(0)
  await expect(page.locator('#reply-ticket-102')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Gửi phản hồi' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Đánh dấu đã xong' })).toHaveCount(0)

  // Step 3: IN_PROGRESS with >= 1 reply -> reply form and Đánh dấu đã xong visible
  await page.getByRole('button', { name: /Phiếu đang xử lý đã có phản hồi/ }).click()
  await expect(page.getByRole('button', { name: 'Tiếp nhận xử lý' })).toHaveCount(0)
  await expect(page.locator('#reply-ticket-103')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Gửi phản hồi' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Đánh dấu đã xong' })).toBeVisible()

  // Step 4: DONE -> locked
  await page.getByRole('button', { name: /Phiếu đã hoàn tất/ }).click()
  await expect(page.getByTestId('ticket-done-lock')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tiếp nhận xử lý' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Gửi phản hồi' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Đánh dấu đã xong' })).toHaveCount(0)
})

test('Manager catalog searches and sorts every record, filters on the server and pages locally', async ({ page }, testInfo) => {
  await mockManager(page)
  const sports = Array.from({ length: 26 }, (_, i) => ({
    id: i + 1, name: `Môn mẫu ${String(i + 1).padStart(2, '0')}`, courseCount: 0,
    status: i > 20 ? 'INACTIVE' : 'ACTIVE',
    description: 'Mô tả đầy đủ của môn học. Nội dung này có thể đọc trong hộp thoại chi tiết.',
  }))
  let available = sports
  await page.route('**/api/sports?*', (route) => {
    const query = new URL(route.request().url()).searchParams
    const current = Number(query.get('page'))
    const pageSize = Number(query.get('pageSize'))
    const matching = available.filter((sport) =>
      sport.name.includes(query.get('search') ?? '') && (!query.get('status') || sport.status === query.get('status')),
    )
    return route.fulfill({ json: {
      items: matching.slice((current - 1) * pageSize, current * pageSize), page: current, pageSize, totalCount: matching.length,
    } })
  })

  const table = page.getByRole('region', { name: 'Danh sách môn học' })
  const rows = table.locator('tbody tr')
  await page.goto('/manager/sports')
  await expect(rows).toHaveCount(10)
  await page.getByRole('button', { name: 'Trang sau' }).click()
  await expect(rows.first()).toContainText('Môn mẫu 11')
  await expect(page.getByLabel('Số dòng mỗi trang')).toHaveCount(0)
  const jump = page.getByRole('textbox', { name: 'Đến trang' })
  await jump.fill('3')
  await jump.press('Enter')
  await expect(rows).toHaveCount(6)
  await expect(rows.first()).toContainText('Môn mẫu 21')
  await jump.fill('99')
  await jump.press('Enter')
  await expect(jump).toHaveValue('3')
  await jump.fill('1')
  await jump.press('Enter')
  await expect(rows).toHaveCount(10)
  await expect(rows.first()).toContainText('Môn mẫu 01')

  await page.getByRole('searchbox', { name: 'Tìm môn học' }).fill('mau 24')
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText('Môn mẫu 24')
  await page.getByRole('group', { name: 'Trạng thái môn học' }).getByRole('button', { name: 'Đang sử dụng' }).click()
  await expect(table.getByText('Không có môn học phù hợp với bộ lọc.')).toBeVisible()
  await table.getByRole('button', { name: 'Xóa bộ lọc' }).click()
  await expect(rows).toHaveCount(10)

  await sortBy(page, 'Môn học', 'desc')
  await expect(rows.first()).toContainText('Môn mẫu 26')
  await page.getByRole('button', { name: 'Trang sau' }).click()
  await expect(rows.first()).toContainText('Môn mẫu 16')
  await page.getByRole('button', { name: 'Xóa bộ lọc' }).click()
  await expect(rows.first()).toContainText('Môn mẫu 01')

  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await expect(rows).toHaveCount(10)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await expect.poll(() => table.evaluate((region) => region.scrollWidth - region.clientWidth)).toBe(0)
    await page.getByRole('button', { name: 'Chi tiết môn Môn mẫu 01' }).click()
    const dialog = page.getByRole('dialog', { name: 'Môn mẫu 01' })
    await expect(dialog.getByText(sports[0].description)).toBeVisible()
    if (width === 390 || width === 1440) await page.screenshot({ path: testInfo.outputPath(`manager-sports-${width}.png`) })
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  }
})

test('Coach class search keeps the server coach scope, searches locally and works at four widths', async ({ page }, testInfo) => {
  const account = SEEDED_ACCOUNTS.coach
  const user = { id: 3, fullName: 'Huấn luyện viên mẫu', email: account.email, roleCode: 'COACH', permissions: ['attendance.own'] }
  await page.route((url) => url.pathname.startsWith('/api/'), (route) => route.abort())
  await page.route('**/api/auth/login', (route) => route.fulfill({ json: {
    user, accessToken: 'test-session', expiresAt: new Date(Date.now() + 3600000).toISOString(),
  } }))
  await page.route('**/api/auth/me', (route) => route.fulfill({ json: user }))
  await page.route('**/api/classes?*', (route) => {
    const query = new URL(route.request().url()).searchParams
    const items = [{
      id: 12, name: 'Bơi ếch cơ bản', sportName: 'Bơi', courseName: 'Bơi cơ bản', roomName: 'Hồ bơi A',
      coachId: 3, daysOfWeek: [1, 3], startTime: '07:00', endTime: '08:00', startDate: '2026-12-17',
      endDate: '2027-01-17', status: 'OPEN',
    }, {
      id: 13, name: 'Yoga sáng', sportName: 'Yoga', courseName: 'Yoga cơ bản', roomName: 'Phòng Yoga',
      coachId: 3, daysOfWeek: [2], startTime: '06:00', endTime: '07:00', startDate: '2026-12-18',
      endDate: '2027-01-18', status: 'OPEN',
    }]
    expect(query.get('search') ?? '').toBe('')
    return route.fulfill({ json: { items, totalCount: items.length, page: 1, pageSize: 100 } })
  })
  await loginViaUi(page, account)
  const scoped = page.waitForRequest((request) => {
    const query = new URL(request.url()).searchParams
    return request.url().includes('/api/classes') && query.get('coachId') === '3' && query.get('pageSize') === '100'
  })
  await page.goto('/coach/classes')
  await scoped
  // Search ignores case and diacritics and runs while typing, over every class of the coach.
  await page.getByRole('searchbox', { name: 'Tìm lớp', exact: true }).fill('boi')
  const table = page.getByRole('region', { name: 'Danh sách lớp của tôi' })
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await expect(table.getByRole('button', { name: 'Chi tiết lớp Bơi ếch cơ bản' })).toBeVisible()
    await expect(table.getByText('Hồ bơi A')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    // Start and end have their own columns, so narrow screens scroll inside the table, never the page.
    if (width >= 1280) await expect.poll(() => table.evaluate((region) => region.scrollWidth - region.clientWidth)).toBe(0)
    else await expect(table.getByRole('button', { name: 'Chi tiết lớp Bơi ếch cơ bản' })).toBeInViewport()
    if (width === 390 || width === 1440) await page.screenshot({ path: testInfo.outputPath(`coach-classes-${width}.png`) })
  }
})

test('holiday dialog keeps actions visible and retains drafts across 46 conflicts', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockManager(page)
  await page.route('**/api/rooms?*', (route) => route.fulfill({ json: { items: [], totalCount: 0 } }))
  await page.route('**/api/holiday-closures', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({ json: [] })
      return
    }
    const { name, startDate, endDate } = route.request().postDataJSON()
    await route.fulfill({ status: 201, json: { id: 1, name, startDate, endDate, pendingAffectedSessionCount: 0 } })
  })
  await page.route('**/api/holiday-closures/preview-conflicts', (route) => {
    const { startDate } = route.request().postDataJSON()
    const affectedSessions = Array.from({ length: 46 }, (_, index) => ({
      sessionId: index + 1, classId: index + 1, className: `Lớp trùng ${index + 1}`,
      seqNo: 1, startsAt: `${startDate}T07:30:00+07:00`, endsAt: `${startDate}T09:00:00+07:00`,
      roomId: 1, roomName: 'Hồ bơi Trong nhà B1', coachId: 3, coachName: 'Trần Quang Minh',
      sportId: 1, capacity: 20, scheduledCount: 12, enrolledCount: 4,
    }))
    return route.fulfill({ json: { affectedSessions } })
  })

  await page.goto('/manager/holidays')
  await page.getByTestId('new-closure').click()
  const dialog = page.getByRole('dialog', { name: 'Thêm ngày nghỉ lễ' })
  const save = dialog.getByRole('button', { name: 'Lưu ngày nghỉ lễ' })
  await dialog.getByTestId('holiday-name').fill('Nghỉ lễ kiểm thử')
  await expect(save).toBeDisabled()
  await dialog.getByTestId('preview-closure').click()
  await expect(dialog.getByRole('heading', { name: '46 buổi trùng lịch' })).toBeVisible()
  await expect(dialog.getByRole('status').filter({ hasText: 'Còn 46 buổi cần xử lý' })).toBeVisible()
  await expect(dialog.getByRole('combobox')).toHaveCount(10)
  await expect(dialog.getByText('Trần Quang Minh', { exact: false }).first()).toBeVisible()
  await expect(dialog.getByText('Chi tiết buổi', { exact: true })).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  const footerFits = async () => {
    const rect = await save.boundingBox()
    return rect !== null && rect.y >= 0 && rect.y + rect.height <= page.viewportSize()!.height
  }
  await expect.poll(footerFits).toBe(true)
  await page.screenshot({ path: testInfo.outputPath('holiday-dialog-390.png'), animations: 'disabled' })

  await dialog.getByTestId('push-all').click()
  await expect(save).toBeEnabled()
  await dialog.getByRole('button', { name: 'Trang sau' }).click()
  await expect(dialog.getByRole('heading', { name: '46 buổi trùng lịch' })).toBeFocused()
  await chooseOption(dialog.getByTestId('closure-action-11'), 'Hủy buổi, không tự động bù')
  const row = dialog.getByRole('group', { name: 'Lớp trùng 11 · Buổi 1' })
  await expect(save).toBeDisabled()
  await row.getByLabel('Lý do (bắt buộc)').fill('Phòng đóng trong dịp lễ')
  await expect(row.getByText('Trần Quang Minh', { exact: false })).toBeVisible()
  await dialog.getByRole('button', { name: 'Trang trước' }).click()
  await dialog.getByRole('button', { name: 'Trang sau' }).click()
  await expect(row.getByLabel('Lý do (bắt buộc)')).toHaveValue('Phòng đóng trong dịp lễ')
  await expect(save).toBeEnabled()
  await expect.poll(footerFits).toBe(true)

  await page.setViewportSize({ width: 1440, height: 900 })
  await expect.poll(footerFits).toBe(true)
  await page.screenshot({ path: testInfo.outputPath('holiday-dialog-1440.png'), animations: 'disabled' })

  const saved = page.waitForRequest((request) =>
    new URL(request.url()).pathname === '/api/holiday-closures' && request.method() === 'POST',
  )
  await save.click()
  const { sessionActions } = (await saved).postDataJSON()
  expect(sessionActions).toHaveLength(46)
  expect(sessionActions.filter(({ action }: { action: string }) => action === 'PUSH_TO_END')).toHaveLength(45)
  expect(sessionActions[10]).toMatchObject({ sessionId: 11, action: 'CANCEL', reason: 'Phòng đóng trong dịp lễ' })
  await expect(dialog).toBeHidden()
})

test('membership plans have their own status buttons, separate from sorting', async ({ page }) => {
  await mockManager(page)
  const plan = (id: number, name: string, isActive: boolean) => ({
    id, name, price: 500000 * id, durationDays: 30 * id, description: null, isActive, soldCount: 0,
    createdAt: `2026-12-0${id}T00:00:00Z`, updatedAt: `2026-12-0${id}T00:00:00Z`,
  })
  const items = [plan(1, 'Gói An', false), plan(2, 'Gói Bình', true), plan(3, 'Gói Cường', false), plan(4, 'Gói Dũng', true)]
  await page.route('**/api/membership-plans?*', (route) => route.fulfill({ json: { items, page: 1, pageSize: 100, totalCount: items.length } }))
  await page.goto('/manager/plans')
  await page.getByRole('button', { name: 'Bảng', exact: true }).click()
  const rows = page.getByRole('region', { name: 'Danh sách gói thành viên' }).locator('tbody tr')
  await expect(rows).toHaveCount(4)
  // A separate group of status buttons narrows the list without refetching.
  const status = page.getByRole('group', { name: 'Trạng thái gói' })
  await status.getByRole('button', { name: 'Ngừng bán' }).click()
  await expect(rows).toHaveCount(2)
  await expect(rows.nth(0)).toContainText('Ngừng bán')
  await status.getByRole('button', { name: 'Đang bán' }).click()
  await expect(rows).toHaveCount(2)
  await expect(rows.nth(0)).toContainText('Đang bán')
  await status.getByRole('button', { name: 'Tất cả', exact: true }).click()
  await expect(rows).toHaveCount(4)
  // Status is a filter, not a sort: its column header is not clickable.
  await expect(sortHeader(page, 'Trạng thái')).toHaveCount(0)
})

test('courses filter by level and sort by level, without refetching', async ({ page }) => {
  await mockManager(page)
  const course = (id: number, name: string, level: string | null, standardSessions: number) => ({
    id, sportId: 1, sportName: 'Cầu lông', name, level, standardSessions, minStudents: 2, learningOutcomes: 'Kết quả', syllabus: 'Giáo trình',
    status: 'ACTIVE', classCount: 0, createdAt: `2026-12-0${id}T00:00:00Z`, updatedAt: `2026-12-0${id}T00:00:00Z`,
  })
  const items = [
    course(1, 'Khóa Nâng cao', 'ADVANCED', 12), course(2, 'Khóa Cơ bản', 'BASIC', 8),
    course(3, 'Khóa Trung cấp', 'INTERMEDIATE', 10), course(4, 'Khóa Chưa phân cấp', null, 6),
  ]
  let requests = 0
  await page.route('**/api/courses?*', (route) => {
    requests += 1
    return route.fulfill({ json: { items, page: 1, pageSize: 100, totalCount: items.length } })
  })
  await page.goto('/manager/courses')
  const rows = page.getByRole('region', { name: 'Danh mục khóa học' }).locator('tbody tr')
  await expect(rows).toHaveCount(4)
  const fetched = requests
  await chooseOption(selectTrigger(page, 'Cấp độ khóa học'), 'Nâng cao')
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText('Khóa Nâng cao')
  await chooseOption(selectTrigger(page, 'Cấp độ khóa học'), 'Chưa phân cấp')
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText('Khóa Chưa phân cấp')
  await chooseOption(selectTrigger(page, 'Cấp độ khóa học'), 'Tất cả cấp độ')
  await expect(rows).toHaveCount(4)
  await sortBy(page, 'Cấp độ', 'asc')
  await expect(rows.nth(0)).toContainText('Khóa Cơ bản')
  await expect(rows.nth(2)).toContainText('Khóa Nâng cao')
  expect(requests).toBe(fetched)
})

test('room closure reason lives in the detail dialog, not in the table', async ({ page }) => {
  await mockManager(page)
  const closure = (id: number, status: string, reason: string | null) => ({
    id, roomId: 1, roomName: 'Sân Đa năng C1', closureType: 'EVENT', startsAt: '2027-01-10T01:00:00Z', endsAt: '2027-01-10T05:00:00Z',
    reason, status, createdBy: 1, createdAt: '2026-12-01T00:00:00Z', pendingAffectedSessionCount: 0,
  })
  const items = [closure(1, 'ACTIVE', 'Tổ chức giải giao hữu bóng rổ nội bộ'), closure(2, 'CANCELLED', null)]
  await page.route('**/api/rooms?*', route => route.fulfill({ json: { items: [], page: 1, pageSize: 100, totalCount: 0 } }))
  await page.route('**/api/room-closures?*', route => route.fulfill({ json: { items, page: 1, pageSize: 100, totalCount: items.length } }))
  await page.route('**/api/room-closures/1/affected-sessions', route => route.fulfill({ json: { affectedSessions: [] } }))
  await page.goto('/manager/room-closures')
  const table = page.getByRole('region', { name: 'Danh sách lịch khóa phòng' })
  await expect(table.locator('tbody tr')).toHaveCount(2)
  await expect(table.getByRole('columnheader', { name: 'Lý do' })).toHaveCount(0)
  await expect(table).not.toContainText('Tổ chức giải giao hữu')

  await page.getByRole('button', { name: 'Chi tiết lịch khóa Sân Đa năng C1' }).first().click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Tổ chức giải giao hữu bóng rổ nội bộ')).toBeVisible()
  await expect(dialog.getByText('Thời lượng')).toBeVisible()
  await expect(dialog.getByText('Không còn buổi học nào cần xử lý')).toBeVisible()
  await dialog.getByRole('button', { name: 'Đóng' }).last().click()

  // A cancelled closure still opens its details, without the session queue.
  await page.getByRole('button', { name: 'Chi tiết lịch khóa Sân Đa năng C1' }).nth(1).click()
  await expect(dialog.getByText('Không ghi lý do.')).toBeVisible()
  await expect(dialog.getByText('Buổi học bị ảnh hưởng')).toHaveCount(0)
})

test('holiday detail dialog summarises the holiday and its affected sessions', async ({ page }) => {
  await mockManager(page)
  await page.route('**/api/rooms?*', (route) => route.fulfill({ json: { items: [], page: 1, pageSize: 100, totalCount: 0 } }))
  // Always in the future so the "Sắp tới" state does not expire.
  const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)
  await page.route('**/api/holiday-closures', (route) => route.fulfill({ json: [{
    id: 1, name: 'Nghỉ lễ 30/4 - 1/5/2027', startDate: day(30), endDate: day(31), createdBy: 1,
    createdAt: '2026-12-01T00:00:00Z', pendingAffectedSessionCount: 0,
  }] }))
  await page.route('**/api/holiday-closures/1/affected-sessions', (route) => route.fulfill({ json: { affectedSessions: [] } }))
  await page.goto('/manager/holidays')
  await page.getByRole('button', { name: 'Chi tiết ngày lễ Nghỉ lễ 30/4 - 1/5/2027' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Số ngày nghỉ')).toBeVisible()
  await expect(dialog.getByText('2 ngày')).toBeVisible()
  await expect(dialog.getByText('Sắp tới')).toBeVisible()
  await expect(dialog.getByText('Không còn buổi học nào cần xử lý')).toBeVisible()
})
