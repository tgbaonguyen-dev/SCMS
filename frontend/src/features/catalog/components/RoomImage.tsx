import { useState } from 'react'
import { resolveUploadedImageUrl } from '@/lib/uploads/imageUpload'
import { cn } from '@/utils/cn'

/** Room photo with a placeholder for a missing or unloadable URL. Key by `src` when it can change. */
export function RoomImage({ src, alt, className }: { src?: string; alt: string; className: string }) {
  const [failed, setFailed] = useState(false)
  const resolvedSrc = resolveUploadedImageUrl(src)
  if (resolvedSrc && !failed) {
    return <img src={resolvedSrc} alt={alt} loading="lazy" className={cn('object-cover', className)} onError={() => setFailed(true)} />
  }
  const text = src ? 'Không tải được ảnh' : 'Chưa có ảnh'
  return (
    <div role={alt ? 'img' : undefined} aria-label={alt ? `${text}: ${alt}` : undefined}
      className={cn('flex items-center justify-center bg-bg-elevated text-center text-xs text-text-muted', className)}>
      {text}
    </div>
  )
}
