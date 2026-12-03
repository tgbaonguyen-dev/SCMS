export const ROUTES = {
  PUBLIC: {
    HOME: '/',
    CLASSES: '/classes',
    CLASS_DETAIL: '/classes/:classId',
    PLANS: '/plans',
    COACHES: '/coaches',
    COACH_DETAIL: '/coaches/:coachId',
    SUPPORT: '/support',
  },
  AUTH: {
    LOGIN: '/login',
    LOGGED_OUT: '/logged-out',
    REGISTER: '/register',
    ACTIVATE: '/activate',
    FORGOT_PASSWORD: '/forgot-password',
    CHANGE_PASSWORD: '/change-password',
  },
  MEMBER: {
    HOME: '/member',
    SCHEDULE: '/member/schedule',
    CLASSES: '/member/classes',
    MY_CLASSES: '/member/my-classes',
    MY_CLASS_DETAIL: '/member/my-classes/:classId',
    MEMBERSHIPS: '/member/memberships',
    MEMBERSHIP_CHECKOUT: '/member/memberships/checkout',
    PAYMENT_QR: '/member/payments/qr',
    CANCELLED_CHOICE: '/member/enrollments/resolve',
    RECEIPTS: '/member/receipts',
    SUPPORT: '/member/support',
    PROFILE: '/member/profile',
    HEALTH: '/member/health',
  },
  SHARED: {
    NOTIFICATIONS: '/notifications',
    FORBIDDEN: '/403',
    NOT_FOUND: '/404',
    SERVER_ERROR: '/500',
  },
  RECEPTION: {
    HOME: '/reception',
  },
  COACH: {
    HOME: '/coach',
  },
  MANAGER: {
    HOME: '/manager',
  },
} as const
