import { expect, type Locator, type Page } from '@playwright/test'
import { chooseOption, selectTrigger, type OptionName } from '../../helpers/base-ui-select.ts'
import { FX } from './fixtures.ts'

/**
 * Navigation helpers for the Coach screens whose structure changed with the UI overhaul (PR #109). They keep the
 * business flow of the old specs (choose a class, choose a session) and drive the real controls.
 *
 * Attendance / results workspace (`/coach/sessions`): it opens on the weekly calendar. The "Lớp học" and "Buổi học"
 * Selects belong to the quick picker ("Chọn nhanh"), so the picker is switched first. The state is local to the page,
 * so after a reload the helper switches again.
 */

/** Switch the session picker to "Chọn nhanh" (idempotent) and wait until its Selects exist. */
export async function openQuickSessionPicker(page: Page): Promise<void> {
  const mode = page.getByRole('group', { name: 'Chế độ chọn buổi học' })
  const quick = mode.getByRole('button', { name: 'Chọn nhanh' })
  await expect(quick).toBeVisible()
  if ((await quick.getAttribute('aria-pressed')) !== 'true') {
    await quick.click()
  }
  await expect(quick).toHaveAttribute('aria-pressed', 'true')
  await expect(selectTrigger(page, 'Lớp học')).toBeVisible()
}

/** Choose a class in the quick picker by the label shown in its list, e.g. "Bơi Ếch Cơ Bản K01 (Bơi lội)". */
export async function pickClass(page: Page, classLabel: OptionName): Promise<void> {
  await openQuickSessionPicker(page)
  await chooseOption(selectTrigger(page, 'Lớp học'), classLabel)
}

/** Option name of session #seqNo of a class in the "Buổi học" list: "Buổi #2 · 13/12/2026 07:30", optionally followed by a state or the coach in charge. */
export function sessionOption(seqNo: number): RegExp {
  return new RegExp(`^Buổi #${seqNo} · `)
}

/** Sequence number (1-based) of a fixture session id, so existing call sites that pass `sessionId(n)` keep working. */
export function seqNoOfSession(id: number): number {
  const index = FX.sessionIds.indexOf(id)
  if (index < 0) throw new Error(`Session ${id} is not one of the fixture sessions ${JSON.stringify(FX.sessionIds)}.`)
  return index + 1
}

/** Choose a fixture session (by id) in the quick picker. The class must be chosen first. */
export async function pickSession(page: Page, id: number): Promise<void> {
  await chooseOption(selectTrigger(page, 'Buổi học'), sessionOption(seqNoOfSession(id)))
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * The class filter of the Coach list screens (training plans, AI history). Its trigger has no label of its own, only the
 * text "Lọc theo lớp:" next to it, so it is found through that text and the Select inside the same row.
 */
export function classFilterSelect(page: Page): Locator {
  return page.getByText('Lọc theo lớp:').locator('xpath=..').getByRole('combobox')
}

/** Option of the class filter for a class (the list shows the class name only). */
export function classFilterOption(className: string): string {
  return className
}

/** Option of the AI request form's class list: "<name> (<n> HV…)". */
export function aiClassOption(className: string): RegExp {
  return new RegExp(`^${escapeRegExp(className)} \\(\\d+ HV`)
}

/** Option of the AI request form's member list: "<name> (<code>) — Đã/Chưa đồng ý AI". */
export function aiMemberOption(memberName: string): RegExp {
  return new RegExp(`^${escapeRegExp(memberName)} \\(`)
}

/** The "Kế hoạch đích" Select of an opened AI recommendation. */
export function aiTargetPlanSelect(page: Page): Locator {
  return selectTrigger(page, /Kế hoạch đích/)
}

/** "Cập nhật: <title> (v1 → v2)" option for an existing plan, found by its title. */
export function targetPlanOption(title: string): RegExp {
  return new RegExp(`^Cập nhật: ${escapeRegExp(title)} \\(v\\d+ → v\\d+\\)$`)
}

/** The option of "Kế hoạch đích" that creates a new plan instead of updating one. */
export const NEW_PLAN_OPTION = '+ Tạo kế hoạch tập mới (v1)'
