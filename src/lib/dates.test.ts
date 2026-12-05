import { describe, expect, it } from 'vitest'
import {
  datesInRange,
  dayCount,
  dayNumber,
  isDateString,
  nightsLabel,
  periodLabel,
  today,
  weekday,
} from './dates'

describe('날짜 계산', () => {
  it('기간 안의 날짜를 차례로 만든다 (달·해가 바뀌어도)', () => {
    expect(datesInRange('2026-10-14', '2026-10-17')).toEqual([
      '2026-10-14',
      '2026-10-15',
      '2026-10-16',
      '2026-10-17',
    ])
    expect(datesInRange('2026-12-31', '2027-01-01')).toEqual(['2026-12-31', '2027-01-01'])
    expect(datesInRange('2028-02-28', '2028-03-01')).toHaveLength(3) // 윤년
    expect(datesInRange('2026-05-02', '2026-05-02')).toEqual(['2026-05-02'])
  })

  it('끝이 시작보다 빠르면 빈 목록', () => {
    expect(datesInRange('2026-05-03', '2026-05-02')).toEqual([])
  })

  it('며칠째인지 센다', () => {
    expect(dayCount('2026-10-14', '2026-10-17')).toBe(4)
    expect(dayNumber('2026-10-14', '2026-10-14')).toBe(1)
    expect(dayNumber('2026-10-14', '2026-10-16')).toBe(3)
  })

  it('없는 날짜는 받지 않는다', () => {
    expect(isDateString('2026-02-30')).toBe(false)
    expect(isDateString('2026-2-3')).toBe(false)
    expect(isDateString('')).toBe(false)
    expect(isDateString('2026-02-28')).toBe(true)
  })

  it('기기의 날짜로 오늘을 정한다', () => {
    expect(today(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })

  it('기간과 요일을 한국어로 적는다', () => {
    expect(periodLabel('2026-10-14', '2026-10-17')).toBe('2026.10.14 – 10.17')
    expect(periodLabel('2026-12-30', '2027-01-02')).toBe('2026.12.30 – 2027.01.02')
    expect(periodLabel('2026-05-02', '2026-05-02')).toBe('2026.05.02')
    expect(nightsLabel('2026-10-14', '2026-10-17')).toBe('3박 4일')
    expect(nightsLabel('2026-10-14', '2026-10-14')).toBe('당일')
    expect(weekday('2026-12-06')).toBe('일')
  })
})
