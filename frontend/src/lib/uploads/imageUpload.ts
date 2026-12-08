import { env } from '@/config/env'
import { ApiError, httpRequest } from '@/lib/http/httpClient'

export type ImageUploadCategory = 'avatars' | 'coaches' | 'sports' | 'rooms' | 'general'

export interface UploadedImageDto {
  url: string
  contentType: string
  sizeBytes: number
}

export const IMAGE_UPLOAD_MAX_BYTES = 5 * 1024 * 1024
export const IMAGE_UPLOAD_ACCEPT = 'image/jpeg,image/png,image/webp'

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const ALLOWED_IMAGE_EXT_RE = /\.(jpe?g|png|webp)$/i

export function validateImageUploadFile(file: File): string | null {
  if (file.size <= 0) {
    return 'Tệp ảnh không được rỗng.'
  }
  if (file.size > IMAGE_UPLOAD_MAX_BYTES) {
    return 'Kích thước ảnh không được vượt quá 5 MB.'
  }
  const hasAllowedType = file.type ? ALLOWED_IMAGE_MIME_TYPES.has(file.type.toLowerCase()) : false
  const hasAllowedExt = ALLOWED_IMAGE_EXT_RE.test(file.name)
  if (!hasAllowedType && !hasAllowedExt) {
    return 'Chỉ hỗ trợ định dạng ảnh JPG, PNG hoặc WEBP.'
  }
  return null
}

/**
 * Uploads an image via POST /api/uploads/images (multipart/form-data)
 * and returns the relative server URL (e.g. /uploads/avatars/<guid>.jpg).
 */
export async function uploadImageApi(
  file: File,
  category: ImageUploadCategory,
  signal?: AbortSignal,
): Promise<UploadedImageDto> {
  const validationError = validateImageUploadFile(file)
  if (validationError) {
    throw new ApiError({
      status: 400,
      code: 'INVALID_IMAGE_FILE',
      message: validationError,
    })
  }

  const formData = new FormData()
  formData.append('file', file)
  formData.append('category', category)

  return httpRequest<UploadedImageDto>('/api/uploads/images', {
    method: 'POST',
    body: formData,
    signal,
  })
}

/**
 * Resolves server-hosted /uploads/... paths against the configured API base URL
 * so previews and stored images render reliably across dev and cross-origin deployments.
 */
export function resolveUploadedImageUrl(url?: string | null): string | undefined {
  if (!url) return undefined
  if (url.startsWith('/uploads/')) {
    return `${env.apiBaseUrl}${url}`
  }
  return url
}
