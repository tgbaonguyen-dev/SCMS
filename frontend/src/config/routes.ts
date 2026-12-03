export const ROUTES = {
  PUBLIC: {
    HOME: '/',
    CLASSES: '/classes',
    CLASS_DETAIL: '/classes/:classId',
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
    MEMBERSHIPS: '/member/memberships',
    MEMBERSHIP_CHECKOUT: '/member/memberships/checkout',
    PAYMENT_QR: '/member/payments/qr',
    CANCELLED_CHOICE: '/member/enrollments/resolve',
    RECEIPTS: '/member/receipts',
    SUPPORT: '/member/support',
    PROFILE: '/member/profile',
  },
  RECEPTION: {
    HOME: '/reception',
  },
  COACH: {
    HOME: '/coach',
  },
  MANAGER: {
    HOME: '/manager',
    REPORTS: '/manager/reports',
    AUDIT_LOGS: '/manager/audit-logs',
    SETTINGS: '/manager/settings',
  },
} as const
