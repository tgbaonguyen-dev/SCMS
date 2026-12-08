export const MEMBERSHIP_STATUS = {
  PendingPayment: 'PendingPayment',
  Active: 'Active',
  Upcoming: 'Upcoming',
  Expired: 'Expired',
  Cancelled: 'Cancelled',
} as const

export type MembershipStatus = (typeof MEMBERSHIP_STATUS)[keyof typeof MEMBERSHIP_STATUS]

export interface MembershipPlan {
  id: string
  name: string
  durationDays: number
  priceVnd: number
  description: string
  isSelling: boolean
  badge?: string
}

export interface MembershipHistoryItem {
  id: string
  title: string
  periodLabel: string
  amountVnd: number
  paymentNote: string
  /** 'Unknown' keeps an unrecognised server status from being shown as a real lifecycle state. */
  status: MembershipStatus | 'Adjusted' | 'Unknown'
  startDateIso?: string
  endDateIso?: string
}

export interface MembershipSummary {
  activePlanName: string | null
  activeStartDateIso: string | null
  activeEndDateIso: string | null
  remainingDays: number
  upcomingPlanName: string | null
  upcomingStartDateIso: string | null
  upcomingEndDateIso: string | null
  chainEndDateIso: string | null
  maxAdditionalDays: number
  capDays: number
}

export interface MembershipCheckoutPreview {
  plan: MembershipPlan
  statusAfterPayment: 'Active' | 'Upcoming'
  startDateIso: string
  endDateIso: string
  totalRemainingDaysAfter: number
  capDays: number
  exceedsCap: boolean
  maxAllowedDays: number
}
