import { describe, expect, it } from 'vitest'
import type { Trip } from '../trips/tripRules'
import {
  averageDays,
  budgetUsage,
  dayMoney,
  defaultDate,
  emptyExpense,
  expenseProblem,
  formToExpense,
  formatKrw,
  formatMoney,
  groupByDate,
  parseAmount,
  percent,
  rateFor,
  rateLabel,
  toForm,
  summarize,
  toKrw,
  type Expense,
  type ExpenseForm,
} from './expenseRules'

const DATES = ['2026-10-14', '2026-10-15', '2026-10-16']
const trip = { currency_code: 'JPY', exchange_rate: 9.2 } as Trip

function expense(over: Partial<Expense> = {}): Expense {
  return {
    id: 'e1',
    user_id: 'u',
    trip_id: 't',
    date: '2026-10-15',
    category: 'food',
    title: '라멘',
    amount: 1200,
    currency_code: 'JPY',
    rate_to_krw: 9.2,
    payment: 'card',
    created_at: '2026-10-15T03:00:00Z',
    updated_at: '2026-10-15T03:00:00Z',
    ...over,
  }
}

const form = (over: Partial<ExpenseForm> = {}): ExpenseForm => ({
  date: '2026-10-15',
  category: 'food',
  title: '',
  amount: '1200',
  currency: 'JPY',
  payment: 'card',
  ...over,
})

describe('defaultDate', () => {
  it('오늘이 여행 기간 안이면 오늘', () => {
    expect(defaultDate(DATES, '2026-10-15')).toBe('2026-10-15')
  })
  it('여행 전이면 첫날, 여행 뒤면 마지막 날', () => {
    expect(defaultDate(DATES, '2026-09-01')).toBe('2026-10-14')
    expect(defaultDate(DATES, '2026-12-25')).toBe('2026-10-16')
  })
})

describe('emptyExpense', () => {
  it('통화 기본값은 여행의 현지 통화', () => {
    const v = emptyExpense(trip, DATES, '2026-10-16')
    expect(v.currency).toBe('JPY')
    expect(v.date).toBe('2026-10-16')
    expect(v.payment).toBe('card')
  })
})

describe('parseAmount / expenseProblem', () => {
  it('쉼표와 빈칸을 무시하고 숫자로 바꿉니다', () => {
    expect(parseAmount('1,200')).toBe(1200)
    expect(parseAmount(' 12.5 ')).toBe(12.5)
    expect(parseAmount('12a')).toBeNull()
    expect(parseAmount('-3')).toBeNull()
  })
  it('잘못된 금액을 알려 줍니다', () => {
    expect(expenseProblem(form({ amount: '' }))).toContain('금액을 적어')
    expect(expenseProblem(form({ amount: '천원' }))).toContain('숫자로')
    expect(expenseProblem(form({ amount: '0' }))).toContain('0보다')
    expect(expenseProblem(form({ amount: '1.234' }))).toContain('두 자리')
    expect(expenseProblem(form({ amount: '1000000000000' }))).toContain('너무 커요')
    expect(expenseProblem(form({ title: 'ㄱ'.repeat(101) }))).toContain('100자')
    expect(expenseProblem(form({ amount: '12.50' }))).toBeNull()
  })
})

describe('환율과 원화 환산', () => {
  it('새 지출은 지금 여행 환율을, 원화는 1을 씁니다', () => {
    expect(rateFor('JPY', trip)).toBe(9.2)
    expect(rateFor('KRW', trip)).toBe(1)
  })

  it('여행 환율을 바꿔도 기존 지출의 원화 금액은 그대로입니다', () => {
    const saved = expense({ amount: 1200, rate_to_krw: 9.2 })
    const changedTrip = { ...trip, exchange_rate: 10 } as Trip
    expect(toKrw(saved)).toBe(11040)
    // 금액만 고쳐도 처음 저장한 환율을 그대로 씁니다
    const row = formToExpense(form({ amount: '1500' }), rateFor('JPY', changedTrip, saved))
    expect(row.rate_to_krw).toBe(9.2)
    expect(toKrw(row)).toBe(13800)
  })

  it('통화를 바꿔 고치면 그 통화의 지금 환율을 씁니다', () => {
    const saved = expense({ currency_code: 'KRW', rate_to_krw: 1 })
    expect(rateFor('JPY', trip, saved)).toBe(9.2)
  })

  it('원 단위로 반올림합니다', () => {
    expect(toKrw({ amount: 12.5, rate_to_krw: 1380.55 })).toBe(17257)
  })
})

describe('formToExpense / toForm', () => {
  it('빈 내용은 null로, 금액은 숫자로 저장합니다', () => {
    expect(formToExpense(form({ title: '  ', amount: '1,200' }), 9.2)).toEqual({
      date: '2026-10-15',
      category: 'food',
      title: null,
      amount: 1200,
      currency_code: 'JPY',
      rate_to_krw: 9.2,
      payment: 'card',
    })
  })
  it('저장한 지출을 양식 값으로 되돌립니다', () => {
    expect(toForm(expense({ payment: 'cash', title: null }))).toEqual(
      form({ payment: 'cash', title: '' }),
    )
  })
})

describe('표시', () => {
  it('금액과 환율을 읽기 쉽게', () => {
    expect(formatKrw(84824)).toBe('84,824원')
    expect(formatMoney(9220, 'JPY')).toBe('¥9,220')
    expect(formatMoney(12.5, 'USD')).toBe('$12.50')
    expect(formatMoney(84824, 'KRW')).toBe('84,824원')
    expect(rateLabel('JPY', 9.2)).toBe('1엔 = 9.2원')
  })
})

describe('groupByDate', () => {
  it('날짜순으로 묶고, 같은 날은 적은 순서대로', () => {
    const groups = groupByDate([
      expense({ id: 'b', date: '2026-10-16' }),
      expense({ id: 'c', date: '2026-10-15', created_at: '2026-10-15T09:00:00Z' }),
      expense({ id: 'a', date: '2026-10-15', created_at: '2026-10-15T01:00:00Z' }),
    ])
    expect(groups.map((g) => [g.date, g.items.map((e) => e.id)])).toEqual([
      ['2026-10-15', ['a', 'c']],
      ['2026-10-16', ['b']],
    ])
  })
})

describe('summarize', () => {
  const list = [
    expense({ id: 'a', date: '2026-10-14', category: 'food', amount: 1200, rate_to_krw: 9.2 }),
    // 환율을 바꾼 뒤 적은 지출: 각자 저장한 환율로 더합니다
    expense({ id: 'b', date: '2026-10-15', category: 'food', amount: 1000, rate_to_krw: 10 }),
    expense({
      id: 'c',
      date: '2026-10-15',
      category: 'lodging',
      amount: 85000,
      currency_code: 'KRW',
      rate_to_krw: 1,
    }),
    expense({ id: 'd', date: '2026-10-20', category: 'shopping', amount: 0.5, rate_to_krw: 9.2 }),
  ]

  it('원화 환산 합계, 현지 통화 합계, 원화로 낸 금액을 따로 냅니다', () => {
    const s = summarize(list, 'JPY', DATES, '2026-12-01')
    expect(s.krw).toBe(11040 + 10000 + 85000 + 5)
    expect(s.local).toBe(2200.5)
    expect(s.paidKrw).toBe(85000)
    expect(s.count).toBe(4)
  })

  it('분류별 합계는 6개 분류 모두를 정해진 순서로', () => {
    const s = summarize(list, 'JPY', DATES, '2026-12-01')
    expect(s.byCategory.map((c) => [c.code, c.krw])).toEqual([
      ['food', 21040],
      ['transport', 0],
      ['lodging', 85000],
      ['sight', 0],
      ['shopping', 5],
      ['etc', 0],
    ])
    expect(s.byCategory.reduce((n, c) => n + c.krw, 0)).toBe(s.krw)
  })

  it('날짜별 합계는 지출이 없는 여행 날짜(0원)와 기간 밖 날짜도 날짜순으로', () => {
    const s = summarize(list, 'JPY', DATES, '2026-12-01')
    expect(s.byDate).toEqual([
      { date: '2026-10-14', krw: 11040 },
      { date: '2026-10-15', krw: 95000 },
      { date: '2026-10-16', krw: 0 },
      { date: '2026-10-20', krw: 5 },
    ])
  })

  it('하루 평균: 여행 중이면 오늘까지, 아니면 여행 전체 일수로 나눕니다', () => {
    expect(averageDays(DATES, '2026-10-15')).toBe(2)
    expect(averageDays(DATES, '2026-12-01')).toBe(3)
    expect(averageDays(DATES, '2026-09-01')).toBe(3)
    expect(averageDays([], '2026-09-01')).toBe(1)
    const s = summarize(list, 'JPY', DATES, '2026-10-15')
    expect(s.averageDays).toBe(2)
    expect(s.average).toBe(Math.round(s.krw / 2))
  })

  it('지출이 없으면 모두 0', () => {
    const s = summarize([], 'JPY', DATES, '2026-10-15')
    expect([s.krw, s.local, s.paidKrw, s.count, s.average]).toEqual([0, 0, 0, 0, 0])
  })
})

describe('percent / budgetUsage', () => {
  it('비율은 반올림, 전체가 0이면 0', () => {
    expect(percent(1, 3)).toBe(33)
    expect(percent(5, 0)).toBe(0)
  })
  it('예산 사용률과 남은 금액, 넘었는지', () => {
    expect(budgetUsage(84824, 500000)).toEqual({ percent: 17, left: 415176, over: false })
    expect(budgetUsage(512000, 500000)).toEqual({ percent: 102, left: -12000, over: true })
    expect(budgetUsage(0, 0)).toEqual({ percent: 0, left: 0, over: false })
    expect(budgetUsage(100, 0)).toEqual({ percent: 100, left: -100, over: true })
  })
})

describe('dayMoney', () => {
  const food = expense({ id: 'a', category: 'food', amount: 1200, rate_to_krw: 9.2 })
  const sight = expense({ id: 'b', category: 'sight', amount: 8020, rate_to_krw: 9.2 })

  it('모두 현지 통화면 현지 통화 합계를 크게, 분류별도 현지 통화로', () => {
    const m = dayMoney([food, sight], 'JPY')
    expect(m.main).toEqual({ amount: 9220, currency: 'JPY' })
    expect(m.krw).toBe(84824)
    expect(m.rate).toBe(9.2)
    expect(m.paidKrw).toBe(0)
    expect(m.partsCurrency).toBe('JPY')
    expect(m.parts.filter((p) => p.value > 0)).toEqual([
      { code: 'food', name: '식비', value: 1200 },
      { code: 'sight', name: '관광·입장료', value: 8020 },
    ])
  })

  it('원화로 낸 돈이 섞이면 분류별은 원화 환산으로, 환율이 섞이면 환율을 보이지 않습니다', () => {
    const won = expense({
      id: 'c',
      category: 'lodging',
      amount: 85000,
      currency_code: 'KRW',
      rate_to_krw: 1,
    })
    const later = expense({ id: 'd', category: 'food', amount: 100, rate_to_krw: 10 })
    const m = dayMoney([food, won, later], 'JPY')
    expect(m.main).toEqual({ amount: 1300, currency: 'JPY' })
    expect(m.krw).toBe(11040 + 85000 + 1000)
    expect(m.paidKrw).toBe(85000)
    expect(m.rate).toBeNull()
    expect(m.partsCurrency).toBe('KRW')
    expect(m.parts.find((p) => p.code === 'food')?.value).toBe(12040)
  })

  it('원화로만 냈으면 원화 합계를 크게', () => {
    const won = expense({ category: 'food', amount: 9000, currency_code: 'KRW', rate_to_krw: 1 })
    expect(dayMoney([won], 'JPY').main).toEqual({ amount: 9000, currency: 'KRW' })
    expect(dayMoney([won], 'KRW')).toMatchObject({
      main: { amount: 9000, currency: 'KRW' },
      paidKrw: 0,
      rate: null,
      partsCurrency: 'KRW',
    })
  })
})
