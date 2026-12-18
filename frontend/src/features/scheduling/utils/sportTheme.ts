export interface CalendarTheme {
  /** The colour of the sport, drawn as the left edge of a calendar card and as the dot in a dialog. */
  dotColor: string
}

/** Colour of a sport that no keyword below matches. Red is kept free: it always means cancelled or blocked. */
const FALLBACK_COLORS = ['#94a3b8', '#e879f9', '#34d399', '#f59e0b']

/** One colour per sport, the same on every schedule calendar. Each entry lists lowercase keywords of the sport name. */
const SPORT_COLORS: { keywords: string[]; color: string }[] = [
  { keywords: ['bơi', 'swim'], color: '#818cf8' },
  { keywords: ['bóng chuyền', 'volleyball'], color: '#38bdf8' },
  { keywords: ['bóng rổ', 'basketball'], color: '#fb923c' },
  { keywords: ['bóng bàn', 'table tennis'], color: '#c084fc' },
  { keywords: ['tennis'], color: '#a3e635' },
  { keywords: ['cầu lông', 'badminton'], color: '#facc15' },
  { keywords: ['yoga', 'pilates'], color: '#2dd4bf' },
  { keywords: ['gym', 'thể hình', 'sức mạnh'], color: '#f472b6' },
]

/** One sport palette for every schedule calendar (member, coach and center schedule, week and month). */
export function getSportTheme(sportName: string): CalendarTheme {
  const lower = sportName.toLowerCase()
  const match = SPORT_COLORS.find((entry) => entry.keywords.some((keyword) => lower.includes(keyword)))
  if (match) return { dotColor: match.color }
  // An unknown sport still gets the same colour every time.
  let hash = 0
  for (const char of lower) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return { dotColor: FALLBACK_COLORS[hash % FALLBACK_COLORS.length] }
}
