import { datesInRange, dayCount, isDateString } from '../../lib/dates'
import { findStamp } from '../../components/stamps/catalog'
import type { Tables, TablesInsert } from '../../lib/database.types'

export type Trip = Tables<'tn_trips'>

/** 한 여행에 만들 수 있는 날짜별 쪽 수. 날짜를 잘못 넣어 쪽이 수천 개 생기는 일을 막습니다. */
export const MAX_TRIP_DAYS = 90
export const COVER_COLORS = 24
export const MAX_TAGS = 20
/** 하루 사진 수·기록 줄 수로 고를 수 있는 범위 (PRD F-04, F-05) */
export const PHOTO_LIMIT_MAX = 9
export const LINE_LIMIT_MAX = 10

/** 경비 가계부에서 고를 통화. 1 단위가 몇 원인지(환율)를 함께 적습니다. */
export const CURRENCIES = [
  ['KRW', '원'],
  ['JPY', '엔'],
  ['USD', '달러'],
  ['EUR', '유로'],
  ['CNY', '위안'],
  ['TWD', '대만 달러'],
  ['HKD', '홍콩 달러'],
  ['THB', '바트'],
  ['VND', '동'],
  ['PHP', '페소'],
  ['SGD', '싱가포르 달러'],
  ['GBP', '파운드'],
  ['AUD', '호주 달러'],
  ['CAD', '캐나다 달러'],
  ['CHF', '스위스 프랑'],
] as const

/** 입력 칸 그대로의 값 (모두 글자) */
export interface TripFormValues {
  title: string
  startDate: string
  endDate: string
  coverColor: number
  destination: string
  code: string
  stampLabel: string
  tags: string
  currencyCode: string
  exchangeRate: string
  /** 예산(원). 비워 두면 예산 없음 */
  budget: string
  photoLimit: number
  lineLimit: number
  /** 표지 스탬프 이름표, 없으면 빈 글자 */
  coverStamp: string
}

export function emptyTripForm(start: string): TripFormValues {
  return {
    title: '',
    startDate: start,
    endDate: start,
    coverColor: 0,
    destination: '',
    code: '',
    stampLabel: '',
    tags: '',
    currencyCode: 'KRW',
    exchangeRate: '1',
    budget: '',
    photoLimit: 3,
    lineLimit: 3,
    coverStamp: '',
  }
}

export function tripToForm(trip: Trip): TripFormValues {
  return {
    title: trip.title,
    startDate: trip.start_date,
    endDate: trip.end_date,
    coverColor: trip.cover_color,
    destination: trip.destination ?? '',
    code: trip.code ?? '',
    stampLabel: trip.stamp_label ?? '',
    tags: trip.tags.map((t) => `#${t}`).join(' '),
    currencyCode: trip.currency_code,
    exchangeRate: String(trip.exchange_rate),
    budget: trip.budget_krw === null ? '' : String(trip.budget_krw),
    photoLimit: trip.photo_limit,
    lineLimit: trip.line_limit,
    coverStamp: findStamp(trip.cover_stamp) ? (trip.cover_stamp ?? '') : '',
  }
}

/** "#가족여행, 해외 #가족여행" → ['가족여행', '해외'] */
export function parseTags(text: string): string[] {
  const tags = text
    .split(/[\s,]+/)
    .map((t) => t.replace(/^#+/, '').trim())
    .filter(Boolean)
  return [...new Set(tags)]
}

/** "500,000" → 500000. 비었거나 원 단위 숫자가 아니면 null */
export function parseBudget(text: string): number | null {
  const clean = text.replace(/[,\s]/g, '')
  if (!/^\d{1,12}$/.test(clean)) return null
  return Number(clean)
}

const inRange = (n: number, max: number) => Number.isInteger(n) && n >= 1 && n <= max

/** 입력이 맞지 않으면 사용자에게 보여 줄 문장을, 맞으면 null을 돌려줍니다. */
export function tripFormProblem(v: TripFormValues): string | null {
  if (!v.title.trim()) return '여행 제목을 적어 주세요.'
  if (v.title.trim().length > 100) return '여행 제목은 100자까지 쓸 수 있어요.'
  if (!isDateString(v.startDate) || !isDateString(v.endDate)) return '여행 기간을 골라 주세요.'
  if (v.endDate < v.startDate) return '마지막 날이 첫날보다 빠를 수 없어요.'
  if (dayCount(v.startDate, v.endDate) > MAX_TRIP_DAYS)
    return `여행 기간은 ${MAX_TRIP_DAYS}일까지 정할 수 있어요.`
  if (v.destination.trim().length > 100) return '여행지는 100자까지 쓸 수 있어요.'
  if (v.code.trim() && !/^[A-Z0-9]{3,4}$/.test(v.code.trim().toUpperCase()))
    return '코드는 영문·숫자 3~4자로 적어 주세요. (예: KIX)'
  if (v.stampLabel.trim().length > 20) return '도장 이름은 20자까지 쓸 수 있어요.'
  const tags = parseTags(v.tags)
  if (tags.length > MAX_TAGS) return `태그는 ${MAX_TAGS}개까지 붙일 수 있어요.`
  if (tags.some((t) => t.length > 20)) return '태그 하나는 20자까지 쓸 수 있어요.'
  const rate = Number(v.exchangeRate)
  if (v.currencyCode !== 'KRW' && !(rate > 0)) return '환율은 0보다 큰 숫자로 적어 주세요.'
  if (v.budget.trim() && parseBudget(v.budget) === null)
    return '예산은 원 단위 숫자로 적어 주세요. (예: 500000)'
  if (!inRange(v.photoLimit, PHOTO_LIMIT_MAX))
    return `하루 사진은 1~${PHOTO_LIMIT_MAX}장으로 정해 주세요.`
  if (!inRange(v.lineLimit, LINE_LIMIT_MAX))
    return `기록 줄 수는 1~${LINE_LIMIT_MAX}줄로 정해 주세요.`
  if (v.coverStamp && !findStamp(v.coverStamp)) return '표지 스탬프를 다시 골라 주세요.'
  return null
}

/** 검사를 마친 입력값을 DB에 넣을 모양으로 바꿉니다. */
export function formToTrip(v: TripFormValues): TablesInsert<'tn_trips'> {
  const opt = (s: string) => s.trim() || null
  return {
    title: v.title.trim(),
    start_date: v.startDate,
    end_date: v.endDate,
    cover_color: v.coverColor,
    destination: opt(v.destination),
    code: opt(v.code.toUpperCase()),
    stamp_label: opt(v.stampLabel.toUpperCase()),
    tags: parseTags(v.tags),
    currency_code: v.currencyCode,
    exchange_rate: v.currencyCode === 'KRW' ? 1 : Number(v.exchangeRate),
    budget_krw: parseBudget(v.budget),
    photo_limit: v.photoLimit,
    line_limit: v.lineLimit,
    cover_stamp: v.coverStamp || null,
  }
}

/** 기간을 바꿨을 때 새로 만들 날짜와 지울 날짜 */
export function dayChanges(
  existing: string[],
  start: string,
  end: string,
): { add: string[]; remove: string[] } {
  const wanted = datesInRange(start, end)
  const have = new Set(existing)
  const keep = new Set(wanted)
  return {
    add: wanted.filter((d) => !have.has(d)),
    remove: existing.filter((d) => !keep.has(d)).sort(),
  }
}
