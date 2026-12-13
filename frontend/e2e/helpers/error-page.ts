import { expect, type Page } from '@playwright/test'

/**
 * The shared error screen (`src/pages/shared/ErrorPage.tsx`). Since PR #109 the status number is decorative
 * (`aria-hidden`) and the old "MÃ LỖI 403" caption is gone; the screen is identified by its level-1 heading, which also
 * receives the focus. The headings are the user-facing titles of each status.
 */
export const ERROR_PAGE_TITLE = {
  403: 'Không có quyền truy cập',
  404: 'Không tìm thấy trang',
  500: 'Sự cố hệ thống tạm thời',
} as const

export type ErrorPageStatus = keyof typeof ERROR_PAGE_TITLE

export async function expectErrorPage(page: Page, status: ErrorPageStatus): Promise<void> {
  await expect(page.getByRole('heading', { level: 1, name: ERROR_PAGE_TITLE[status], exact: true })).toBeVisible()
}

export async function expectNoErrorPage(page: Page, status: ErrorPageStatus): Promise<void> {
  await expect(page.getByRole('heading', { level: 1, name: ERROR_PAGE_TITLE[status], exact: true })).toHaveCount(0)
}
