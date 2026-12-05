// 날짜는 DB와 같은 'YYYY-MM-DD' 글자로 다룹니다. 시간대 때문에 하루가 밀리지 않도록 UTC 날짜로만 계산합니다.

const DAY_MS = 86_400_000
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

function toUtc(date: string): number {
  const [y, m, d] = date.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

function fromUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10)
}

/** 'YYYY-MM-DD' 형식이고 실제로 있는 날짜인지 */
export function isDateString(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && fromUtc(toUtc(value)) === value
}

/** 이 기기의 오늘 날짜 */
export function today(now = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** 시작일부터 종료일까지 며칠인지 (같은 날이면 1) */
export function dayCount(start: string, end: string): number {
  return Math.round((toUtc(end) - toUtc(start)) / DAY_MS) + 1
}

/** 시작일부터 종료일까지의 날짜 목록 */
export function datesInRange(start: string, end: string): string[] {
  const n = dayCount(start, end)
  const first = toUtc(start)
  return Array.from({ length: Math.max(n, 0) }, (_, i) => fromUtc(first + i * DAY_MS))
}

/** 여행 며칠째인지 (DAY 1부터) */
export function dayNumber(start: string, date: string): number {
  return dayCount(start, date)
}

/** 10.15 */
export function shortDate(date: string): string {
  return `${date.slice(5, 7)}.${date.slice(8, 10)}`
}

/** 2026.10.15 */
export function fullDate(date: string): string {
  return date.replaceAll('-', '.')
}

/** 요일 한 글자 (월, 화 …) */
export function weekday(date: string): string {
  return WEEKDAYS[new Date(toUtc(date)).getUTCDay()]
}

/** 2026.10.14 – 10.17 (해가 바뀌면 종료일에도 연도를 씁니다) */
export function periodLabel(start: string, end: string): string {
  if (start === end) return fullDate(start)
  const endLabel = start.slice(0, 4) === end.slice(0, 4) ? shortDate(end) : fullDate(end)
  return `${fullDate(start)} – ${endLabel}`
}

/** 3박 4일 (당일치기는 '당일') */
export function nightsLabel(start: string, end: string): string {
  const n = dayCount(start, end)
  return n === 1 ? '당일' : `${n - 1}박 ${n}일`
}
