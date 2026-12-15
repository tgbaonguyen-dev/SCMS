import { openManagedCoachProfile } from '../helpers/coach-profile.ts'
import { expect, test, type Locator } from '@playwright/test'
import {
  E2E_API_BASE_URL,
  getApiToken,
  isBackendReady,
  loginViaUi,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from '../helpers/auth.ts'
import { installWriteGuard } from '../helpers/write-guard.ts'


// Writes data: verified fail-closed against the disposable stack of e2e/runner.mjs (see helpers/write-guard.ts).
installWriteGuard()

// Valid 1x1 transparent PNG (passes backend PNG magic-byte verification).
const VALID_1X1_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
)

async function expectImageLoaded(img: Locator) {
  await expect(img).toBeVisible({ timeout: 10000 })
  await expect
    .poll(
      () =>
        img.evaluate((el) => {
          const node = el as HTMLImageElement
          return node.complete && node.naturalWidth > 0
        }),
      { timeout: 10000 },
    )
    .toBe(true)
}

test.describe('Image upload, G09 course reopen, and unified room adapters', () => {
  test('M02 Member uploads avatar, saves profile, and reloads with rendered image', async ({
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

    // Save profile and verify uploaded avatar persists and loads after reload
    const savePromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/members/me/profile') && res.request().method() === 'PUT',
    )
    await page.locator('button[type="submit"][form="member-profile-form"]').click()
    const saveRes = await savePromise
    expect(saveRes.ok()).toBeTruthy()

    await page.reload()
    const avatarImg = page.locator(`img[src*="${body.url}"]`).first()
    await expectImageLoaded(avatarImg)
    expect(pageErrors).toEqual([])
  })

  test('G03 Manager uploads coach profile photo, saves profile, and reloads with rendered image', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    await openManagedCoachProfile(page)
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

    const savePromise = page.waitForResponse(
      (res) => res.url().includes('/api/coaches/') && res.request().method() === 'PUT',
    )
    await page.getByRole('button', { name: 'Lưu hồ sơ công khai' }).click()
    const saveRes = await savePromise
    expect(saveRes.ok()).toBeTruthy()

    await openManagedCoachProfile(page)
    const coachImg = page.locator(`img[src*="${body.url}"]`).first()
    await expectImageLoaded(coachImg)
    expect(pageErrors).toEqual([])
  })

  test('G06 Sports and G07 Rooms upload images and render loaded previews', async ({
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
    await expectImageLoaded(page.locator(`img[src*="${sportBody.url}"]`).first())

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
    await expect(page.getByRole('dialog').locator('img')).toHaveAttribute('src', new RegExp(roomBody.url + '$'))

    // Verify uploaded room asset is served with 200 image/png
    const assetRes = await request.get(`${E2E_API_BASE_URL}${roomBody.url}`)
    expect(assetRes.status()).toBe(200)
    expect(assetRes.headers()['content-type']).toContain('image/png')
    expect(pageErrors).toEqual([])
  })

  test('G09 Courses reopens a real DISCONTINUED course via POST /api/courses/{id}/reopen and handles inactive sport error', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    const token = await getApiToken(request, SEEDED_ACCOUNTS.manager.email)
    const headers = { Authorization: `Bearer ${token}` }

    // Find an ACTIVE sport to create a temporary test course
    const sportsRes = await request.get(`${E2E_API_BASE_URL}/api/sports?status=ACTIVE&pageSize=10`, {
      headers,
    })
    expect(sportsRes.ok()).toBeTruthy()
    const sportsData = (await sportsRes.json()) as { items: Array<{ id: number; name: string }> }
    expect(sportsData.items.length).toBeGreaterThan(0)
    const activeSport = sportsData.items[0]

    const uniqueName = `E2E Reopen Course ${Date.now()}`
    const createRes = await request.post(`${E2E_API_BASE_URL}/api/courses`, {
      headers,
      data: {
        sportId: activeSport.id,
        name: uniqueName,
        level: 'BASIC',
        standardSessions: 8,
        minStudents: 4,
        learningOutcomes: 'Kiểm thử mở lại khóa học E2E',
        syllabus: 'Buổi 1-8 kiểm thử',
      },
    })
    expect(createRes.status()).toBe(201)
    const createdCourse = (await createRes.json()) as { id: number }

    try {
      // Discontinue the temp course via real API so it is DISCONTINUED
      const discRes = await request.post(
        `${E2E_API_BASE_URL}/api/courses/${createdCourse.id}/discontinue`,
        { headers },
      )
      expect(discRes.ok()).toBeTruthy()

      await loginViaUi(page, SEEDED_ACCOUNTS.manager)
      await page.goto('/manager/courses')
      await page.getByPlaceholder('Tìm theo tên khóa hoặc môn…').fill(uniqueName)
      await page.getByRole('button', { name: 'Tìm', exact: true }).click()

      await expect(page.getByText(uniqueName)).toBeVisible({ timeout: 10000 })
      await page.getByRole('button', { name: `Mở lại khóa ${uniqueName}` }).click()
      await expect(page.getByText(`Mở lại khóa ${uniqueName}?`)).toBeVisible()

      const reopenPromise = page.waitForResponse(
        (res) =>
          res.url().endsWith(`/api/courses/${createdCourse.id}/reopen`) &&
          res.request().method() === 'POST',
      )
      await page.getByRole('button', { name: 'Mở lại', exact: true }).click()
      const reopenRes = await reopenPromise
      expect(reopenRes.status()).toBe(200)
      const reopened = (await reopenRes.json()) as { status: string }
      expect(reopened.status).toBe('ACTIVE')

      await expect(page.getByText('Đã mở lại khóa học')).toBeVisible()
      await expect(page.getByRole('button', { name: `Ngừng mở khóa ${uniqueName}` })).toBeVisible()
    } finally {
      await request.delete(`${E2E_API_BASE_URL}/api/courses/${createdCourse.id}`, { headers })
    }

    // Also verify inactive-sport 400 error banner rendering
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
                name: 'Khóa Môn Ngừng Hoạt Động',
                level: 'BASIC',
                standardSessions: 12,
                minStudents: 5,
                learningOutcomes: 'Kiểm thử lỗi mở lại',
                syllabus: 'Tuần 1-4',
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
    await expect(page.getByText('Khóa Môn Ngừng Hoạt Động')).toBeVisible()
    await page.getByRole('button', { name: 'Mở lại khóa Khóa Môn Ngừng Hoạt Động' }).click()
    await page.getByRole('button', { name: 'Mở lại', exact: true }).click()
    await expect(
      page.getByText('Không thể mở lại khóa học khi môn học của khóa không còn hoạt động.'),
    ).toBeVisible()
    expect(pageErrors).toEqual([])
  })
})
