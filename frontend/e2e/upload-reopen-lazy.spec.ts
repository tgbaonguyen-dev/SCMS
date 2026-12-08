import { expect, test } from '@playwright/test'
import {
  isBackendReady,
  loginViaUi,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from './helpers/auth.ts'

// Valid 1x1 transparent PNG (passes backend PNG magic-byte verification).
const VALID_1X1_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
)

test.describe('Image upload, G09 course reopen, and unified room adapters', () => {
  test('M02 Member uploads avatar via POST /api/uploads/images (category=avatars)', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.member)
    await page.goto('/member/profile')
    await expect(page.getByText('ĐỔI ẢNH ĐẠI DIỆN')).toBeVisible()

    const uploadResponsePromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/uploads/images') && res.request().method() === 'POST',
    )

    await page.locator('input[type="file"]').setInputFiles({
      name: 'avatar-e2e.png',
      mimeType: 'image/png',
      buffer: VALID_1X1_PNG,
    })

    const uploadRes = await uploadResponsePromise
    expect(uploadRes.status()).toBe(201)
    const body = (await uploadRes.json()) as { url: string }
    expect(body.url).toMatch(/^\/uploads\/avatars\/.+\.png$/)
    await expect(page.getByText('Đã tải ảnh đại diện')).toBeVisible()
    expect(pageErrors).toEqual([])
  })

  test('C08 Coach uploads profile photo via POST /api/uploads/images (category=coaches)', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.coach)
    await page.goto('/coach/profile')
    await page.getByRole('button', { name: 'Sửa hồ sơ' }).click()

    const uploadResponsePromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/uploads/images') && res.request().method() === 'POST',
    )

    await page.locator('input[type="file"]').setInputFiles({
      name: 'coach-e2e.png',
      mimeType: 'image/png',
      buffer: VALID_1X1_PNG,
    })

    const uploadRes = await uploadResponsePromise
    expect(uploadRes.status()).toBe(201)
    const body = (await uploadRes.json()) as { url: string }
    expect(body.url).toMatch(/^\/uploads\/coaches\/.+\.png$/)
    expect(pageErrors).toEqual([])
  })

  test('G06 Sports and G07 Rooms upload images via POST /api/uploads/images', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.manager)

    // G06 Sports
    await page.goto('/manager/sports')
    await page.getByRole('button', { name: 'Thêm môn học' }).click()
    const sportUploadPromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/uploads/images') && res.request().method() === 'POST',
    )
    await page.locator('input[type="file"]').setInputFiles({
      name: 'sport-e2e.png',
      mimeType: 'image/png',
      buffer: VALID_1X1_PNG,
    })
    const sportUploadRes = await sportUploadPromise
    expect(sportUploadRes.status()).toBe(201)
    const sportBody = (await sportUploadRes.json()) as { url: string }
    expect(sportBody.url).toMatch(/^\/uploads\/sports\/.+\.png$/)
    await expect(page.getByLabel('Đường dẫn ảnh')).toHaveValue(sportBody.url)

    // G07 Rooms
    await page.goto('/manager/rooms')
    await page.getByRole('button', { name: 'Thêm phòng mới' }).click()
    const roomUploadPromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/uploads/images') && res.request().method() === 'POST',
    )
    await page.locator('input[type="file"]').setInputFiles({
      name: 'room-e2e.png',
      mimeType: 'image/png',
      buffer: VALID_1X1_PNG,
    })
    const roomUploadRes = await roomUploadPromise
    expect(roomUploadRes.status()).toBe(201)
    const roomBody = (await roomUploadRes.json()) as { url: string }
    expect(roomBody.url).toMatch(/^\/uploads\/rooms\/.+\.png$/)
    await expect(page.getByLabel('Đường dẫn ảnh')).toHaveValue(roomBody.url)
    expect(pageErrors).toEqual([])
  })

  test('G09 Courses renders Reopen button for DISCONTINUED courses and handles inactive sport error', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.manager)

    let reopenCalls = 0
    await page.route('**/api/courses**', async (route) => {
      const req = route.request()
      if (req.method() === 'GET' && !req.url().includes('/reopen')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            items: [
              {
                id: 9991,
                sportId: 1,
                sportName: 'Yoga',
                name: 'Yoga Phục Hồi (Đã ngừng)',
                level: 'BASIC',
                standardSessions: 12,
                minStudents: 5,
                learningOutcomes: 'Cải thiện độ linh hoạt',
                syllabus: 'Tuần 1-4',
                suggestedPrice: 1200000,
                status: 'DISCONTINUED',
                classCount: 1,
                createdAt: '2026-12-01T00:00:00Z',
                updatedAt: '2026-12-01T00:00:00Z',
              },
            ],
            page: 1,
            pageSize: 10,
            totalCount: 1,
          }),
        })
        return
      }
      if (req.method() === 'POST' && req.url().endsWith('/api/courses/9991/reopen')) {
        reopenCalls += 1
        await route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({
            code: 'BUSINESS_ERROR',
            message: 'Không thể mở lại khóa học khi môn học của khóa không còn hoạt động.',
          }),
        })
        return
      }
      await route.continue()
    })

    await page.goto('/manager/courses')
    await expect(page.getByText('Yoga Phục Hồi (Đã ngừng)')).toBeVisible()
    await page.getByRole('button', { name: 'Mở lại khóa Yoga Phục Hồi (Đã ngừng)' }).click()
    await expect(page.getByText('Mở lại khóa Yoga Phục Hồi (Đã ngừng)?')).toBeVisible()
    await page.getByRole('button', { name: 'Mở lại', exact: true }).click()

    await expect(
      page.getByText('Không thể mở lại khóa học khi môn học của khóa không còn hoạt động.'),
    ).toBeVisible()
    expect(reopenCalls).toBe(1)
    expect(pageErrors).toEqual([])
  })
})
