import { expect, test } from '@playwright/test'
import { isBackendReady, loginViaUi, SEEDED_ACCOUNTS, trackPageErrors } from '../helpers/auth.ts'

/**
 * Every system_settings key has a Vietnamese label in the audit log (G16) and the settings screen (G17).
 * Business-read-only: the audit list is answered with route.fulfill; the settings screen only reads.
 */
const LABELS: Record<string, string> = {
  'auth.otp_expiry_minutes': 'Thời hạn mã OTP',
  'auth.otp_max_attempts': 'Số lần nhập sai OTP tối đa',
  'auth.otp_resend_cooldown_seconds': 'Thời gian chờ gửi lại mã OTP (giây)',
  'auth.login_max_failed_attempts': 'Số lần sai mật khẩu tối đa',
  'auth.login_lockout_minutes': 'Thời gian tạm khóa đăng nhập (phút)',
  'membership.max_remaining_days': 'Thời hạn gói cộng dồn tối đa',
  'membership.expiry_reminder_days': 'Nhắc gói sắp hết hạn trước (ngày)',
  'payment.order_expiry_minutes': 'Thời hạn đơn chờ thanh toán',
  'payment.reconcile_interval_minutes': 'Chu kỳ đối soát thanh toán (phút)',
  'class.almost_full_threshold_pct': 'Ngưỡng nhãn Sắp đầy (%)',
  'class.session_reminder_hours': 'Nhắc buổi học sắp tới trước (giờ)',
  'class.low_enrollment_alert_hours': 'Cảnh báo thiếu sĩ số trước buổi đầu (giờ)',
  'class.cancel_choice_deadline_days': 'Hạn chọn phương án khi trung tâm hủy lớp (ngày)',
  'policy.cancel_class_min_hours': 'Hủy cả lớp tối thiểu trước buổi đầu (giờ)',
  'policy.modify_session_min_hours': 'Hủy, đổi giờ hoặc đổi phòng một buổi trước (giờ)',
  'policy.member_cancel_refund_hours': 'Hạn hoàn tiền khi hủy lớp (giờ)',
  'training.attendance_cutoff_time': 'Giờ chốt điểm danh trong ngày học',
  'training.review_window_days': 'Thời gian mở đánh giá sau khi lớp kết thúc (ngày)',
  'training.coach_rating_min_reviews': 'Số lượt đánh giá tối thiểu để hiện điểm HLV',
  'ai.enabled': 'Bật gợi ý bài tập bằng AI',
  'ai.daily_limit_per_coach': 'Giới hạn gợi ý AI/ngày',
  'ai.daily_limit_global': 'Giới hạn gợi ý AI toàn trung tâm/ngày',
}

test.describe('SCMS-88: settings and audit labels', () => {
  test('G16 names every setting key in the change detail and never shows the raw key', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const pageErrors = trackPageErrors(page)
    await loginViaUi(page, SEEDED_ACCOUNTS.manager)

    const keys = Object.keys(LABELS)
    const oldValues = Object.fromEntries(keys.map((key) => [key, '1']))
    const newValues = Object.fromEntries(keys.map((key) => [key, '2']))
    await page.route('**/api/audit-logs**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [{
            id: 9001, occurredAt: '2026-12-14T02:00:00Z', actorId: 1, actorName: 'Quản lý hệ thống', actorRole: 'MANAGER',
            actionGroup: 'SETTINGS', action: 'SYSTEM_SETTING_UPDATED', entityType: 'SystemSetting', entityId: 'batch',
            summary: 'Cập nhật cấu hình hệ thống', reason: null,
            oldValues: JSON.stringify(oldValues), newValues: JSON.stringify(newValues),
          }],
          page: 1, pageSize: 50, totalCount: 1,
        }),
      })
    })

    await page.goto('/manager/audit-logs')
    await page.getByRole('button', { name: 'Xem chi tiết' }).click()
    const dialog = page.getByRole('dialog')
    for (const [key, label] of Object.entries(LABELS)) {
      await expect(dialog.getByText(label, { exact: true }), `${key} must read "${label}"`).toBeVisible()
      await expect(dialog.getByText(key, { exact: true }), `${key} must not be shown raw`).toHaveCount(0)
    }
    expect(pageErrors).toEqual([])
  })

  test('G17 labels the refund deadline setting and groups it with the other policy hours', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/manager/settings')
    await expect(page.getByText('Hạn hoàn tiền khi hủy lớp (giờ)', { exact: true })).toBeVisible()
    await expect(page.getByText('Mặc định: 24 giờ (Cho phép: 0–168)')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Nhóm: POLICY' })).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Nhóm: Giờ quy định', exact: true })).toHaveCount(1)
  })
})
