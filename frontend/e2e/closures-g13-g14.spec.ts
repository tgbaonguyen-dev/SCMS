import { expect, test } from '@playwright/test'
import {
  isBackendReady,
  loginViaUi,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from './helpers/auth.ts'
import { installWriteGuard } from './helpers/write-guard.ts'


// Writes data: verified fail-closed against the disposable stack of scripts/e2e-scms78.mjs (see helpers/write-guard.ts).
installWriteGuard()

test.describe('G13 Room Closures & G14 Holiday Closures (UC25 / UC26)', () => {
  test('G13 full 2-step lifecycle: preview conflicts, create, edit, open affected-sessions queue, and cancel', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/manager/room-closures')
    await expect(page.getByRole('heading', { name: 'Chặn phòng tập' })).toBeVisible({
      timeout: 10000,
    })

    const uniqueNote = `Bảo trì E2E G13 ${Date.now()}`
    const updatedNote = `${uniqueNote} (đã sửa)`

    await page.getByRole('button', { name: 'Tạo lịch chặn phòng' }).click()
    await page.getByRole('dialog').getByRole('combobox', { name: 'Phòng tập' }).selectOption({ index: 1 })
    await page.getByLabel('Ngày bắt đầu').fill('2027-08-10')
    await page.getByLabel('Giờ bắt đầu (24h)').fill('08:00')
    await page.getByLabel('Ngày kết thúc').fill('2027-08-10')
    await page.getByLabel('Giờ kết thúc (24h)').fill('11:00')
    await page.getByLabel('Ghi chú lý do').fill(uniqueNote)

    // Step 1 preview conflicts
    const previewPromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/room-closures/preview-conflicts') &&
        res.request().method() === 'POST',
    )
    await page.getByRole('button', { name: 'Xem trước buổi trùng' }).click()
    const previewRes = await previewPromise
    expect(previewRes.status()).toBe(200)

    // Save-first create
    const createPromise = page.waitForResponse(
      (res) =>
        res.url().endsWith('/api/room-closures') && res.request().method() === 'POST',
    )
    await page.getByRole('button', { name: 'Lưu chặn phòng' }).click()
    const createRes = await createPromise
    expect(createRes.status()).toBe(201)

    await expect(page.getByText('Đã tạo lịch chặn phòng')).toBeVisible()
    await expect(page.getByText(uniqueNote)).toBeVisible({ timeout: 10000 })

    // Edit closure
    const row = page.locator('tr', { hasText: uniqueNote })
    await row.getByRole('button', { name: 'Sửa' }).click()
    await page.getByLabel('Ghi chú lý do').fill(updatedNote)
    const updatePromise = page.waitForResponse(
      (res) =>
        /\/api\/room-closures\/\d+$/.test(res.url()) && res.request().method() === 'PUT',
    )
    await page.getByRole('button', { name: 'Lưu thay đổi' }).click()
    expect((await updatePromise).status()).toBe(200)
    await expect(page.getByText(updatedNote)).toBeVisible({ timeout: 10000 })

    // Open Step 2 affected sessions modal
    const updatedRow = page.locator('tr', { hasText: updatedNote })
    const affectedPromise = page.waitForResponse(
      (res) =>
        /\/api\/room-closures\/\d+\/affected-sessions$/.test(res.url()) &&
        res.request().method() === 'GET',
    )
    await updatedRow.getByRole('button', { name: /Buổi ảnh hưởng|Xử lý buổi/i }).click()
    expect((await affectedPromise).status()).toBe(200)
    await expect(page.getByText(/Xử lý buổi bị ảnh hưởng/i)).toBeVisible()
    await page.getByRole('button', { name: 'Đóng', exact: true }).click()

    // Cancel closure to clean up DB
    await updatedRow.getByRole('button', { name: /Hủy lịch chặn/i }).click()
    const cancelPromise = page.waitForResponse(
      (res) =>
        /\/api\/room-closures\/\d+$/.test(res.url()) && res.request().method() === 'DELETE',
    )
    await page.getByRole('button', { name: 'Hủy chặn phòng' }).click()
    expect((await cancelPromise).status()).toBe(204)
    await expect(page.getByText('Đã hủy lịch chặn phòng')).toBeVisible()

    expect(pageErrors).toEqual([])
  })

  test('G14 full 2-step lifecycle: preview conflicts, create, edit, open affected-sessions queue, and delete', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/manager/holidays')
    await expect(
      page.getByRole('heading', { name: 'Ngày nghỉ lễ toàn trung tâm' }),
    ).toBeVisible({ timeout: 10000 })

    // Switch filter to 2027 so we never collide with seeded 2026 holidays
    await page.getByLabel('Lọc theo năm').selectOption('2027')

    const uniqueName = `Nghỉ lễ E2E G14 ${Date.now()}`
    const updatedName = `${uniqueName} (sửa)`

    await page.getByRole('button', { name: 'Thêm ngày nghỉ lễ' }).click()
    await page.getByLabel('Tên ngày nghỉ lễ').fill(uniqueName)
    await page.getByLabel('Từ ngày').fill('2027-08-20')
    await page.getByLabel('Đến ngày').fill('2027-08-21')

    // Step 1 preview
    const previewPromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/holiday-closures/preview-conflicts') &&
        res.request().method() === 'POST',
    )
    await page.getByRole('button', { name: 'Xem trước buổi trùng' }).click()
    expect((await previewPromise).status()).toBe(200)

    // Save-first create
    const createPromise = page.waitForResponse(
      (res) =>
        res.url().endsWith('/api/holiday-closures') && res.request().method() === 'POST',
    )
    await page.getByRole('button', { name: 'Lưu ngày nghỉ lễ' }).click()
    expect((await createPromise).status()).toBe(201)
    await expect(page.getByText(uniqueName)).toBeVisible({ timeout: 10000 })

    // Edit holiday
    const row = page.locator('tr', { hasText: uniqueName })
    await row.getByRole('button', { name: 'Sửa' }).click()
    await page.getByLabel('Tên ngày nghỉ lễ').fill(updatedName)
    const updatePromise = page.waitForResponse(
      (res) =>
        /\/api\/holiday-closures\/\d+$/.test(res.url()) && res.request().method() === 'PUT',
    )
    await page.getByRole('button', { name: 'Lưu thay đổi' }).click()
    expect((await updatePromise).status()).toBe(200)
    await expect(page.getByText(updatedName)).toBeVisible({ timeout: 10000 })

    // Open Step 2 affected sessions modal
    const updatedRow = page.locator('tr', { hasText: updatedName })
    const affectedPromise = page.waitForResponse(
      (res) =>
        /\/api\/holiday-closures\/\d+\/affected-sessions$/.test(res.url()) &&
        res.request().method() === 'GET',
    )
    await updatedRow.getByRole('button', { name: /Buổi ảnh hưởng|Xử lý buổi/i }).click()
    expect((await affectedPromise).status()).toBe(200)
    await expect(page.getByText(/Xử lý buổi bị ảnh hưởng/i)).toBeVisible()
    await page.getByRole('button', { name: 'Đóng', exact: true }).click()

    // Delete holiday to clean up DB
    await updatedRow.getByRole('button', { name: 'Xóa' }).click()
    const deletePromise = page.waitForResponse(
      (res) =>
        /\/api\/holiday-closures\/\d+$/.test(res.url()) && res.request().method() === 'DELETE',
    )
    await page.getByRole('button', { name: 'Xóa ngày nghỉ lễ' }).click()
    expect((await deletePromise).status()).toBe(204)
    await expect(page.getByText('Đã xóa ngày nghỉ lễ')).toBeVisible()

    expect(pageErrors).toEqual([])
  })
})
