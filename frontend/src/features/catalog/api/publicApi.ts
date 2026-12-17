import { env } from '@/config/env'
import { httpRequest } from '@/lib/http/httpClient'
import type { PagedResult, PaginationQuery } from '@/types/api.types'
import {
  mapPublicClassDtoToUi,
  type BackendPublicClassDto,
} from '@/features/scheduling/api/schedulingApi'
import type { OpenClassItem } from '@/features/scheduling/types/scheduling.types'

/* --- Backend DTO Contracts (SCMS.Business.Services.Public) --- */

interface BackendOpeningHourDto {
  day: number
  open: string
  close: string
  closed: boolean
}

interface BackendPublicSportDto {
  openClassCount: number
  id: number
  name: string
  description?: string | null
  imageUrl?: string | null
}

interface BackendPublicLandingDto {
  featuredSports: BackendPublicSportDto[]
  openingHours: BackendOpeningHourDto[]
  openClassCount: number
}

interface BackendPublicCoachDto {
  id: number
  fullName: string
  avatarUrl?: string | null
  bio?: string | null
  yearsExperience?: number | null
  specialties?: string | null
  certifications: string[]
  avgRating?: number | null
  reviewCount: number
}

interface BackendPublicCoachDetailDto {
  profile: BackendPublicCoachDto
  openClasses: BackendPublicClassDto[]
}

/* --- UI Domain Contracts --- */

export interface PublicOpeningHourItem {
  dayOfWeek: number
  dayLabel: string
  openTime: string
  closeTime: string
  isClosed?: boolean
}

export interface PublicCoachCardItem {
  id: string
  indexTag: string
  fullName: string
  avatarUrl?: string
  specialtyTag: string
  sports: string[]
  yearsExperience: number
  certifications: string
  bio: string
  avgRating: number | null
  reviewCount: number
  openClassIds: string[]
  openClasses?: OpenClassItem[]
}

export interface PublicLandingDto {
  featuredSports: Array<{ id: string; name: string; tagline: string; openClassCount: number }>
  openingHours: PublicOpeningHourItem[]
  openClassCount: number
}

const DAY_LABELS: Record<number, string> = {
  1: 'Thứ 2',
  2: 'Thứ 3',
  3: 'Thứ 4',
  4: 'Thứ 5',
  5: 'Thứ 6',
  6: 'Thứ 7',
  7: 'Chủ nhật',
}

/* --- Seeded Fallback Data (used only when VITE_USE_MOCK_API=true) --- */

export const MOCK_OPENING_HOURS: PublicOpeningHourItem[] = [
  { dayOfWeek: 1, dayLabel: 'Thứ 2', openTime: '05:30', closeTime: '22:00' },
  { dayOfWeek: 2, dayLabel: 'Thứ 3', openTime: '05:30', closeTime: '22:00' },
  { dayOfWeek: 3, dayLabel: 'Thứ 4', openTime: '05:30', closeTime: '22:00' },
  { dayOfWeek: 4, dayLabel: 'Thứ 5', openTime: '05:30', closeTime: '22:00' },
  { dayOfWeek: 5, dayLabel: 'Thứ 6', openTime: '05:30', closeTime: '22:00' },
  { dayOfWeek: 6, dayLabel: 'Thứ 7', openTime: '06:00', closeTime: '21:00' },
  { dayOfWeek: 7, dayLabel: 'Chủ nhật', openTime: '06:00', closeTime: '21:00' },
]

export const MOCK_PUBLIC_COACHES: PublicCoachCardItem[] = [
  {
    id: 'coach-minh-quan',
    indexTag: '01 · BOXING & THỂ LỰC',
    fullName: 'Nguyễn Minh Quân',
    specialtyTag: 'Boxing & Thể lực đối kháng',
    sports: ['Boxing', 'HIIT'],
    yearsExperience: 7,
    certifications: 'Chứng chỉ HLV Boxing Quốc gia · NASM-CPT',
    bio: '7 năm huấn luyện võ thuật đối kháng và thể lực chuyên sâu.',
    avgRating: 4.9,
    reviewCount: 42,
    openClassIds: ['cls-boxing-k12', 'cls-stretch-free'],
  },
]

function mapOpeningHourDto(dto: BackendOpeningHourDto): PublicOpeningHourItem {
  return {
    dayOfWeek: dto.day,
    dayLabel: DAY_LABELS[dto.day] ?? `Thứ ${dto.day}`,
    openTime: dto.open.slice(0, 5),
    closeTime: dto.close.slice(0, 5),
    isClosed: dto.closed,
  }
}

function mapCoachDto(
  dto: BackendPublicCoachDto,
  index: number,
  openClasses?: BackendPublicClassDto[],
): PublicCoachCardItem {
  const sports = (dto.specialties ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const indexNum = String(index + 1).padStart(2, '0')
  const mappedClasses = openClasses?.map(mapPublicClassDtoToUi)
  return {
    id: String(dto.id),
    indexTag: `${indexNum} · ${(sports[0] ?? 'HUẤN LUYỆN VIÊN').toUpperCase()}`,
    fullName: dto.fullName,
    avatarUrl: dto.avatarUrl ?? undefined,
    specialtyTag: dto.specialties || 'Huấn luyện viên chuyên môn Kinetra',
    sports: sports.length > 0 ? sports : ['Thể lực'],
    yearsExperience: dto.yearsExperience ?? 0,
    certifications:
      dto.certifications?.length > 0
        ? dto.certifications.join(' · ')
        : 'Chứng chỉ chuyên môn Kinetra',
    bio: dto.bio ?? 'Huấn luyện viên chuyên môn tại Kinetra Sports Center.',
    avgRating: dto.reviewCount >= 3 ? (dto.avgRating ?? null) : null,
    reviewCount: dto.reviewCount,
    openClassIds: (openClasses ?? []).map((c) => String(c.id)),
    openClasses: mappedClasses,
  }
}

/* --- REST API Functions (AllowAnonymous) --- */

/** UC19 (P01) — GET /api/public/landing */
export async function getPublicLandingApi(signal?: AbortSignal): Promise<PublicLandingDto> {
  if (env.useMockApi) {
    return {
      featuredSports: [
        { id: 'boxing', name: 'Boxing', tagline: 'Bộ pháp, tổ hợp đòn & phản xạ đối kháng', openClassCount: 2 },
        { id: 'yoga', name: 'Yoga Flow', tagline: 'Linh hoạt cột sống & cân bằng hơi thở', openClassCount: 1 },
        { id: 'swim', name: 'Bơi lội 25m', tagline: 'Kỹ thuật bơi sải & nhịp thở hai bên', openClassCount: 1 },
      ],
      openingHours: MOCK_OPENING_HOURS,
      openClassCount: 6,
    }
  }
  const raw = await httpRequest<BackendPublicLandingDto>('/api/public/landing', {
    method: 'GET',
    auth: false,
    signal,
  })
  return {
    featuredSports: (raw.featuredSports ?? []).map((s) => ({
      id: String(s.id),
      name: s.name,
      tagline: s.description ?? 'Lớp học bài bản theo lộ trình tại Kinetra',
      openClassCount: s.openClassCount,
    })),
    openingHours: (raw.openingHours ?? []).map(mapOpeningHourDto),
    openClassCount: raw.openClassCount ?? 0,
  }
}

/** UC19 (P05) — GET /api/public/coaches */
export async function getPublicCoachesApi(
  query: PaginationQuery & { sportId?: number | string } = {},
  signal?: AbortSignal,
): Promise<PagedResult<PublicCoachCardItem>> {
  if (env.useMockApi) {
    return {
      items: MOCK_PUBLIC_COACHES,
      page: 1,
      pageSize: 20,
      totalCount: MOCK_PUBLIC_COACHES.length,
    }
  }
  const raw = await httpRequest<PagedResult<BackendPublicCoachDto>>('/api/public/coaches', {
    method: 'GET',
    auth: false,
    query: {
      sportId: query.sportId,
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 20,
    },
    signal,
  })
  return {
    items: (raw.items ?? []).map((dto, idx) => mapCoachDto(dto, idx)),
    page: raw.page,
    pageSize: raw.pageSize,
    totalCount: raw.totalCount,
  }
}

/** UC19 (P05) — GET /api/public/coaches/{id} */
export async function getPublicCoachDetailApi(
  coachId: string,
  signal?: AbortSignal,
): Promise<PublicCoachCardItem | null> {
  if (env.useMockApi) {
    return MOCK_PUBLIC_COACHES.find((c) => c.id === coachId) ?? MOCK_PUBLIC_COACHES[0] ?? null
  }
  const raw = await httpRequest<BackendPublicCoachDetailDto>(
    `/api/public/coaches/${encodeURIComponent(coachId)}`,
    {
      method: 'GET',
      auth: false,
      signal,
    },
  )
  return mapCoachDto(raw.profile, 0, raw.openClasses)
}

/** UC19 (P01) — GET /api/public/opening-hours */
export async function getPublicOpeningHoursApi(
  signal?: AbortSignal,
): Promise<PublicOpeningHourItem[]> {
  if (env.useMockApi) return MOCK_OPENING_HOURS
  const raw = await httpRequest<BackendOpeningHourDto[]>('/api/public/opening-hours', {
    method: 'GET',
    auth: false,
    signal,
  })
  return (raw ?? []).map(mapOpeningHourDto)
}
