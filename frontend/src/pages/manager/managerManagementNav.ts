import { ROUTES } from '@/config/routes'
import type { DashboardNavItem } from '@/layouts/DashboardLayout/DashboardLayout'

export function managerManagementNav(path: string, navigate: (path: string) => void): DashboardNavItem[] {
  const routes = [
    { path: ROUTES.MANAGER.HOME, label: 'Tổng quan (G01)' },
    { path: ROUTES.MANAGER.MEMBERS, label: 'Thành viên' },
    { path: ROUTES.MANAGER.STAFF, label: 'Nhân sự' },
    { path: ROUTES.MANAGER.PERMISSIONS, label: 'Phân quyền' },
    { path: ROUTES.MANAGER.REPORTS, label: 'Báo cáo (G15)' },
    { path: ROUTES.MANAGER.AUDIT_LOGS, label: 'Nhật ký thao tác (G16)' },
    { path: ROUTES.MANAGER.SETTINGS, label: 'Cấu hình hệ thống (G17)' },
  ]

  return routes.map((route) => ({
    id: route.path,
    label: route.label,
    active: route.path === path,
    onClick: () => navigate(route.path),
  }))
}
