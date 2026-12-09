import { usePortalPermissionCheck } from '@/app/router/portalPermissionsContext'
import { canAccessPortalRoute, internalRoutes } from '@/config/portalAccess'
import { ROUTES } from '@/config/routes'
import { useAuth } from '@/hooks/useAuth'

export interface TrainingLink {
  path: string
  title: string
  description: string
}

const TRAINING_SCREENS: TrainingLink[] = [
  { path: ROUTES.COACH.PLANS, title: 'Kế hoạch tập', description: 'Kế hoạch của lớp và của từng học viên, kèm lịch sử phiên bản.' },
  { path: ROUTES.COACH.MEMBER_PROFILE, title: 'Nhận xét và hồ sơ học viên', description: 'Nhận xét tiến độ theo từng học viên của lớp.' },
  { path: ROUTES.COACH.SESSIONS, title: 'Buổi học và tin nhắn', description: 'Điểm danh, kết quả và tin nhắn Huấn luyện viên đã gửi cho lớp.' },
]

/** Only the training screens the signed-in user may open, by the same rule that guards the route. */
export function useTrainingLinks(): TrainingLink[] {
  const { session } = useAuth()
  const { permissions } = usePortalPermissionCheck()
  if (!session) return []
  return TRAINING_SCREENS.filter((screen) => {
    const access = internalRoutes.find((route) => route.path === screen.path)
    return access !== undefined && canAccessPortalRoute(access, session.user.role, permissions)
  })
}
