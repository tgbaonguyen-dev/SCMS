export const ROUTES = {
  PUBLIC: {
    HOME: '/',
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
