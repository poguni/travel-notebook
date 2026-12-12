// 사진 올리기 전 처리 (구현 계획 4.6)
// 캔버스에 다시 그려 크기를 줄이면 위치 정보를 포함한 EXIF가 모두 사라집니다. 촬영 시각만 따로 읽어 둡니다.

export const THUMB_SIZE = 400
const THUMB_BYTES = 300 * 1024

/**
 * 사진 화질 (설정 화면에서 고름, tn_settings.photo_quality). 긴 변과 장당 목표 용량.
 * 무료 저장 공간 1GB(다른 여행 앱과 함께 씀)에 담기는 대략의 장 수를 함께 적습니다.
 */
export const PHOTO_QUALITIES = {
  standard: { label: '기본', maxSize: 1600, targetBytes: 300 * 1024, perGb: '약 4,500장' },
  high: { label: '선명하게', maxSize: 2048, targetBytes: 600 * 1024, perGb: '약 1,600장' },
  best: { label: '가장 선명하게', maxSize: 2560, targetBytes: 1024 * 1024, perGb: '약 1,000장' },
} as const
export type PhotoQuality = keyof typeof PHOTO_QUALITIES
export const DEFAULT_PHOTO_QUALITY: PhotoQuality = 'standard'

export function isPhotoQuality(value: unknown): value is PhotoQuality {
  return typeof value === 'string' && Object.hasOwn(PHOTO_QUALITIES, value)
}

/** 사용자에게 그대로 보여 줄 수 있는 사진 오류 */
export class PhotoError extends Error {}

export interface PreparedPhoto {
  full: Blob
  thumb: Blob
  /** 'webp' 또는 'jpg' (WebP를 만들 수 없는 브라우저는 JPEG) */
  ext: 'webp' | 'jpg'
  width: number
  height: number
  /** 촬영 시각 (ISO). 사진에 없으면 null */
  takenAt: string | null
}

/** 긴 변이 max를 넘지 않게 줄인 크기 (키우지는 않음) */
export function fitSize(width: number, height: number, max: number) {
  const scale = Math.min(1, max / Math.max(width, height))
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

async function readTakenAt(file: File): Promise<string | null> {
  try {
    // EXIF 읽기 도구는 사진을 올릴 때만 불러옵니다 (책장 화면 첫 불러오기를 가볍게)
    const { default: exifr } = await import('exifr')
    const exif = await exifr.parse(file, { pick: ['DateTimeOriginal'] })
    const date = exif?.DateTimeOriginal
    return date instanceof Date && !isNaN(date.getTime()) ? date.toISOString() : null
  } catch {
    return null // 촬영 시각은 없어도 됩니다
  }
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality))
}

function draw(image: ImageBitmap, max: number): HTMLCanvasElement {
  const size = fitSize(image.width, image.height, max)
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new PhotoError('사진을 처리하지 못했어요. 다시 시도해 주세요.')
  ctx.drawImage(image, 0, 0, size.width, size.height)
  return canvas
}

/** 목표 용량 아래가 될 때까지 화질을 조금씩 낮춥니다. */
async function encode(canvas: HTMLCanvasElement, type: string, target: number): Promise<Blob> {
  let last: Blob | null = null
  for (const quality of [0.82, 0.72, 0.62, 0.5]) {
    last = await toBlob(canvas, type, quality)
    if (!last) break
    if (last.size <= target) return last
  }
  if (!last) throw new PhotoError('사진을 처리하지 못했어요. 다시 시도해 주세요.')
  return last
}

export async function preparePhoto(
  file: File,
  quality: PhotoQuality = DEFAULT_PHOTO_QUALITY,
): Promise<PreparedPhoto> {
  const { maxSize, targetBytes } = PHOTO_QUALITIES[quality]
  let image: ImageBitmap
  try {
    image = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new PhotoError(
      `이 사진(${file.name})은 브라우저에서 열 수 없는 형식이에요. JPG로 바꿔 올려 주세요.`,
    )
  }
  try {
    const [takenAt, fullCanvas, thumbCanvas] = await Promise.all([
      readTakenAt(file),
      Promise.resolve(draw(image, maxSize)),
      Promise.resolve(draw(image, THUMB_SIZE)),
    ])
    // WebP를 지원하지 않는 브라우저는 요청한 형식 대신 PNG를 돌려주므로 확인 후 JPEG로 만듭니다
    let full = await encode(fullCanvas, 'image/webp', targetBytes)
    let ext: PreparedPhoto['ext'] = 'webp'
    if (full.type !== 'image/webp') {
      full = await encode(fullCanvas, 'image/jpeg', targetBytes)
      ext = 'jpg'
    }
    const thumb = await encode(
      thumbCanvas,
      ext === 'webp' ? 'image/webp' : 'image/jpeg',
      THUMB_BYTES,
    )
    return { full, thumb, ext, width: fullCanvas.width, height: fullCanvas.height, takenAt }
  } finally {
    image.close()
  }
}
