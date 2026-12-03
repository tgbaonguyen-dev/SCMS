import { ROUTES } from '@/config/routes'
import type { DashboardNavItem } from '@/layouts/DashboardLayout/DashboardLayout'

export function managerManagementNav(path: string, navigate: (path: string) => void): DashboardNavItem[] {
  const routes = [
    { path: ROUTES.MANAGER.HOME, label: 'Tổng quan' },
    { path: ROUTES.MANAGER.MEMBERS, label: 'Thành viên' },
    { path: ROUTES.MANAGER.STAFF, label: 'Nhân sự' },
    { path: ROUTES.MANAGER.PERMISSIONS, label: 'Phân quyền' },
    { path: ROUTES.MANAGER.REVIEWS, label: 'Đánh giá lớp/HLV (G18)' },
  ]

  return routes.map((route) => ({
    id: route.path,
    label: route.label,
    active: route.path === path,
    onClick: () => navigate(route.path),
  }))
}
