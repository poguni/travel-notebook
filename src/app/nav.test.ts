import { describe, expect, it, test } from 'vitest'
import { SIDE_NAV, isNavActive, writeAction } from './nav'

const item = (label: string) => SIDE_NAV.find((i) => i.label === label)!

describe('isNavActive', () => {
  test('책장은 첫 화면에서만 선택된다', () => {
    expect(isNavActive(item('책장'), '/')).toBe(true)
    expect(isNavActive(item('책장'), '/stats')).toBe(false)
  })

  test('여행 안 화면은 어떤 여행이든 같은 구역이면 선택된다', () => {
    expect(isNavActive(item('지도'), '/trips/abc/map')).toBe(true)
    expect(isNavActive(item('날짜별 쪽'), '/trips/abc/days/2026-10-15')).toBe(true)
    expect(isNavActive(item('경비'), '/trips/abc/map')).toBe(false)
  })

  test('현재 여행 바로 가기 주소에서도 선택된다', () => {
    expect(isNavActive(item('지도'), '/current/map')).toBe(true)
    expect(isNavActive(item('날짜별 쪽'), '/today')).toBe(true)
  })

  test('여행 표지 화면에서는 여행 안 메뉴가 선택되지 않는다', () => {
    expect(SIDE_NAV.some((i) => isNavActive(i, '/trips/abc'))).toBe(false)
  })
})

describe('writeAction', () => {
  it('경비 화면에서는 지출 빠르게 적기, 다른 곳에서는 오늘의 쪽 쓰기', () => {
    expect(writeAction('/trips/t1/expenses')).toEqual({
      to: '/trips/t1/expenses?add=1',
      label: '지출 빠르게 적기',
      replace: true,
    })
    expect(writeAction('/trips/t1/map')).toEqual({
      to: '/today',
      label: '오늘의 쪽 쓰기',
      replace: false,
    })
    expect(writeAction('/')).toMatchObject({ to: '/today' })
  })
})
