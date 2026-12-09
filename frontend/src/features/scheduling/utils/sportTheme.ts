export interface CalendarTheme {
  bg: string
  bar: string
  metaText: string
  dotColor: string
}

/** One sport palette for every schedule calendar (member week and month, center schedule). */
export function getSportTheme(sportName: string): CalendarTheme {
  const lower = sportName.toLowerCase()
  if (lower.includes('boxing')) {
    return {
      bg: 'bg-[rgba(37,23,14,0.96)]',
      bar: 'bg-[#ff7a00]',
      metaText: 'text-[#ffad66]',
      dotColor: '#ff7a00',
    }
  }
  if (lower.includes('pilates') || lower.includes('yoga')) {
    return {
      bg: 'bg-[rgba(15,34,28,0.96)]',
      bar: 'bg-[#0fba82]',
      metaText: 'text-[#6bdeb5]',
      dotColor: '#0fba82',
    }
  }
  if (lower.includes('cầu lông') || lower.includes('badminton')) {
    return {
      bg: 'bg-[rgba(40,32,12,0.96)]',
      bar: 'bg-[#f59e0b]',
      metaText: 'text-[#fcd34d]',
      dotColor: '#f59e0b',
    }
  }
  if (lower.includes('bơi')) {
    return {
      bg: 'bg-[rgba(24,25,45,0.96)]',
      bar: 'bg-[#828cf7]',
      metaText: 'text-[#b5bdfc]',
      dotColor: '#828cf7',
    }
  }
  return {
    bg: 'bg-[rgba(17,31,42,0.96)]',
    bar: 'bg-[#38bdf7]',
    metaText: 'text-[#8ad9fa]',
    dotColor: '#38bdf7',
  }
}
