// 날짜별 쪽 규칙 (PRD F-04, F-05)

export const LINE_MAX = 60
export const CAPTION_MAX = 40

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

/** 사진 자리: 더 올릴 수 있는지, 몇 장 남았는지 */
export function photoSlots(count: number, limit: number) {
  const remaining = Math.max(0, limit - count)
  return { remaining, canAdd: remaining > 0, full: count >= limit, over: count > limit }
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

/** 날씨 7종 (PRD 9.2의 코드와 같음) */
export const WEATHERS = [
  ['sunny', '맑음'],
  ['partly', '구름 조금'],
  ['cloudy', '흐림'],
  ['rain', '비'],
  ['snow', '눈'],
  ['wind', '바람'],
  ['fog', '안개'],
] as const
export type Weather = (typeof WEATHERS)[number][0]

/** 기분 5단계 (1 지침 ~ 5 최고) */
export const MOODS = ['지침', '그저 그럼', '보통', '좋음', '최고'] as const

/** 같은 도장을 다시 누르면 지웁니다. */
export function toggleStamp<T>(current: T | null, picked: T): T | null {
  return current === picked ? null : picked
}
