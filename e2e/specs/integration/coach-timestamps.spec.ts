import { expect, test } from '@playwright/test'
import { E2E_API_BASE_URL, getApiToken, loginCached, SEEDED_ACCOUNTS } from '../../helpers/auth.ts'
import { FX } from '../../helpers/integration/fixtures.ts'
import { chooseOption, selectTrigger } from '../../helpers/base-ui-select.ts'

/**
 * NEW-2 (C06): the comment timestamp is rendered by the shared Vietnam formatter. The browser time zone is switched per
 * case (Playwright `timezoneId`) and the expectation comes from an INDEPENDENT oracle (fixed UTC+7 arithmetic on the
 * `createdAt` the API returned), not from the code under test.
 */
const ZONES = ['Asia/Ho_Chi_Minh', 'UTC', 'Pacific/Auckland', 'America/Los_Angeles'] as const

function oracle(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 7 * 3600_000)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`
}

for (const zone of ZONES) {
  test.describe(`C06 comment timestamp, browser time zone ${zone}`, () => {
    test.use({ timezoneId: zone })

    test('shows dd/mm/yyyy HH:mm in Vietnam time, without seconds', async ({ page, request }) => {
      const tk = await getApiToken(request, SEEDED_ACCOUNTS.coach.email)
      const headers = { Authorization: `Bearer ${tk}` }
      const content = `E2E gio ${zone} ${Date.now()}`
      const created = await request.post(`${E2E_API_BASE_URL}/api/classes/${FX.classId}/progress-notes`, { headers, data: { memberId: FX.an.id, content } })
      expect(created.status()).toBe(201)
      const note = (await created.json()) as { id: number; createdAt: string }
      try {
        await loginCached(page, SEEDED_ACCOUNTS.coach)
        await page.goto('/coach/member-profile')
        await chooseOption(selectTrigger(page, 'Lớp học'), FX.className)
        const item = page.getByRole('listitem').filter({ hasText: content })
        await expect(item).toBeVisible()
        const time = item.locator('time')
        await expect(time).toHaveText(oracle(note.createdAt))
        await expect(time).toHaveText(/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/)
        // Same instant (the list may carry fewer fractional digits than the creation response).
        const attr = await time.getAttribute('datetime')
        expect(new Date(attr ?? '').getTime()).toBe(new Date(note.createdAt).getTime())
      } finally {
        await request.delete(`${E2E_API_BASE_URL}/api/progress-notes/${note.id}`, { headers })
      }
    })
  })
}
