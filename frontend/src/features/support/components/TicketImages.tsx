import { useState } from 'react'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import type { TicketImage } from '../types/support.types'

const allowedTypes = ['image/jpeg', 'image/png', 'image/webp']

function readImage(file: File): Promise<TicketImage> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error(`Không đọc được ảnh ${file.name}.`))
    reader.onload = () => {
      const data = String(reader.result).split(',')[1]
      if (!data) reject(new Error(`Ảnh ${file.name} không có dữ liệu.`))
      else resolve({ contentType: file.type, content: data })
    }
    reader.readAsDataURL(file)
  })
}

export function TicketImages({ images }: { images?: TicketImage[] }) {
  const [selected, setSelected] = useState<TicketImage>()
  if (!images?.length) return null
  return (
    <div className="flex flex-wrap gap-3">
      {images.map((image, index) => (
        <button key={index} type="button" aria-label={`Xem ảnh minh chứng ${index + 1}`}
          onClick={() => setSelected(image)} className="cursor-zoom-in overflow-hidden rounded-md border border-white/15">
          <img className="h-20 w-24 object-cover" alt={`Ảnh minh chứng ${index + 1}`}
            src={`data:${image.contentType};base64,${image.content}`} />
        </button>
      ))}
      {selected && (
        <ManagementDialog title="Ảnh minh chứng" onClose={() => setSelected(undefined)}>
          <img alt="Ảnh minh chứng" className="max-h-[70vh] w-full object-contain"
            src={`data:${selected.contentType};base64,${selected.content}`} />
        </ManagementDialog>
      )}
    </div>
  )
}

export function TicketImagePicker({ images, onChange, onReading }: {
  images: TicketImage[]
  onChange: (images: TicketImage[]) => void
  onReading: (reading: boolean) => void
}) {
  const [error, setError] = useState('')
  async function add(files: File[]) {
    setError('')
    if (images.length + files.length > 3) {
      setError('Chỉ chọn tối đa 3 ảnh. Hãy bỏ bớt ảnh trước khi thêm.')
      return
    }
    const invalid = files.find(file => !allowedTypes.includes(file.type) || !file.size || file.size > 5 * 1024 * 1024)
    if (invalid) {
      setError(`${invalid.name} không hợp lệ. Chọn ảnh JPG, PNG hoặc WebP có dung lượng tối đa 5 MB.`)
      return
    }
    onReading(true)
    try {
      onChange([...images, ...await Promise.all(files.map(readImage))])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không đọc được tệp đã chọn.')
    } finally {
      onReading(false)
    }
  }
  return (
    <div className="grid min-w-0 gap-2 text-sm">
      <label className="grid min-w-0 gap-2">
        Ảnh minh chứng (tùy chọn)
        <span className="text-text-secondary">Tối đa 3 ảnh JPG, PNG hoặc WebP, mỗi ảnh tối đa 5 MB.</span>
        <input type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={images.length >= 3}
          className="peer sr-only" aria-label="Ảnh minh chứng"
          onChange={event => {
            const files = Array.from(event.target.files ?? [])
            event.target.value = ''
            void add(files)
          }} />
        <span className="w-fit cursor-pointer rounded border border-white/20 px-3 py-2 hover:bg-white/10 peer-focus-visible:ring-2 peer-disabled:cursor-default peer-disabled:opacity-60">
          Chọn ảnh ({images.length}/3)
        </span>
      </label>
      {error && <p role="alert" className="break-words text-status-danger">{error}</p>}
      <div className="flex flex-wrap gap-3">
        {images.map((image, index) => (
          <div key={index}>
            <img src={`data:${image.contentType};base64,${image.content}`} alt={`Ảnh ${index + 1}`} className="h-20 w-24 rounded-md object-cover" />
            <button type="button" className="w-full cursor-pointer py-1 text-text-secondary" onClick={() => {
              setError('')
              onChange(images.filter((_, i) => i !== index))
            }}>Bỏ ảnh {index + 1}</button>
          </div>
        ))}
      </div>
    </div>
  )
}
