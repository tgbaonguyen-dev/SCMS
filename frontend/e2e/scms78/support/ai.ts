import { expect, type APIRequestContext } from '@playwright/test'
import { E2E_API_BASE_URL } from '../../helpers/auth.ts'
import { FX } from './fixtures.ts'

export interface PlanRow {
  id: number
  scope: string
  title: string
  content: string
  currentVersionNo: number
  effectiveDate: string
  effectiveTo: string
}

export async function createClassPlan(request: APIRequestContext, token: string, title: string, from: string, to: string): Promise<PlanRow> {
  const res = await request.post(`${E2E_API_BASE_URL}/api/classes/${FX.classId}/training-plans`, {
    headers: { Authorization: `Bearer ${token}` },
    data: { scope: 'CLASS', title, content: 'Nội dung gốc của kế hoạch', effectiveDate: from, effectiveTo: to },
  })
  expect(res.status()).toBe(201)
  return (await res.json()) as PlanRow
}

export async function getPlan(request: APIRequestContext, token: string, id: number): Promise<PlanRow | undefined> {
  const res = await request.get(`${E2E_API_BASE_URL}/api/classes/${FX.classId}/training-plans`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  return ((await res.json()) as PlanRow[]).find((p) => p.id === id)
}

export async function removePlan(request: APIRequestContext, token: string, id: number) {
  await request.delete(`${E2E_API_BASE_URL}/api/training-plans/${id}`, { headers: { Authorization: `Bearer ${token}` } })
}

/** Creates a finished AI recommendation for class 1 (mock provider answers immediately). */
export async function createRecommendation(request: APIRequestContext, token: string): Promise<number> {
  // The backend limits AI requests per minute (HTTP 429 + Retry-After): wait and retry, never skip.
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const created = await request.post(`${E2E_API_BASE_URL}/api/ai/recommendations`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { classId: FX.classId },
    })
    if (created.status() === 429) {
      const wait = Number(created.headers()['retry-after'] ?? '15')
      await new Promise((r) => setTimeout(r, Math.min(Math.max(wait, 5), 65) * 1000))
      continue
    }
    expect(created.status(), 'AI recommendation could not be created').toBe(202)
    const rec = (await created.json()) as { id: number; status: string }
    expect(rec.status).toBe('DONE')
    return rec.id
  }
  throw new Error('AI recommendation endpoint stayed rate-limited (429) after 8 attempts; check the daily quota (20) of coach.minh on this database.')
}
