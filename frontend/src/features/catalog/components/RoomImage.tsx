import { useState } from 'react'
import { ImageOff } from 'lucide-react'
import { resolveUploadedImageUrl } from '@/lib/uploads/imageUpload'
import { cn } from '@/utils/cn'

/**
 * Photo with a picture-off icon for a missing or unloadable URL. The icon scales with the box and carries no
 * visible words; the state is announced to screen readers only. Key by `src` when it can change.
 */
export function RoomImage({ src, alt, className }: { src?: string; alt: string; className: string }) {
  const [failed, setFailed] = useState(false)
  const resolvedSrc = resolveUploadedImageUrl(src)
  if (resolvedSrc && !failed) {
    return <img src={resolvedSrc} alt={alt} loading="lazy" className={cn('object-cover', className)} onError={() => setFailed(true)} />
  }
  const text = src ? 'Không tải được ảnh' : 'Chưa có ảnh'
  return (
    <div role={alt ? 'img' : undefined} aria-label={alt ? `${text}: ${alt}` : undefined}
      className={cn('flex items-center justify-center bg-bg-elevated text-text-muted', className)}>
      <ImageOff aria-hidden="true" strokeWidth={1.5} className="aspect-square h-2/5 max-h-12 min-h-4 w-auto opacity-60" />
      <span className="sr-only">{text}</span>
    </div>
  )
}
