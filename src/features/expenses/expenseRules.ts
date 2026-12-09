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

const round2 = (n: number) => Math.round(n * 100) / 100

export interface CategoryTotal {
  code: Category
  name: string
  krw: number
}

export interface ExpenseSummary {
  /** 총 지출 (원화 환산, 지출마다 저장한 환율로) */
  krw: number
  /** 현지 통화로 낸 금액 합계 (현지 통화가 원화인 여행은 0) */
  local: number
  /** 원화로 낸 금액 합계 */
  paidKrw: number
  count: number
  /** 6개 분류 모두, 정해진 순서대로 (0원 포함) */
  byCategory: CategoryTotal[]
  /** 여행 날짜 모두(0원 포함)와 여행 기간 밖에 적힌 날짜, 날짜순 */
  byDate: { date: string; krw: number }[]
  /** 하루 평균 (원) */
  average: number
  /** 하루 평균을 낸 날 수 */
  averageDays: number
}

/**
 * 하루 평균을 낼 날 수: 여행 중이면 첫날부터 오늘까지, 여행 전·후면 여행 전체 일수.
 * 여행 중에 아직 오지 않은 날까지 나누면 평균이 실제보다 작아 보이기 때문입니다.
 */
export function averageDays(dates: string[], today: string): number {
  const i = dates.indexOf(today)
  return Math.max(1, i >= 0 ? i + 1 : dates.length)
}

export function summarize(
  list: Expense[],
  localCurrency: string,
  dates: string[],
  today: string,
): ExpenseSummary {
  const byCategory: CategoryTotal[] = CATEGORIES.map(([code, name]) => ({ code, name, krw: 0 }))
  const byDate = new Map(dates.map((d) => [d, 0]))
  let local = 0
  let paidKrw = 0
  for (const e of list) {
    const krw = toKrw(e)
    const cat = byCategory.find((c) => c.code === e.category) ?? byCategory[byCategory.length - 1]
    cat.krw += krw
    byDate.set(e.date, (byDate.get(e.date) ?? 0) + krw)
    if (e.currency_code === 'KRW') paidKrw += e.amount
    else if (e.currency_code === localCurrency) local += e.amount
  }
  const krw = byCategory.reduce((n, c) => n + c.krw, 0)
  const days = averageDays(dates, today)
  return {
    krw,
    local: round2(local),
    paidKrw: round2(paidKrw),
    count: list.length,
    byCategory,
    byDate: [...byDate]
      .map(([date, krw]) => ({ date, krw }))
      .sort((a, b) => a.date.localeCompare(b.date)),
    average: Math.round(krw / days),
    averageDays: days,
  }
}

/** 전체에서 차지하는 비율 (%, 반올림). 전체가 0이면 0 */
export function percent(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 100) : 0
}

export interface BudgetUsage {
  /** 쓴 비율 (%). 100을 넘을 수 있습니다 */
  percent: number
  /** 남은 금액. 넘었으면 음수 */
  left: number
  over: boolean
}

export function budgetUsage(spent: number, budget: number): BudgetUsage {
  return {
    percent: budget > 0 ? Math.round((spent / budget) * 100) : spent > 0 ? 100 : 0,
    left: budget - spent,
    over: spent > budget,
  }
}

export interface DayMoney {
  /** 크게 보여 줄 금액과 통화: 현지 통화로 낸 돈이 있으면 현지 통화 합계, 없으면 원화 합계 */
  main: { amount: number; currency: string }
  /** 원화 환산 합계 */
  krw: number
  /** 원화로 낸 금액 (현지 통화 여행에서 따로 알려 줍니다) */
  paidKrw: number
  /** 그날 현지 통화 지출의 환율이 모두 같으면 그 환율, 섞였거나 없으면 null */
  rate: number | null
  count: number
  /** 분류별 금액: 그날 모두 현지 통화로 냈으면 현지 통화로, 아니면 원화 환산으로 */
  parts: { code: Category; name: string; value: number }[]
  partsCurrency: string
}

/** 날짜별 쪽 "오늘 쓴 돈" (DESIGN.md 4.9): ¥9,220 · 약 84,824원 · 1엔 = 9.2원 */
export function dayMoney(list: Expense[], localCurrency: string): DayMoney {
  const s = summarize(list, localCurrency, [], '')
  const localRows = list.filter((e) => e.currency_code === localCurrency && localCurrency !== 'KRW')
  const rates = new Set(localRows.map((e) => e.rate_to_krw))
  const allLocal = localRows.length > 0 && localRows.length === list.length
  const parts = allLocal
    ? CATEGORIES.map(([code, name]) => ({
        code,
        name,
        value: round2(
          localRows.filter((e) => e.category === code).reduce((n, e) => n + e.amount, 0),
        ),
      }))
    : s.byCategory.map((c) => ({ code: c.code, name: c.name, value: c.krw }))
  return {
    main:
      s.local > 0
        ? { amount: s.local, currency: localCurrency }
        : { amount: s.krw, currency: 'KRW' },
    krw: s.krw,
    paidKrw: localCurrency === 'KRW' ? 0 : s.paidKrw,
    rate: rates.size === 1 ? [...rates][0] : null,
    count: list.length,
    parts,
    partsCurrency: allLocal ? localCurrency : 'KRW',
  }
}
