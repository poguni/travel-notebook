// 사진 올리기 전 처리 (구현 계획 4.6)
// 캔버스에 다시 그려 크기를 줄이면 위치 정보를 포함한 EXIF가 파일에서 모두 사라집니다.
// 촬영 시각·카메라·촬영 설정·위치만 미리 읽어 tn_photos의 칸에 저장합니다.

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
  /** 사진에서 읽은 촬영 정보 (없는 값은 null) */
  info: PhotoInfo
}

/** EXIF에서 읽어 tn_photos에 저장하는 촬영 정보 (열 이름 그대로) */
export interface PhotoInfo {
  /** 촬영 시각 (ISO) */
  taken_at: string | null
  /** 카메라 기종 (예: Apple iPhone 15 Pro) */
  camera: string | null
  /** 조리개 값 (예: 1.8) */
  f_number: number | null
  /** 셔터 속도, 초 (예: 0.008) */
  exposure_time: number | null
  iso: number | null
  lat: number | null
  lng: number | null
}

export const EMPTY_PHOTO_INFO: PhotoInfo = {
  taken_at: null,
  camera: null,
  f_number: null,
  exposure_time: null,
  iso: null,
  lat: null,
  lng: null,
}

export const EXIF_TAGS = [
  'DateTimeOriginal',
  'Make',
  'Model',
  'FNumber',
  'ExposureTime',
  'ISO',
  'GPSLatitude',
  'GPSLatitudeRef',
  'GPSLongitude',
  'GPSLongitudeRef',
]

function positive(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\0/g, '').trim() : ''
}

/** 도·분·초 배열([37, 33, 59.4])이나 숫자를 도 단위 숫자로 바꿉니다. 남(S)·서(W)는 음수. */
function degrees(value: unknown, ref: unknown): number | null {
  let deg: number | null = null
  if (typeof value === 'number') deg = value
  else if (Array.isArray(value) && value.length > 0 && value.every((v) => typeof v === 'number')) {
    const [d, m = 0, s = 0] = value as number[]
    deg = d + m / 60 + s / 3600
  }
  if (deg === null || !Number.isFinite(deg)) return null
  return text(ref).toUpperCase() === 'S' || text(ref).toUpperCase() === 'W' ? -Math.abs(deg) : deg
}

/** exifr가 돌려준 값에서 저장할 촬영 정보만 골라 검사합니다. */
export function toPhotoInfo(exif: Record<string, unknown> | undefined | null): PhotoInfo {
  if (!exif) return EMPTY_PHOTO_INFO
  const date = exif.DateTimeOriginal
  const make = text(exif.Make)
  const model = text(exif.Model)
  // 기종 이름에 제조사가 이미 들어 있으면(예: Canon EOS R6) 한 번만 씁니다
  const camera = model.toLowerCase().startsWith(make.toLowerCase()) ? model : `${make} ${model}`
  const iso = positive(exif.ISO)
  let lat =
    typeof exif.latitude === 'number'
      ? exif.latitude
      : degrees(exif.GPSLatitude, exif.GPSLatitudeRef)
  let lng =
    typeof exif.longitude === 'number'
      ? exif.longitude
      : degrees(exif.GPSLongitude, exif.GPSLongitudeRef)
  // 위치를 못 잡은 기기는 0·0을 적기도 하므로 위치 없음으로 봅니다
  const valid =
    lat !== null &&
    lng !== null &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180 &&
    (lat !== 0 || lng !== 0)
  if (!valid) lat = lng = null
  return {
    taken_at: date instanceof Date && !isNaN(date.getTime()) ? date.toISOString() : null,
    camera: camera.trim().slice(0, 80) || null,
    f_number: positive(exif.FNumber),
    exposure_time: positive(exif.ExposureTime),
    iso: iso === null ? null : Math.round(iso),
    lat,
    lng,
  }
}

/** 긴 변이 max를 넘지 않게 줄인 크기 (키우지는 않음) */
export function fitSize(width: number, height: number, max: number) {
  const scale = Math.min(1, max / Math.max(width, height))
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

async function readInfo(file: File): Promise<PhotoInfo> {
  try {
    // EXIF 읽기 도구는 사진을 올릴 때만 불러옵니다 (책장 화면 첫 불러오기를 가볍게)
    const { default: exifr } = await import('exifr')
    return toPhotoInfo(await exifr.parse(file, { pick: EXIF_TAGS }))
  } catch {
    return EMPTY_PHOTO_INFO // 촬영 정보는 없어도 됩니다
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
    const [info, fullCanvas, thumbCanvas] = await Promise.all([
      readInfo(file),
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
    return { full, thumb, ext, width: fullCanvas.width, height: fullCanvas.height, info }
  } finally {
    image.close()
  }
}
