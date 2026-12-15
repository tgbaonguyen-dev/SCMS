import { expect, test, type Locator } from '@playwright/test'
import { getApiToken, loginCached, SEEDED_ACCOUNTS, trackPageErrors } from '../../helpers/auth.ts'
import { chooseOption } from '../../helpers/base-ui-select.ts'
import { createClassPlan, removePlan } from '../../helpers/integration/ai.ts'
import { classFilterSelect } from '../../helpers/integration/coach-ui.ts'
import { E2E_API_BASE_URL } from '../../helpers/auth.ts'
import { FX } from '../../helpers/integration/fixtures.ts'

/**
 * Exercise titles of a training plan. The coach plans screen and the member class screen render the plan through the same
 * component (TrainingPlanContentView). The backend writes AI applications as "N. name (sets/reps) — notes" and the coach
 * editor as "N. name — dosage": a hyphen or a parenthesis inside the NAME must stay in the title, while the real
 * description, the dosage and the citation keep their own places. Real API, real rendering on both screens.
 */

const CONTENT = [
  '1. Chống đẩy - Push-up (3 x 12) — Giữ lưng thẳng, thở đều',
  '2. Plank (tay chống) (3 x 30 giây) — Siết cơ bụng (NSCA Guide to Training)',
  '3. Bơi sải - kỹ thuật (4x25m) — ',
  '4. Deadlift (RDL) — Giữ lưng thẳng',
  '5. Kéo xà - hạ chậm (8 lần)',
  '6. Squat () — Xuống sâu',
  '7. Plank - chống nghiêng (3 x 30 giây) - Siết cơ bụng, giữ hông thẳng',
  '8. Bơi sải - kỹ thuật - 4x25m',
].join('\n')

function step(scope: Locator, name: string): Locator {
  return scope.getByRole('listitem').filter({ hasText: name }).first()
}

async function expectSteps(scope: Locator) {
  // Hyphen inside the name stays in the title; the description is only what follows the dash.
  const pushUp = step(scope, 'Push-up')
  await expect(pushUp.getByText('Chống đẩy - Push-up', { exact: true })).toBeVisible()
  await expect(pushUp.getByText('3 x 12', { exact: true })).toBeVisible()
  await expect(pushUp.getByText('Giữ lưng thẳng, thở đều', { exact: true })).toBeVisible()

  // Parenthesis in the name stays visible; dosage is a badge; the citation is kept as its own line.
  const plank = step(scope, 'Plank')
  await expect(plank.getByText('Plank', { exact: true })).toBeVisible()
  await expect(plank.getByText('(tay chống)', { exact: true })).toBeVisible()
  await expect(plank.getByText('3 x 30 giây', { exact: true })).toBeVisible()
  await expect(plank.getByText('Siết cơ bụng', { exact: true })).toBeVisible()
  await expect(plank.getByText('NSCA Guide to Training', { exact: true })).toBeVisible()

  // No notes: nothing of the name moves into a description and no stray dash is shown.
  const swim = step(scope, 'Bơi sải')
  await expect(swim.getByText('Bơi sải - kỹ thuật', { exact: true })).toBeVisible()
  await expect(swim.getByText('4x25m', { exact: true })).toBeVisible()
  await expect(swim).not.toContainText('—')

  const deadlift = step(scope, 'Deadlift')
  await expect(deadlift.getByText('(RDL)', { exact: true })).toBeVisible()
  await expect(deadlift.getByText('Giữ lưng thẳng', { exact: true })).toBeVisible()

  // A hyphenated name followed only by dosage (no dash) is not split either.
  const pull = step(scope, 'Kéo xà')
  await expect(pull.getByText('Kéo xà - hạ chậm', { exact: true })).toBeVisible()
  await expect(pull.getByText('8 lần', { exact: true })).toBeVisible()

  // Empty sets/reps leave no "()" behind.
  const squat = step(scope, 'Squat')
  await expect(squat.getByText('Squat', { exact: true })).toBeVisible()
  await expect(squat).not.toContainText('()')
  await expect(squat.getByText('Xuống sâu', { exact: true })).toBeVisible()

  const sidePlank = step(scope, 'chống nghiêng')
  await expect(sidePlank.getByText('Plank - chống nghiêng', { exact: true })).toBeVisible()
  await expect(sidePlank.getByText('3 x 30 giây', { exact: true })).toBeVisible()
  await expect(sidePlank.locator('p')).toHaveText('Siết cơ bụng, giữ hông thẳng')

  const legacyDosage = scope.getByRole('listitem').nth(7)
  await expect(legacyDosage.getByText('Bơi sải - kỹ thuật', { exact: true })).toBeVisible()
  await expect(legacyDosage.getByText('4x25m', { exact: true })).toBeVisible()
}

test.describe('Training plan exercise titles', () => {
  test('hyphens and parentheses stay in the exercise name on the coach and member screens', async ({ page, request, browser }) => {
    const pageErrors = trackPageErrors(page)
    const token = await getApiToken(request, SEEDED_ACCOUNTS.coach.email)
    const title = `E2E ten bai tap ${Date.now()}`
    const res = await request.post(`${E2E_API_BASE_URL}/api/classes/${FX.classId}/training-plans`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { scope: 'CLASS', title, content: CONTENT, effectiveDate: '2026-12-08', effectiveTo: '2026-12-10' },
    })
    expect(res.status()).toBe(201)
    const plan = (await res.json()) as { id: number }
    try {
      // Coach screen.
      await loginCached(page, SEEDED_ACCOUNTS.coach)
      await page.goto('/coach/plans')
      await chooseOption(classFilterSelect(page), FX.className)
      const card = page.locator('article', { hasText: title })
      await expect(card).toBeVisible()
      // Long plans are collapsed behind "Xem tất cả": the first four steps are visible, the rest after expanding.
      await card.getByRole('button', { name: /Xem tất cả 8 bài tập/ }).click()
      await expectSteps(card)

      // Member screen: the same plan, rendered for the enrolled member.
      const context = await browser.newContext()
      const memberPage = await context.newPage()
      try {
        await loginCached(memberPage, SEEDED_ACCOUNTS.member)
        await memberPage.goto(`/member/my-classes/${FX.classId}`)
        await memberPage.getByRole('button', { name: /^Kế hoạch/ }).click()
        const memberCard = memberPage.locator('article', { hasText: title })
        await expect(memberCard).toBeVisible()
        await memberCard.getByRole('button', { name: /Xem tất cả 8 bài tập/ }).click()
        await expectSteps(memberCard)
      } finally {
        await context.close()
      }
      expect(pageErrors).toEqual([])
    } finally {
      await removePlan(request, token, plan.id)
    }
  })

  test('an AI application keeps its own format readable (backend "name (sets) — notes" lines)', async ({ page, request }) => {
    const token = await getApiToken(request, SEEDED_ACCOUNTS.coach.email)
    const plan = await createClassPlan(request, token, `E2E ai ten ${Date.now()}`, '2026-12-08', '2026-12-10')
    try {
      const res = await request.put(`${E2E_API_BASE_URL}/api/training-plans/${plan.id}`, {
        headers: { Authorization: `Bearer ${token}` },
        data: {
          title: plan.title,
          content: '1. Hít đất - kiểu kim cương (3 hiệp x 10 lần) — Khuỷu tay sát thân\n2. Cầu vai (Glute bridge) (15 lần) — Siết mông ở đỉnh',
          effectiveDate: '2026-12-08',
          effectiveTo: '2026-12-10',
        },
      })
      expect(res.ok()).toBeTruthy()
      await loginCached(page, SEEDED_ACCOUNTS.coach)
      await page.goto('/coach/plans')
      await chooseOption(classFilterSelect(page), FX.className)
      const card = page.locator('article', { hasText: plan.title })
      const diamond = step(card, 'Hít đất')
      await expect(diamond.getByText('Hít đất - kiểu kim cương', { exact: true })).toBeVisible()
      await expect(diamond.getByText('3 hiệp x 10 lần', { exact: true })).toBeVisible()
      await expect(diamond.getByText('Khuỷu tay sát thân', { exact: true })).toBeVisible()
      const bridge = step(card, 'Cầu vai')
      await expect(bridge.getByText('Cầu vai', { exact: true })).toBeVisible()
      await expect(bridge.getByText('(Glute bridge)', { exact: true })).toBeVisible()
      await expect(bridge.getByText('15 lần', { exact: true })).toBeVisible()
      await expect(bridge.getByText('Siết mông ở đỉnh', { exact: true })).toBeVisible()
    } finally {
      await removePlan(request, token, plan.id)
    }
  })
})
