import classBannerBoxing from '@/assets/images/class-banner-boxing.png'
import classBannerTableTennis from '@/assets/images/class-banner-table-tennis.jpg'
import coachTennisTableTennis from '@/assets/images/coach-tennis-tabletennis.jpg'
import coachYogaPilates from '@/assets/images/coach-yoga-pilates.jpg'
import landingHeroGym from '@/assets/images/landing-hero.jpg'
import landingJourneyCoaching from '@/assets/images/landing-journey-04-coaching.jpg'
import landingJourneyCourts from '@/assets/images/landing-journey-03-courts.jpg'
import landingJourneySwim from '@/assets/images/landing-journey-02-swim.jpg'

export function resolveSportBanner(sportName: string, className = ''): string {
  const haystack = `${sportName} ${className}`.toLowerCase()
  if (haystack.includes('bơi') || haystack.includes('swim')) {
    return landingJourneySwim
  }
  if (haystack.includes('yoga') || haystack.includes('pilates')) {
    return coachYogaPilates
  }
  if (haystack.includes('bóng bàn') || haystack.includes('table tennis')) {
    return classBannerTableTennis
  }
  if (haystack.includes('tennis')) {
    return coachTennisTableTennis
  }
  if (
    haystack.includes('cầu lông') ||
    haystack.includes('bóng rổ') ||
    haystack.includes('bóng chuyền')
  ) {
    return landingJourneyCourts
  }
  if (
    haystack.includes('gym') ||
    haystack.includes('thể hình') ||
    haystack.includes('sức mạnh') ||
    haystack.includes('hiit')
  ) {
    return haystack.includes('cá nhân') || haystack.includes('pt')
      ? landingJourneyCoaching
      : landingHeroGym
  }
  return classBannerBoxing
}
