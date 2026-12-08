import type { Tables, TablesInsert } from '../../lib/database.types'
import { CURRENCIES, type Trip } from '../trips/tripRules'

export type Expense = Tables<'tn_expenses'>

/** 분류 (PRD F-10). DB에는 영어 값을 저장합니다. */
export const CATEGORIES = [
  ['food', '식비'],
  ['transport', '교통'],
  ['lodging', '숙박'],
  ['sight', '관광·입장료'],
  ['shopping', '쇼핑'],
  ['etc', '기타'],
] as const
export type Category = (typeof CATEGORIES)[number][0]

export const PAYMENTS = [
  ['card', '카드'],
  ['cash', '현금'],
] as const
export type Payment = (typeof PAYMENTS)[number][0]

export const TITLE_MAX = 100
/** 잘못 눌러 터무니없이 큰 금액이 들어가는 것을 막습니다. */
export const AMOUNT_MAX = 1_000_000_000_000

/** 입력 칸 그대로의 값 */
export interface ExpenseForm {
  date: string
  category: Category
  title: string
  amount: string
  currency: string
  payment: Payment
}

export function categoryName(code: string): string {
  return CATEGORIES.find(([c]) => c === code)?.[1] ?? '기타'
}

export function paymentName(code: string): string {
  return PAYMENTS.find(([c]) => c === code)?.[1] ?? '카드'
}

/** 통화 이름 (엔, 달러 …). 목록에 없으면 통화 코드 */
export function currencyName(code: string): string {
  return CURRENCIES.find(([c]) => c === code)?.[1] ?? code
}

/** 지출 날짜 기본값: 오늘이 여행 기간 안이면 오늘, 여행 전이면 첫날, 여행 뒤면 마지막 날 */
export function defaultDate(dates: string[], today: string): string {
  if (dates.length === 0) return today
  if (today < dates[0]) return dates[0]
  if (today > dates[dates.length - 1]) return dates[dates.length - 1]
  return dates.includes(today) ? today : dates[0]
}

/** 새 지출 양식: 날짜는 오늘, 통화는 여행의 현지 통화 */
export function emptyExpense(trip: Trip, dates: string[], today: string): ExpenseForm {
  return {
    date: defaultDate(dates, today),
    category: 'food',
    title: '',
    amount: '',
    currency: trip.currency_code,
    payment: 'card',
  }
}

export function toForm(e: Expense): ExpenseForm {
  return {
    date: e.date,
    category: (CATEGORIES.some(([c]) => c === e.category) ? e.category : 'etc') as Category,
    title: e.title ?? '',
    amount: String(e.amount),
    currency: e.currency_code,
    payment: e.payment === 'cash' ? 'cash' : 'card',
  }
}

/** "1,200" · " 12.5 " 같은 글자를 숫자로. 숫자가 아니면 null */
export function parseAmount(text: string): number | null {
  const clean = text.replace(/[,\s]/g, '')
  if (!/^\d+(\.\d+)?$/.test(clean)) return null
  return Number(clean)
}

export function expenseProblem(v: ExpenseForm): string | null {
  const amount = parseAmount(v.amount)
  if (v.amount.trim() === '') return '금액을 적어 주세요.'
  if (amount === null) return '금액은 숫자로 적어 주세요. (예: 1200)'
  if (amount <= 0) return '금액은 0보다 커야 해요.'
  if (amount >= AMOUNT_MAX) return '금액이 너무 커요. 다시 확인해 주세요.'
  if (!/^\d+(\.\d{1,2})?$/.test(v.amount.replace(/[,\s]/g, '')))
    return '금액은 소수점 아래 두 자리까지 적을 수 있어요.'
  if (v.title.trim().length > TITLE_MAX) return `내용은 ${TITLE_MAX}자까지 적을 수 있어요.`
  return null
}

/**
 * 지출에 저장할 환율 (1 통화당 원).
 * 원화는 1, 고치는 지출의 통화가 그대로면 처음 저장한 환율을 그대로 둡니다.
 * 그래서 나중에 여행 환율을 바꿔도 이미 적은 지출의 원화 금액은 바뀌지 않습니다.
 */
export function rateFor(currency: string, trip: Trip, previous?: Expense): number {
  if (currency === 'KRW') return 1
  if (previous && previous.currency_code === currency) return previous.rate_to_krw
  return trip.exchange_rate
}

export function formToExpense(
  v: ExpenseForm,
  rate: number,
): Pick<
  TablesInsert<'tn_expenses'>,
  'date' | 'category' | 'title' | 'amount' | 'currency_code' | 'rate_to_krw' | 'payment'
> {
  return {
    date: v.date,
    category: v.category,
    title: v.title.trim() || null,
    amount: parseAmount(v.amount) ?? 0,
    currency_code: v.currency,
    rate_to_krw: rate,
    payment: v.payment,
  }
}

/** 원화 환산 금액 (원 단위 반올림) */
export function toKrw(e: Pick<Expense, 'amount' | 'rate_to_krw'>): number {
  return Math.round(e.amount * e.rate_to_krw)
}

/** 84,824원 */
export function formatKrw(n: number): string {
  return `${n.toLocaleString('ko-KR')}원`
}

/** ¥9,220 · $12.50 · 84,824원 */
export function formatMoney(amount: number, currency: string): string {
  if (currency === 'KRW') return formatKrw(amount)
  try {
    return new Intl.NumberFormat('ko-KR', {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
    }).format(amount)
  } catch {
    return `${amount.toLocaleString('ko-KR')} ${currency}`
  }
}

/** 1엔 = 9.2원 */
export function rateLabel(currency: string, rate: number): string {
  return `1${currencyName(currency)} = ${rate.toLocaleString('ko-KR')}원`
}

/** 날짜순, 같은 날은 적은 순서대로 */
export function sortExpenses(list: Expense[]): Expense[] {
  return [...list].sort(
    (a, b) => a.date.localeCompare(b.date) || a.created_at.localeCompare(b.created_at),
  )
}

/** 날짜별로 묶습니다 (날짜순). */
export function groupByDate(list: Expense[]): { date: string; items: Expense[] }[] {
  const groups: { date: string; items: Expense[] }[] = []
  for (const e of sortExpenses(list)) {
    const last = groups[groups.length - 1]
    if (last?.date === e.date) last.items.push(e)
    else groups.push({ date: e.date, items: [e] })
  }
  return groups
}
