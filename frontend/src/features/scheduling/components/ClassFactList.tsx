/** Label/value grid at the top of a class detail screen. */
export function ClassFactList({ facts }: { facts: [label: string, value: string][] }) {
  return (
    <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {facts.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-text-muted">{label}</dt>
          <dd className="break-words text-sm font-medium text-text-primary">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
