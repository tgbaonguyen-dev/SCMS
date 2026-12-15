import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { E2E_API_BASE_URL, getApiToken, loginCached, SEEDED_ACCOUNTS, trackPageErrors } from '../../helpers/auth.ts'
import { chooseOption, selectTrigger } from '../../helpers/base-ui-select.ts'
import { datePickerTrigger, expectDateValue, pickDate } from '../../helpers/date-picker.ts'
import { createClassPlan, createRecommendation, getPlan, removePlan } from '../../helpers/integration/ai.ts'
import { aiTargetPlanSelect, classFilterSelect, NEW_PLAN_OPTION, targetPlanOption } from '../../helpers/integration/coach-ui.ts'
import { FX } from '../../helpers/integration/fixtures.ts'
import { addDays } from '../../helpers/vn-date.ts'

/**
 * UC44 end date of a training plan: required in the create and update forms and when an AI recommendation is applied.
 * The backend answers HTTP 400 without `effectiveTo`, with an end before the start, or outside the class dates; the
 * forms must stop all three before calling the API. Real API, except the tests marked INTERCEPTED.
 */

const PLAN_NAME = (stamp: number) => `E2E han ket thuc ${stamp}`

async function classDates(request: APIRequestContext, token: string): Promise<{ start: string; end: string }> {
  const res = await request.get(`${E2E_API_BASE_URL}/api/classes/${FX.classId}`, { headers: { Authorization: `Bearer ${token}` } })
  expect(res.ok()).toBeTruthy()
  const body = (await res.json()) as { startDate: string; endDate: string }
  return { start: body.startDate.slice(0, 10), end: body.endDate.slice(0, 10) }
}

async function openCreateDialog(page: Page) {
  await loginCached(page, SEEDED_ACCOUNTS.coach)
  await page.goto('/coach/plans')
  await chooseOption(classFilterSelect(page), FX.className)
  await page.getByRole('button', { name: '+ TẠO KẾ HOẠCH MỚI' }).click()
  const dialog = page.getByRole('dialog', { name: 'Tạo kế hoạch tập luyện mới' })
  await expect(dialog).toBeVisible()
  return dialog
}

function recordRequests(page: Page, method: string, pattern: RegExp): Array<Record<string, unknown>> {
  const bodies: Array<Record<string, unknown>> = []
  page.on('request', (req) => {
    if (req.method() === method && pattern.test(req.url())) bodies.push(JSON.parse(req.postData() ?? '{}') as Record<string, unknown>)
  })
  return bodies
}

test.describe('UC44 required plan end date', () => {
  test('create form: required label, an end before the start is stopped client-side, a valid range is sent and stored', async ({
    page,
    request,
  }) => {
    const pageErrors = trackPageErrors(page)
    const token = await getApiToken(request, SEEDED_ACCOUNTS.coach.email)
    const { start, end } = await classDates(request, token)
    const from = start
    const dayAfter = addDays(start, 1)
    expect(dayAfter <= end, 'the fixture class must last at least two days').toBe(true)

    const posts = recordRequests(page, 'POST', new RegExp(`/api/classes/${FX.classId}/training-plans$`))
    const title = PLAN_NAME(Date.now())
    const dialog = await openCreateDialog(page)

    // Label: required, never "optional"; the picker offers no "clear" control.
    await expect(dialog.getByText('Hiệu lực đến ngày *')).toBeVisible()
    await expect(dialog.getByText(/tùy chọn/i)).toHaveCount(0)
    const endField = dialog.locator('label', { hasText: 'Hiệu lực đến ngày' })
    await expect(endField.getByRole('button', { name: 'Xóa ngày' })).toHaveCount(0)

    await dialog.getByLabel(/^Tiêu đề giáo án/).fill(title)
    await dialog.getByRole('button', { name: 'Văn bản thuần' }).click()
    await dialog.getByLabel('Nội dung kế hoạch tập luyện *').fill('1. Chống đẩy - Push-up (3 x 12) — Giữ lưng thẳng')

    // Start = end is fine; moving the start after the end leaves an invalid range that must not be sent.
    const startPicker = datePickerTrigger(dialog, 'Ngày hiệu lực')
    const endPicker = datePickerTrigger(dialog, 'Hiệu lực đến ngày')
    await pickDate(startPicker, from)
    await pickDate(endPicker, from)
    await pickDate(startPicker, dayAfter)
    await dialog.getByRole('button', { name: /LƯU KẾ HOẠCH/ }).click()
    await expect(dialog.getByText('Ngày kết thúc hiệu lực phải lớn hơn hoặc bằng ngày bắt đầu.')).toBeVisible()
    expect(posts).toHaveLength(0)

    // A valid range goes through and the server stores exactly what was chosen.
    await pickDate(endPicker, dayAfter)
    await dialog.getByRole('button', { name: /LƯU KẾ HOẠCH/ }).click()
    await expect(dialog).toHaveCount(0)
    expect(posts).toHaveLength(1)
    expect(posts[0].effectiveDate).toBe(dayAfter)
    expect(posts[0].effectiveTo).toBe(dayAfter)
    const stored = (
      (await (await request.get(`${E2E_API_BASE_URL}/api/classes/${FX.classId}/training-plans`, { headers: { Authorization: `Bearer ${token}` } })).json()) as Array<{
        id: number
        title: string
        effectiveTo: string
      }>
    ).find((p) => p.title === title)
    try {
      expect(stored?.effectiveTo).toBe(dayAfter)
    } finally {
      if (stored) await removePlan(request, token, stored.id)
    }
    expect(pageErrors).toEqual([])
  })

  // INTERCEPTED: the plans GET returns a legacy plan whose end date is empty; the PUT is faked and recorded.
  test('edit form: a plan without an end date cannot be saved until one is chosen', async ({ page }) => {
    const base = {
      classId: FX.classId,
      scope: 'CLASS',
      memberId: null,
      memberName: null,
      currentVersionNo: 1,
      title: 'E2E ke hoach thieu han',
      content: 'Nội dung',
      effectiveDate: '2026-12-08',
      effectiveTo: '',
      createdAt: '2026-12-07T01:00:00Z',
      updatedAt: '2026-12-07T01:00:00Z',
    }
    await page.route(`**/api/classes/${FX.classId}/training-plans`, (route) =>
      route.request().method() === 'GET' ? route.fulfill({ json: [{ ...base, id: 9101 }] }) : route.continue(),
    )
    const puts = recordRequests(page, 'PUT', /\/api\/training-plans\/9101$/)
    await page.route('**/api/training-plans/9101', (route) =>
      route.request().method() === 'PUT'
        ? route.fulfill({ json: { ...base, id: 9101, currentVersionNo: 2, effectiveTo: '2026-12-12' } })
        : route.continue(),
    )

    await loginCached(page, SEEDED_ACCOUNTS.coach)
    await page.goto('/coach/plans')
    await chooseOption(classFilterSelect(page), FX.className)
    await page.locator('article', { hasText: base.title }).getByRole('button', { name: /CHỈNH SỬA/ }).click()
    const dialog = page.getByRole('dialog', { name: 'Chỉnh sửa kế hoạch tập luyện' })
    await expect(dialog.getByText('Hiệu lực đến ngày *')).toBeVisible()
    await expect(dialog.getByText(/tùy chọn/i)).toHaveCount(0)
    await expectDateValue(datePickerTrigger(dialog, 'Hiệu lực đến ngày'), '')

    await dialog.getByRole('button', { name: /LƯU PHIÊN BẢN v2/ }).click()
    await expect(dialog.getByText('Vui lòng nhập ngày kết thúc hiệu lực của kế hoạch tập.')).toBeVisible()
    expect(puts).toHaveLength(0)

    await pickDate(datePickerTrigger(dialog, 'Hiệu lực đến ngày'), '2026-12-12')
    await dialog.getByRole('button', { name: /LƯU PHIÊN BẢN v2/ }).click()
    await expect.poll(() => puts.length).toBe(1)
    expect(puts[0].effectiveTo).toBe('2026-12-12')
    expect(puts[0].effectiveDate).toBe('2026-12-08')
  })
})

test.describe('UC44/UC49 AI recommendation end date', () => {
  // AI creation is rate limited per minute by the backend; the helper waits for it instead of skipping.
  test.describe.configure({ timeout: 200_000 })

  async function openNewestRecommendation(page: Page) {
    await loginCached(page, SEEDED_ACCOUNTS.coach)
    await page.goto('/coach/ai-recommendations')
    await page.getByRole('button', { name: /^LỊCH SỬ GỢI Ý/ }).click()
    await page.getByRole('button', { name: 'MỞ XEM & DUYỆT' }).first().click()
    const target = aiTargetPlanSelect(page)
    await expect(target).toBeVisible()
    return { target, apply: page.getByRole('button', { name: /ĐƯA VÀO KẾ HOẠCH TẬP/ }) }
  }

  test('a new plan needs an end date; the chosen range is sent to the apply endpoint and stored', async ({ page, request }) => {
    const token = await getApiToken(request, SEEDED_ACCOUNTS.coach.email)
    const { start, end } = await classDates(request, token)
    const from = addDays(start, 1)
    expect(from <= end).toBe(true)
    await createRecommendation(request, token)
    const applies = recordRequests(page, 'POST', /\/api\/ai\/recommendations\/\d+\/apply$/)
    const title = PLAN_NAME(Date.now())
    let createdPlanId: number | undefined
    try {
      const { target, apply } = await openNewestRecommendation(page)
      await chooseOption(target, NEW_PLAN_OPTION)
      await expect(page.getByText('Đến ngày *')).toBeVisible()
      await expect(page.getByText('Đến ngày (tùy chọn)')).toHaveCount(0)
      await page.getByPlaceholder('Nhập tiêu đề kế hoạch tập...').fill(title)
      await pickDate(datePickerTrigger(page, 'Hiệu lực từ ngày'), from)

      await apply.click()
      await expect(page.getByRole('alert').filter({ hasText: 'Vui lòng nhập ngày kết thúc hiệu lực của kế hoạch tập.' })).toBeVisible()
      expect(applies).toHaveLength(0)

      await pickDate(datePickerTrigger(page, 'Đến ngày'), from)
      await apply.click()
      await expect(page.getByText(/Đã đưa vào kế hoạch tập \(v1\)/).first()).toBeVisible()
      expect(applies).toHaveLength(1)
      expect(applies[0].effectiveDate).toBe(from)
      expect(applies[0].effectiveTo).toBe(from)
      const plans = (await (await request.get(`${E2E_API_BASE_URL}/api/classes/${FX.classId}/training-plans`, { headers: { Authorization: `Bearer ${token}` } })).json()) as Array<{
        id: number
        title: string
        effectiveTo: string
      }>
      const stored = plans.find((p) => p.title === title)
      createdPlanId = stored?.id
      expect(stored?.effectiveTo).toBe(from)
    } finally {
      if (createdPlanId) await removePlan(request, token, createdPlanId)
    }
  })

  test('applying to an existing plan sends the plan’s own valid range', async ({ page, request }) => {
    const token = await getApiToken(request, SEEDED_ACCOUNTS.coach.email)
    const plan = await createClassPlan(request, token, `E2E ai han ${Date.now()}`, '2026-12-10', '2026-12-14')
    await createRecommendation(request, token)
    const applies = recordRequests(page, 'POST', /\/api\/ai\/recommendations\/\d+\/apply$/)
    try {
      const { target, apply } = await openNewestRecommendation(page)
      await chooseOption(target, targetPlanOption(plan.title))
      await apply.click()
      const warning = page.getByTestId('ai-replace-warning')
      if (await warning.isVisible().catch(() => false)) await apply.click()
      await expect(page.getByText(/Đã đưa vào kế hoạch tập \(v2\)/).first()).toBeVisible()
      expect(applies).toHaveLength(1)
      expect(applies[0].targetPlanId).toBe(plan.id)
      expect(applies[0].effectiveDate).toBe('2026-12-10')
      expect(applies[0].effectiveTo).toBe('2026-12-14')
      expect((await getPlan(request, token, plan.id))?.effectiveTo).toBe('2026-12-14')
    } finally {
      await removePlan(request, token, plan.id)
    }
  })

  // INTERCEPTED: the target plan has no usable end date, so the apply request would be rejected with HTTP 400.
  test('an existing target plan without an end date is stopped before the apply request (intercepted plans)', async ({ page, request }) => {
    const token = await getApiToken(request, SEEDED_ACCOUNTS.coach.email)
    await createRecommendation(request, token)
    const fake = {
      id: 9201,
      classId: FX.classId,
      scope: 'CLASS',
      memberId: null,
      memberName: null,
      currentVersionNo: 1,
      title: 'E2E ke hoach dich thieu han',
      content: 'Nội dung',
      effectiveDate: '2026-12-10',
      effectiveTo: '0001-01-01',
      createdAt: '2026-12-07T01:00:00Z',
      updatedAt: '2026-12-07T01:00:00Z',
    }
    await page.route(`**/api/classes/${FX.classId}/training-plans`, (route) =>
      route.request().method() === 'GET' ? route.fulfill({ json: [fake] }) : route.continue(),
    )
    const applies = recordRequests(page, 'POST', /\/api\/ai\/recommendations\/\d+\/apply$/)
    const { target, apply } = await openNewestRecommendation(page)
    await chooseOption(target, targetPlanOption(fake.title))
    await apply.click()
    const warning = page.getByTestId('ai-replace-warning')
    if (await warning.isVisible().catch(() => false)) await apply.click()
    await expect(page.getByRole('alert').filter({ hasText: 'ngày kết thúc hiệu lực' })).toBeVisible()
    expect(applies).toHaveLength(0)
    await expect(selectTrigger(page, /Kế hoạch đích/)).toBeVisible()
  })
})
