import type { Locale } from './types'

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024
const COMPRESS_THRESHOLD_BYTES = 1.6 * 1024 * 1024
const MAX_DIMENSION = 2048
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp'])

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(objectUrl)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('UNSUPPORTED_IMAGE'))
    }
    img.src = objectUrl
  })
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/jpeg', quality)
  })
}

/**
 * Resizes and compresses large phone camera photos into crisp JPEG receipts (< 8 MB)
 * before uploading to Supabase Storage. Preserves crisp small PNG/WEBP/JPG files as-is.
 */
export async function prepareReceiptImage(file: File, locale: Locale): Promise<File> {
  const isAllowed = ALLOWED_MIME.has(file.type)
  const needsResizeCheck = !isAllowed || file.size > COMPRESS_THRESHOLD_BYTES

  if (!needsResizeCheck) {
    return file
  }

  let img: HTMLImageElement
  try {
    img = await loadImage(file)
  } catch {
    throw new Error(
      locale === 'es'
        ? 'No pudimos leer esta imagen. Usa un archivo JPG, PNG o WEBP (o toma una captura de pantalla).'
        : 'We could not read this image format. Please use JPG, PNG, or WEBP (or a screenshot).',
    )
  }

  const { naturalWidth: width, naturalHeight: height } = img
  const scale = Math.min(1, MAX_DIMENSION / Math.max(width, height, 1))
  const targetWidth = Math.max(1, Math.round(width * scale))
  const targetHeight = Math.max(1, Math.round(height * scale))

  if (isAllowed && scale === 1 && file.size <= COMPRESS_THRESHOLD_BYTES) {
    return file
  }

  const canvas = document.createElement('canvas')
  canvas.width = targetWidth
  canvas.height = targetHeight
  const ctx = canvas.getContext('2d')
  if (!ctx) return file

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, targetWidth, targetHeight)
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight)

  let blob = await canvasToBlob(canvas, 0.86)
  if (blob && blob.size > 5 * 1024 * 1024) {
    blob = await canvasToBlob(canvas, 0.72)
  }
  if (!blob) {
    throw new Error(
      locale === 'es'
        ? 'No se pudo procesar la foto del recibo.'
        : 'Could not process the receipt photo.',
    )
  }

  if (blob.size > MAX_UPLOAD_BYTES) {
    throw new Error(
      locale === 'es'
        ? 'La imagen sigue siendo mayor a 8 MB. Intenta con una foto más liviana.'
        : 'The image is still larger than 8 MB. Please try a smaller photo.',
    )
  }

  const baseName = file.name.replace(/\.[^.]+$/, '') || 'receipt'
  return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' })
}
