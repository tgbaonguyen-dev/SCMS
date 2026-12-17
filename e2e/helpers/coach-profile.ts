import type { Page } from '@playwright/test'
import { SEEDED_ACCOUNTS } from './auth.ts'

export async function openManagedCoachProfile(page: Page) {
  await page.goto('/manager/staff')
  await page.getByRole('searchbox', { name: 'Tìm nhân sự' }).fill(SEEDED_ACCOUNTS.coach.email)
  await page.getByRole('button', { name: 'Tìm', exact: true }).click()
  const row = page.getByRole('row').filter({ hasText: SEEDED_ACCOUNTS.coach.email })
  await row.getByRole('button', { name: /Hồ sơ HLV/ }).click()
}
