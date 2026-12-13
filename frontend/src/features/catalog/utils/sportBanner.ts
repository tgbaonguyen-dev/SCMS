import classBannerBadminton from '@/assets/images/class-banner-badminton.jpg'
import classBannerBoxing from '@/assets/images/class-banner-boxing.png'
import classBannerTableTennis from '@/assets/images/class-banner-table-tennis.jpg'
import coachSwimmingHiit from '@/assets/images/coach-swimming-hiit.jpg'
import coachYogaPilates from '@/assets/images/coach-yoga-pilates.jpg'
import heroClasses from '@/assets/images/hero-classes.jpg'
import heroPlans from '@/assets/images/hero-plans.jpg'
import { resolveUploadedImageUrl } from '@/lib/uploads/imageUpload'

/**
 * Resolves a class/sport banner image URL:
 * prefers any uploaded sport/room image from the API, then falls back cleanly by sport name.
 */
export function resolveSportBanner(sportName: string, uploadedImageUrl?: string | null): string {
  const uploaded = uploadedImageUrl?.trim()
  if (uploaded) {
    return resolveUploadedImageUrl(uploaded) ?? uploaded
  }
  const haystack = sportName.toLowerCase()
  if (haystack.includes('cầu lông') || haystack.includes('badminton')) {
    return classBannerBadminton
  }
  if (haystack.includes('bóng bàn') || haystack.includes('table tennis')) {
    return classBannerTableTennis
  }
  if (haystack.includes('bơi') || haystack.includes('swim') || haystack.includes('hiit')) {
    return coachSwimmingHiit
  }
  if (haystack.includes('yoga') || haystack.includes('pilates')) {
    return coachYogaPilates
  }
  if (haystack.includes('tennis') || haystack.includes('quần vợt')) {
    return heroClasses
  }
  if (haystack.includes('bóng rổ') || haystack.includes('bóng chuyền')) {
    return heroPlans
  }
  return classBannerBoxing
}
