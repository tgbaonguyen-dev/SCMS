import { expect, test } from '@playwright/test'
import { chooseOption, selectTrigger } from '../helpers/base-ui-select.ts'
import { E2E_API_BASE_URL, getApiToken, isBackendReady, loginViaUi, SEEDED_ACCOUNTS, trackPageErrors } from '../helpers/auth.ts'

/**
 * SCMS-88 F13 (UC40): the action and object filters of the audit log offer the audit codes the backend really writes
 * (AI_RECOMMENDATION_CREATED / AI_RECOMMENDATION_APPLIED on the AI_RECOMMENDATION object), in Vietnamese, and send the
 * code as the API filter value. Business-read-only: the list is answered with route.fulfill and only read otherwise.
 */
const ROW = (id: number, action: string) => ({
  id, occurredAt: '2026-12-14T02:00:00Z', actorId: 3, actorName: 'Trần Minh Quân', actorRole: 'COACH',
  actionGroup: 'SCHEDULING', action, entityType: 'AI_RECOMMENDATION', entityId: '7', entityCode: null,
  summary: action, reason: null, oldValues: null, newValues: null,
})

test.describe('SCMS-88 F13: audit log filters follow the implemented audit codes', () => {
  test('AI recommendation actions and object are selectable, labelled in Vietnamese, and filter by code', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const pageErrors = trackPageErrors(page)
    const queries: URLSearchParams[] = []
    await page.route('**/api/audit-logs**', async (route) => {
      queries.push(new URL(route.request().url()).searchParams)
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [ROW(11, 'AI_RECOMMENDATION_CREATED'), ROW(12, 'AI_RECOMMENDATION_APPLIED')],
          page: 1, pageSize: 20, totalCount: 2,
        }),
      })
    })
    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/manager/audit-logs')

    // Rows: Vietnamese labels, never the raw code.
    const table = page.getByRole('table')
    await expect(table).toContainText('Tạo gợi ý bài tập bằng AI')
    await expect(table).toContainText('Áp dụng gợi ý bài tập bằng AI')
    await expect(table).toContainText('Gợi ý bài tập bằng AI')
    await expect(table.getByText('AI_RECOMMENDATION_CREATED')).toHaveCount(0)
    await expect(table.getByText('AI_RECOMMENDATION', { exact: true })).toHaveCount(0)

    const action = selectTrigger(page, /Loại hành động/)
    await chooseOption(action, 'Tạo gợi ý bài tập bằng AI')
    await expect.poll(() => queries.at(-1)?.get('action')).toBe('AI_RECOMMENDATION_CREATED')
    await chooseOption(action, 'Áp dụng gợi ý bài tập bằng AI')
    await expect.poll(() => queries.at(-1)?.get('action')).toBe('AI_RECOMMENDATION_APPLIED')

    const entity = selectTrigger(page, /Đối tượng/)
    await chooseOption(entity, 'Gợi ý bài tập bằng AI')
    await expect.poll(() => queries.at(-1)?.get('entityType')).toBe('AI_RECOMMENDATION')
    // The filters still reset the page and keep the other filters (page size, sort) of the request.
    expect(queries.at(-1)?.get('page')).toBe('1')
    expect(queries.at(-1)?.get('sort')).toBe('desc')
    expect(pageErrors).toEqual([])
  })

  test('payment object and the two Jira action codes are selectable; the codes are sent as filter values and no audit row is invented', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const pageErrors = trackPageErrors(page)
    const queries: URLSearchParams[] = []
    await page.route('**/api/audit-logs**', async (route) => {
      const query = new URL(route.request().url()).searchParams
      queries.push(query)
      // Only the PAYMENT object has a (mocked) row; the two action codes answer an empty page, no audit row is invented.
      const items = query.get('entityType') === 'PAYMENT'
        ? [{ ...ROW(21, 'REFUND_RECORD'), actionGroup: 'PAYMENTS', entityType: 'PAYMENT', entityId: '9' }]
        : []
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items, page: 1, pageSize: 20, totalCount: items.length }) })
    })
    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/manager/audit-logs')

    const entity = selectTrigger(page, /Đối tượng/)
    await chooseOption(entity, 'Giao dịch thanh toán')
    await expect.poll(() => queries.at(-1)?.get('entityType')).toBe('PAYMENT')
    const table = page.getByRole('table')
    await expect(table).toContainText('Giao dịch thanh toán')
    await expect(table.getByText('PAYMENT', { exact: true })).toHaveCount(0)

    const action = selectTrigger(page, /Loại hành động/)
    await chooseOption(action, 'Bỏ qua cảnh báo lớp thiếu sĩ số')
    await expect.poll(() => queries.at(-1)?.get('action')).toBe('CLASS_LOW_ENROLLMENT_DISMISSED')
    await chooseOption(action, 'Chọn phương án lớp bị hủy hộ học viên')
    await expect.poll(() => queries.at(-1)?.get('action')).toBe('CANCELLED_CLASS_CHOICE_ON_BEHALF')
    // AI_RECOMMENDATION_APPLIED stays selectable next to the new codes.
    await chooseOption(action, 'Áp dụng gợi ý bài tập bằng AI')
    await expect.poll(() => queries.at(-1)?.get('action')).toBe('AI_RECOMMENDATION_APPLIED')
    expect(pageErrors).toEqual([])
  })

  test('the real backend accepts the new filter values and the earlier ones still work (read only)', async ({ request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const token = await getApiToken(request, SEEDED_ACCOUNTS.manager.email)
    const headers = { Authorization: `Bearer ${token}` }
    for (const query of [
      'action=AI_RECOMMENDATION_CREATED',
      'action=AI_RECOMMENDATION_APPLIED&entityType=AI_RECOMMENDATION',
      'action=SYSTEM_SETTING_UPDATED&entityType=SystemSetting',
      'actionGroup=PAYMENTS&page=1&pageSize=20',
      // Both codes have a backend writer since PR #122 (checked in code, not triggered here); the seed has no such rows, so the page may be empty.
      'action=CLASS_LOW_ENROLLMENT_DISMISSED',
      'action=CANCELLED_CLASS_CHOICE_ON_BEHALF',
      'entityType=PAYMENT',
    ]) {
      const res = await request.get(`${E2E_API_BASE_URL}/api/audit-logs?${query}`, { headers })
      expect(res.status(), query).toBe(200)
      const body = (await res.json()) as { items: Array<{ action: string }>; page: number; pageSize: number; totalCount: number }
      expect(body.page).toBe(1)
      for (const item of body.items) {
        const wanted = /action=([A-Z_]+)/.exec(query)?.[1]
        if (wanted) expect(item.action).toBe(wanted)
      }
    }
  })
})
