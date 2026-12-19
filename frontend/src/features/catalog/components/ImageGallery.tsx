import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Expand } from 'lucide-react'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { Button } from '@/components/ui/Button'
import { resolveUploadedImageUrl } from '@/lib/uploads/imageUpload'
import { cn } from '@/utils/cn'
import { RoomImage } from './RoomImage'

/**
 * A large photo with a thumbnail strip. Clicking the large photo opens it in a dialog where
 * the arrow buttons and the ← → keys move between photos.
 */
export function ImageGallery({ urls, title }: { urls: readonly string[]; title: string }) {
  const [index, setIndex] = useState(0)
  const [zoomed, setZoomed] = useState(false)
  const count = urls.length
  const current = Math.min(index, Math.max(count - 1, 0))
  const src = urls[current]
  const canZoom = Boolean(resolveUploadedImageUrl(src))

  const move = (step: number) => setIndex((previous) => (previous + step + count) % count)

  useEffect(() => {
    if (!zoomed || count < 2) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft') setIndex((previous) => (previous - 1 + count) % count)
      if (event.key === 'ArrowRight') setIndex((previous) => (previous + 1) % count)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [zoomed, count])

  if (count === 0) {
    return <RoomImage alt="" className="aspect-[16/10] w-full rounded-xl border border-border-default" />
  }

  return (
    <div className="flex min-w-0 flex-col gap-2" role="group" aria-label={`Ảnh của ${title}`}>
      <div className="relative">
        {canZoom ? (
          <button type="button" aria-label={`Xem ảnh lớn ${current + 1}/${count}: ${title}`} onClick={() => setZoomed(true)}
            className="group relative block w-full cursor-zoom-in overflow-hidden rounded-xl border border-border-default">
            <RoomImage key={src} src={src} alt="" className="aspect-[16/10] w-full" />
            <span className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-black/65 px-2 py-1 text-xs text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
              <Expand className="size-3.5" aria-hidden="true" />Phóng to
            </span>
          </button>
        ) : (
          <RoomImage key={src} src={src} alt="" className="aspect-[16/10] w-full rounded-xl border border-border-default" />
        )}
        {count > 1 && (
          <span className="pointer-events-none absolute left-2 top-2 rounded-md bg-black/65 px-2 py-0.5 text-xs tabular-nums text-white">
            {current + 1}/{count}
          </span>
        )}
      </div>
      {count > 1 && (
        <ul aria-label="Chọn ảnh" className="flex gap-2 overflow-x-auto pb-1">
          {urls.map((url, position) => (
            <li key={`${url}-${position}`} className="shrink-0">
              <button type="button" aria-label={`Ảnh ${position + 1}`} aria-pressed={position === current}
                onClick={() => setIndex(position)}
                className={cn('block cursor-pointer overflow-hidden rounded-lg border-2 transition-colors',
                  position === current ? 'border-brand-orange' : 'border-transparent opacity-70 hover:opacity-100')}>
                <RoomImage src={url} alt="" className="h-14 w-20" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {zoomed && (
        <ManagementDialog title={count > 1 ? `${title} · ${current + 1}/${count}` : title} size="wide" onClose={() => setZoomed(false)}
          footer={(
            <div className="flex items-center justify-between gap-2">
              {count > 1 ? (
                <div className="flex gap-2">
                  <Button type="button" variant="secondary" aria-label="Ảnh trước" onClick={() => move(-1)}><ChevronLeft className="size-4" aria-hidden="true" /></Button>
                  <Button type="button" variant="secondary" aria-label="Ảnh sau" onClick={() => move(1)}><ChevronRight className="size-4" aria-hidden="true" /></Button>
                </div>
              ) : <span />}
              <Button type="button" variant="secondary" onClick={() => setZoomed(false)}>Đóng</Button>
            </div>
          )}>
          <RoomImage key={src} src={src} alt={`Ảnh ${current + 1} của ${title}`} className="max-h-[70vh] w-full rounded-lg object-contain" />
        </ManagementDialog>
      )}
    </div>
  )
}
