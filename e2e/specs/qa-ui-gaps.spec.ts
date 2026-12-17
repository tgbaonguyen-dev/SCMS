import { chooseOption } from '../helpers/base-ui-select.ts'
import { expect, test } from '@playwright/test'
import {
  isBackendReady,
  loginCached,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from '../helpers/auth.ts'
import { installWriteGuard } from '../helpers/write-guard.ts'


// Writes data: verified fail-closed against the disposable stack of e2e/runner.mjs (see helpers/write-guard.ts).
installWriteGuard()

test.describe('QA UI Gaps Polish (UI-01 to UI-06)', () => {
  test('G08 supports soft-deleting unused equipment and surfaces 409 error when assigned to room', async ({
    page,
    request,
  }) => {
    test.setTimeout(60_000)
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginCached(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/manager/equipment')
    await expect(page.getByRole('heading', { name: 'Thiết Bị', exact: true })).toBeVisible({
      timeout: 10000,
    })

    // Attempt deleting an equipment that is already assigned to a room -> 409 Conflict banner
    const searchField = page.getByLabel('Tìm thiết bị', { exact: true })
    await searchField.fill('Thảm tập Yoga')
    await searchField.press('Enter')
    const assignedRow = page.locator('tbody tr').filter({ hasText: 'Thảm tập Yoga' }).first()
    await expect(assignedRow).toBeVisible({ timeout: 10000 })
    const conflictPromise = page.waitForResponse(
      (res) => res.url().includes('/api/equipment/') && res.request().method() === 'DELETE',
    )
    await assignedRow.getByRole('button', { name: /Xóa thiết bị/i }).click()
    const conflictDialog = page.getByRole('dialog')
    await expect(conflictDialog).toBeVisible()
    await conflictDialog.getByRole('button', { name: 'Xóa thiết bị', exact: true }).click()
    expect((await conflictPromise).status()).toBe(409)
    await expect(page.getByText(/gán trong phòng tập|phiếu báo hỏng/i)).toBeVisible({
      timeout: 10000,
    })

    // Create a temporary equipment, then soft-delete it cleanly (204)
    const tempName = `Dây nhảy E2E ${Date.now()}`
    await page.getByRole('button', { name: 'Thêm thiết bị' }).click()
    const createDialog = page.getByRole('dialog')
    await createDialog.getByLabel(/Tên thiết bị/i).fill(tempName)
    await chooseOption(createDialog.getByTestId('equipment-category'), 'Dụng cụ bổ trợ')
    await chooseOption(createDialog.getByRole('combobox', { name: /Đơn vị tính/i }), 'sợi')
    const createPromise = page.waitForResponse(
      (res) => res.url().endsWith('/api/equipment') && res.request().method() === 'POST',
    )
    await createDialog.getByRole('button', { name: 'Lưu', exact: true }).click()
    expect((await createPromise).status()).toBe(201)

    // Filter to find newly created equipment and delete it
    await page.getByRole('searchbox', { name: 'Tìm thiết bị' }).fill(tempName)
    await page.getByRole('button', { name: 'Tìm', exact: true }).click()
    const tempRow = page.locator('tbody tr').filter({ hasText: tempName }).first()
    await expect(tempRow).toBeVisible({ timeout: 10000 })

    const deletePromise = page.waitForResponse(
      (res) => res.url().includes('/api/equipment/') && res.request().method() === 'DELETE',
    )
    await tempRow.getByRole('button', { name: `Xóa thiết bị ${tempName}` }).click()
    const confirmDialog = page.getByRole('dialog')
    await expect(confirmDialog).toBeVisible()
    await confirmDialog.getByRole('button', { name: 'Xóa thiết bị', exact: true }).click()
    expect((await deletePromise).status()).toBe(204)

    await expect(page.getByText('Đã xóa thiết bị')).toBeVisible({ timeout: 10000 })
    await expect(page.locator('tbody tr').filter({ hasText: tempName })).toHaveCount(0)

    expect(pageErrors).toEqual([])
  })

  test('R07 adjusts an issued invoice with client validation and updates the receipts table', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    // Manager has receipt.void (for both Void and Adjust actions) enabled by default in schema.sql
    await loginCached(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/reception/orders')
    await expect(page.getByRole('heading', { name: 'Đơn Hàng & Biên Nhận' })).toBeVisible({
      timeout: 10000,
    })

    await page.getByRole('tab', { name: /Biên nhận/i }).click()
    const firstAdjustBtn = page.getByRole('button', { name: 'Điều chỉnh biên nhận' }).first()
    await expect(firstAdjustBtn).toBeVisible({ timeout: 10000 })
    await firstAdjustBtn.click()

    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()

    // Unchanged content validation
    await dialog.getByRole('textbox', { name: /Lý do điều chỉnh/i }).fill('Lý do hợp lệ')
    await dialog.getByRole('button', { name: 'Lưu điều chỉnh' }).click()
    await expect(dialog.getByText(/thay đổi ít nhất Tên người nộp hoặc Nội dung/i)).toBeVisible()

    // Short reason validation (< 5 chars)
    const contentField = dialog.getByLabel(/Nội dung biên nhận/i)
    const oldContent = await contentField.inputValue()
    await contentField.fill(`${oldContent} · ĐC`)
    await dialog.getByRole('textbox', { name: /Lý do điều chỉnh/i }).fill('abc')
    await dialog.getByRole('button', { name: 'Lưu điều chỉnh' }).click()
    await expect(dialog.getByText(/từ 5 đến 500 ký tự/i)).toBeVisible()

    // Valid adjust request
    await dialog.getByRole('textbox', { name: /Lý do điều chỉnh/i }).fill('Hiệu chỉnh nội dung biên nhận theo yêu cầu tại quầy')
    const adjustPromise = page.waitForResponse(
      (res) => res.url().includes('/adjust') && res.request().method() === 'POST',
    )
    await dialog.getByRole('button', { name: 'Lưu điều chỉnh' }).click()
    expect((await adjustPromise).status()).toBe(201)

    await expect(page.getByText(/Đã tạo biên nhận điều chỉnh/i)).toBeVisible({ timeout: 10000 })
    await expect(page.getByText('Biên nhận điều chỉnh').first()).toBeVisible({ timeout: 10000 })

    expect(pageErrors).toEqual([])
  })

  test('Public pages P01/P02/P05 use distinct sport banners, distinct coach avatars, and unified Vietnamese copy', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    // 1. Landing page (/)
    await page.goto('/')
    await expect(page.getByRole('heading', { name: /TẬP LUYỆN ĐA MÔN/i })).toBeVisible({
      timeout: 10000,
    })
    const landingBody = await page.evaluate(() => document.body.innerText)
    expect(landingBody).not.toContain('Gói hội viên')
    expect(landingBody).not.toContain('GÓI HỘI VIÊN')
    expect(landingBody).not.toContain('(VND)')

    await expect(page.locator('article').first()).toBeVisible({ timeout: 10000 })
    // Wait until async coach cards render in the coaches showcase section
    await expect(page.locator('section').filter({ hasText: 'HUẤN LUYỆN VIÊN' }).locator('article')).toHaveCount(3, {
      timeout: 10000,
    })

    const landingImgStats = await page.evaluate(() => {
      const imgs = Array.from(document.querySelectorAll('img'))
      return {
        total: imgs.length,
        broken: imgs.filter((i) => !i.complete || i.naturalWidth === 0).length,
        uniqueCount: new Set(imgs.map((i) => i.src)).size,
      }
    })
    expect(landingImgStats.broken).toBe(0)
    expect(landingImgStats.uniqueCount).toBeGreaterThanOrEqual(8)

    // Other specs can open more classes, including multiple classes of the same sport.
    await page.goto('/classes')
    const banners = page.getByRole('img', { name: /^(Cầu Lông Nâng Cao K02|Bóng Bàn Nhập Môn K01)$/ })
    await expect(banners).toHaveCount(2)
    const sources = await banners.evaluateAll(images => images.map(image => image.getAttribute('src')))
    expect(sources.every(Boolean)).toBe(true)
    expect(new Set(sources).size).toBe(2)

    // 3. Coaches page (/coaches) - all 4 coaches must have distinct portraits
    await page.goto('/coaches')
    await expect(page.getByRole('heading', { name: /HUẤN LUYỆN VIÊN/i })).toBeVisible({
      timeout: 10000,
    })
    await expect(page.locator('article img').first()).toBeVisible({ timeout: 10000 })
    const coachSrcs = await page.evaluate(() => {
      const imgs = Array.from(document.querySelectorAll('article img')) as HTMLImageElement[]
      return imgs.map((i) => ({ src: i.src, ok: i.complete && i.naturalWidth > 0 }))
    })
    expect(coachSrcs.length).toBeGreaterThanOrEqual(4)
    expect(coachSrcs.every((c) => c.ok)).toBe(true)
    expect(new Set(coachSrcs.map((c) => c.src)).size).toBe(coachSrcs.length)

    expect(pageErrors).toEqual([])
  })
})
