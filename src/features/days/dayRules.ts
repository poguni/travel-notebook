// 날짜별 쪽 규칙 (PRD F-04, F-05)

export const LINE_MAX = 60
export const CAPTION_MAX = 40
/** 하루에 올릴 수 있는 사진의 최대 장수. 여행에서 정한 장수(기본 3장)를 넘겨 더 올릴 때도 여기까지 */
export const PHOTO_MAX = 9
/** 하루 기록 줄의 최대 수 (DB 검사 cardinality(lines) <= 10과 같음) */
export const LINES_MAX = 10

/** 입력 칸 수: 줄 수 제한만큼, 이미 더 많이 써 둔 줄이 있으면 그만큼 (제한을 줄여도 기록 보존) */
export function linesForEdit(lines: string[], limit: number): string[] {
  const n = Math.max(limit, lines.length)
  return Array.from({ length: n }, (_, i) => lines[i] ?? '')
}

/** 저장할 때 끝의 빈 줄은 뺍니다. */
export function cleanLines(lines: string[]): string[] {
  const out = [...lines]
  while (out.length > 0 && !out[out.length - 1].trim()) out.pop()
  return out
}

/**
 * 사진 자리: 정한 장수(limit)까지 몇 장 남았는지(remaining), 최대 장수까지 몇 장 더 올릴 수 있는지(room).
 * 정한 장수를 채운 뒤에도 최대 장수(PHOTO_MAX)까지는 더 올릴 수 있습니다.
 */
export function photoSlots(count: number, limit: number) {
  const remaining = Math.max(0, limit - count)
  const room = Math.max(0, PHOTO_MAX - count)
  return { remaining, room, canAdd: room > 0, full: count >= limit, over: count > limit }
}

/** 사진 파일인지: 형식이 image/*이거나, 형식을 모르는 HEIC 파일(일부 Windows) */
export function isImageFile(file: { type: string; name: string }): boolean {
  return file.type.startsWith('image/') || /\.(heic|heif)$/i.test(file.name)
}

/** 끌어 놓은 자리로 옮긴 새 순서 */
export function moveItem<T>(items: T[], from: number, to: number): T[] {
  const out = [...items]
  const [moved] = out.splice(from, 1)
  out.splice(to, 0, moved)
  return out
}

/** 2026년 10월 14일 수요일 */
export function longDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const wd = ['일', '월', '화', '수', '목', '금', '토'][new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
  return `${y}년 ${m}월 ${d}일 ${wd}요일`
}

/** 이 기기 시간대의 시:분 (예: 10:24) */
export function clockTime(iso: string): string {
  const t = new Date(iso)
  return `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`
}

/** 셔터 속도: 1초보다 짧으면 1/120초, 길면 2초·1.5초 */
export function shutterText(seconds: number): string {
  if (seconds >= 1) return `${Number(seconds.toFixed(1))}초`
  return `1/${Math.round(1 / seconds)}초`
}

/** 사진 크게 보기 아래의 촬영 설정 한 줄: 카메라 · f/1.8 · 1/120초 · ISO 100 (없는 값은 뺌) */
export function shotSummary(p: {
  camera: string | null
  f_number: number | null
  exposure_time: number | null
  iso: number | null
}): string {
  return [
    p.camera,
    p.f_number && `f/${Number(p.f_number.toFixed(1))}`,
    p.exposure_time && shutterText(p.exposure_time),
    p.iso && `ISO ${p.iso}`,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** 위도·경도: 34.68732°N, 135.52532°E */
export function coordText(lat: number, lng: number): string {
  const ns = `${Math.abs(lat).toFixed(5)}°${lat < 0 ? 'S' : 'N'}`
  const ew = `${Math.abs(lng).toFixed(5)}°${lng < 0 ? 'W' : 'E'}`
  return `${ns}, ${ew}`
}

/** 촬영 위치를 OpenStreetMap에서 여는 주소 */
export function osmLink(lat: number, lng: number): string {
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}`
}

/** 날씨 6종 (PRD 9.2의 코드 가운데 고를 수 있는 것. DB는 예전 코드 fog도 받지만 고르지 않음) */
export const WEATHERS = [
  ['sunny', '맑음'],
  ['partly', '구름 조금'],
  ['cloudy', '흐림'],
  ['rain', '비'],
  ['snow', '눈'],
  ['wind', '바람'],
] as const
export type Weather = (typeof WEATHERS)[number][0]

/** 기분 5단계 (1 지침 ~ 5 최고) */
export const MOODS = ['지침', '그저 그럼', '보통', '좋음', '최고'] as const

/** 같은 도장을 다시 누르면 지웁니다. */
export function toggleStamp<T>(current: T | null, picked: T): T | null {
  return current === picked ? null : picked
}
