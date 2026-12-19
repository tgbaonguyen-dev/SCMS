import { useState } from 'react'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { Button } from '@/components/ui/Button'
import { resolveUploadedImageUrl } from '@/lib/uploads/imageUpload'
import { cn } from '@/utils/cn'
import { RoomImage } from './RoomImage'

/** Thumbnail that opens the full image in a dialog. Without an image it renders the plain placeholder. */
export function ZoomableImage({ src, title, className }: { src?: string; title: string; className: string }) {
  const [open, setOpen] = useState(false)
  if (!resolveUploadedImageUrl(src)) return <RoomImage src={src} alt="" className={className} />
  return (
    <>
      <button type="button" aria-label={`Xem ảnh lớn: ${title}`} onClick={() => setOpen(true)}
        className={cn('block shrink-0 cursor-zoom-in overflow-hidden', className)}>
        <RoomImage key={src} src={src} alt="" className="size-full" />
      </button>
      {open && (
        <ManagementDialog title={title} size="wide" onClose={() => setOpen(false)}
          footer={<Button type="button" variant="secondary" onClick={() => setOpen(false)}>Đóng</Button>}>
          <RoomImage key={src} src={src} alt={`Ảnh ${title}`} className="max-h-[70vh] w-full rounded-lg object-contain" />
        </ManagementDialog>
      )}
    </>
  )
}
