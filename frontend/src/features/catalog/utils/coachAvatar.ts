import coachAvatarDefault from '@/assets/images/coach-avatar-default.png'
import coachSwimmingHiit from '@/assets/images/coach-swimming-hiit.jpg'
import coachTennisTableTennis from '@/assets/images/coach-tennis-tabletennis.jpg'
import coachYogaPilates from '@/assets/images/coach-yoga-pilates.jpg'
import type { PublicCoachCardItem } from '@/features/catalog/api/publicApi'
import { resolveUploadedImageUrl } from '@/lib/uploads/imageUpload'

export function resolveCoachAvatar(
  coach: Pick<PublicCoachCardItem, 'fullName' | 'indexTag' | 'sports'> & {
    avatarUrl?: string | null
  },
): string {
  const realUrl = coach.avatarUrl?.trim()
  if (realUrl) {
    return resolveUploadedImageUrl(realUrl) ?? realUrl
  }
  const haystack = `${coach.indexTag} ${coach.sports.join(' ')} ${coach.fullName}`.toLowerCase()
  if (haystack.includes('tennis') || haystack.includes('bóng bàn') || haystack.includes('phương thảo')) {
    return coachTennisTableTennis
  }
  if (haystack.includes('yoga') || haystack.includes('pilates') || haystack.includes('thị hoa')) {
    return coachYogaPilates
  }
  if (haystack.includes('bơi') || haystack.includes('swim') || haystack.includes('hiit') || haystack.includes('quang minh')) {
    return coachSwimmingHiit
  }
  return coachAvatarDefault
}

export function getCoachDisplayOrder(
  coach: Pick<PublicCoachCardItem, 'fullName' | 'indexTag' | 'sports'>,
): number {
  const text = `${coach.indexTag} ${coach.sports.join(' ')} ${coach.fullName}`.toLowerCase()
  if (text.includes('boxing') || text.includes('gym') || text.includes('minh quân')) return 1
  if (text.includes('yoga') || text.includes('pilates') || text.includes('thảo vy')) return 2
  if (
    text.includes('bơi') ||
    text.includes('swim') ||
    text.includes('hiit') ||
    text.includes('đức anh')
  ) {
    return 3
  }
  return 99
}

export function formatOrderedCoachTag(indexTag: string, idx: number): string {
  const specialtyLabel = indexTag.replace(/^\d+\s*·\s*/, '')
  return `${String(idx + 1).padStart(2, '0')} · ${specialtyLabel}`
}
