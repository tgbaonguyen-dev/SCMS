export function filterOptions(labels: Record<string, string>) {
  return [{ value: '', label: 'Tất cả' }, ...Object.entries(labels).map(([value, label]) => ({ value, label }))]
}
