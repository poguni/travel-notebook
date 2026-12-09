import { describe, expect, it } from 'vitest'
import {
  dayChanges,
  emptyTripForm,
  formToTrip,
  parseTags,
  tripFormProblem,
  type TripFormValues,
} from './tripRules'

const ok: TripFormValues = {
  ...emptyTripForm('2026-10-14'),
  title: '오사카 3박 4일',
  endDate: '2026-10-17',
}

describe('새 여행 입력 검사', () => {
  it('맞는 입력은 통과한다', () => {
    expect(tripFormProblem(ok)).toBeNull()
  })

  it('제목과 기간을 확인한다', () => {
    expect(tripFormProblem({ ...ok, title: '  ' })).toBe('여행 제목을 적어 주세요.')
    expect(tripFormProblem({ ...ok, endDate: '' })).toBe('여행 기간을 골라 주세요.')
    expect(tripFormProblem({ ...ok, endDate: '2026-10-13' })).toBe(
      '마지막 날이 첫날보다 빠를 수 없어요.',
    )
    expect(tripFormProblem({ ...ok, endDate: '2027-01-12' })).toBe(
      '여행 기간은 90일까지 정할 수 있어요.',
    )
    expect(tripFormProblem({ ...ok, endDate: '2027-01-11' })).toBeNull() // 정확히 90일
  })

  it('코드와 환율을 확인한다', () => {
    expect(tripFormProblem({ ...ok, code: 'kix' })).toBeNull()
    expect(tripFormProblem({ ...ok, code: 'KI' })).toContain('3~4자')
    expect(tripFormProblem({ ...ok, currencyCode: 'JPY', exchangeRate: '0' })).toContain('환율')
    expect(tripFormProblem({ ...ok, currencyCode: 'JPY', exchangeRate: '9.2' })).toBeNull()
  })

  it('하루 사진 1~9장, 기록 1~10줄', () => {
    expect(tripFormProblem({ ...ok, photoLimit: 9, lineLimit: 10 })).toBeNull()
    expect(tripFormProblem({ ...ok, photoLimit: 1, lineLimit: 1 })).toBeNull()
    expect(tripFormProblem({ ...ok, photoLimit: 0 })).toContain('1~9장')
    expect(tripFormProblem({ ...ok, photoLimit: 10 })).toContain('1~9장')
    expect(tripFormProblem({ ...ok, lineLimit: 11 })).toContain('1~10줄')
    expect(formToTrip({ ...ok, photoLimit: 5, lineLimit: 7 })).toMatchObject({
      photo_limit: 5,
      line_limit: 7,
    })
  })
})

describe('표지 스탬프', () => {
  it('없거나 목록에 있는 스탬프만 받는다', () => {
    expect(tripFormProblem({ ...ok, coverStamp: 'castle' })).toBeNull()
    expect(tripFormProblem({ ...ok, coverStamp: 'ufo' })).toContain('표지 스탬프')
    expect(formToTrip({ ...ok, coverStamp: '' }).cover_stamp).toBeNull()
    expect(formToTrip({ ...ok, coverStamp: 'torii' }).cover_stamp).toBe('torii')
  })
})

describe('태그', () => {
  it('#, 쉼표, 띄어쓰기로 나누고 겹치면 하나만 남긴다', () => {
    expect(parseTags('#가족여행, 해외  #가족여행 ##봄')).toEqual(['가족여행', '해외', '봄'])
    expect(parseTags('')).toEqual([])
  })
})

describe('DB에 넣을 모양', () => {
  it('빈 칸은 null, 코드는 대문자, 원화는 환율 1', () => {
    const row = formToTrip({ ...ok, code: 'kix', stampLabel: 'osaka', exchangeRate: '5' })
    expect(row).toMatchObject({
      title: '오사카 3박 4일',
      destination: null,
      code: 'KIX',
      stamp_label: 'OSAKA',
      tags: [],
      exchange_rate: 1,
    })
    expect(formToTrip({ ...ok, currencyCode: 'JPY', exchangeRate: '9.2' }).exchange_rate).toBe(9.2)
  })

  it('예산은 쉼표를 빼고 원 단위 숫자로, 비우면 null', () => {
    expect(formToTrip({ ...ok, budget: '500,000' }).budget_krw).toBe(500000)
    expect(formToTrip({ ...ok, budget: ' ' }).budget_krw).toBeNull()
    expect(tripFormProblem({ ...ok, budget: '50만원' })).toContain('예산')
    expect(tripFormProblem({ ...ok, budget: '12.5' })).toContain('예산')
    expect(tripFormProblem({ ...ok, budget: '0' })).toBeNull()
  })
})

describe('기간을 바꿀 때 쪽 추가·삭제', () => {
  const existing = ['2026-10-14', '2026-10-15', '2026-10-16', '2026-10-17']

  it('늘리면 새 날짜만 더한다', () => {
    expect(dayChanges(existing, '2026-10-13', '2026-10-18')).toEqual({
      add: ['2026-10-13', '2026-10-18'],
      remove: [],
    })
  })

  it('줄이거나 옮기면 기간 밖 날짜를 지운다', () => {
    expect(dayChanges(existing, '2026-10-15', '2026-10-16')).toEqual({
      add: [],
      remove: ['2026-10-14', '2026-10-17'],
    })
    expect(dayChanges(existing, '2026-10-16', '2026-10-19')).toEqual({
      add: ['2026-10-18', '2026-10-19'],
      remove: ['2026-10-14', '2026-10-15'],
    })
  })

  it('처음 만들 때는 모든 날짜를 더한다', () => {
    expect(dayChanges([], '2026-05-02', '2026-05-04').add).toHaveLength(3)
  })
})
