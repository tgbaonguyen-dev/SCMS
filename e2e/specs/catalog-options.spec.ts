import { expect, test } from '@playwright/test'
import { E2E_API_BASE_URL, getApiToken, loginCached, SEEDED_ACCOUNTS } from '../helpers/auth.ts'
import { installWriteGuard } from '../helpers/write-guard.ts'

installWriteGuard()

for (const catalog of ['room-types', 'equipment-units'] as const) {
  test(`${catalog}: manager maintains options and cannot remove a referenced name`, async ({ page, request }) => {
    const rooms = catalog === 'room-types'
    const url = `${E2E_API_BASE_URL}/api/${catalog}`
    const records = `${E2E_API_BASE_URL}/api/${rooms ? 'rooms' : 'equipment'}`
    const headers = { Authorization: `Bearer ${await getApiToken(request, SEEDED_ACCOUNTS.manager.email)}` }
    const coach = await getApiToken(request, SEEDED_ACCOUNTS.coach.email)
    expect((await request.post(url, { headers: { Authorization: `Bearer ${coach}` }, data: { name: 'Coach' } })).status()).toBe(403)
    await loginCached(page, SEEDED_ACCOUNTS.manager)
    await page.goto(rooms ? '/manager/rooms' : '/manager/equipment')
    await page.getByTestId(catalog).click()
    const name = `E2E ${catalog} ${Date.now()}`
    const save = page.getByTestId('save-option')
    const input = page.getByTestId('option-name')
    await input.fill(name)
    const created = page.waitForResponse(r => r.url() === url && r.request().method() === 'POST')
    await save.click()
    const response = await created
    expect(response.status(), await response.text()).toBe(201)
    const { id } = await response.json() as { id: number }
    const itemUrl = `${url}/${id}`
    const duplicate = await request.post(url, { headers, data: { name: `  ${name.toUpperCase()} ` } })
    expect(duplicate.status()).toBe(409)
    const remove = page.getByTestId(`delete-option-${id}`)
    const confirm = page.getByTestId('confirm-option-delete')
    await remove.click()
    const removed = page.waitForResponse(r => r.url() === itemUrl && r.request().method() === 'DELETE')
    await confirm.click()
    expect((await removed).status()).toBe(204)
    const data = rooms ? { name, roomType: name, capacity: 8, sportIds: [1] } : { name, unit: name, category: 'OTHER' }
    const invalid = await request.post(records, { headers, data })
    expect(invalid.status(), await invalid.text()).toBe(400)
    await input.fill(name)
    const recreated = page.waitForResponse(r => r.url() === url && r.request().method() === 'POST')
    await save.click()
    const option = await (await recreated).json() as { id: number }
    const record = await request.post(records, { headers, data })
    expect(record.status(), await record.text()).toBe(201)
    const row = await record.json() as { id: number }
    await page.getByTestId(`edit-option-${option.id}`).click()
    await input.fill(name + ' B')
    const renamed = page.waitForResponse(r => r.url() === `${url}/${option.id}` && r.request().method() === 'PUT')
    await save.click()
    expect((await renamed).status()).toBe(200)
    const detail = await request.get(`${records}/${row.id}`, { headers })
    expect(await detail.json()).toMatchObject({ [rooms ? 'roomType' : 'unit']: name + ' B' })
    await page.getByTestId(`delete-option-${option.id}`).click()
    const blocked = page.waitForResponse(r => r.url() === `${url}/${option.id}` && r.request().method() === 'DELETE')
    await confirm.click()
    expect((await blocked).status()).toBe(409)
    await expect(page.getByRole('alert')).toBeVisible()
  })
}
