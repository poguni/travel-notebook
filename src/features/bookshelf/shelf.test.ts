import { describe, expect, it } from 'vitest'
import { applyFilter, filterLabel, filterOptions, sortTrips } from './shelf'

const trip = (
  title: string,
  start_date: string,
  tags: string[] = [],
  created_at = '2026-01-01',
) => ({
  title,
  start_date,
  tags,
  created_at,
})

const trips = [
  trip('제주 2박 3일', '2026-05-02', ['가족여행']),
  trip('오사카 3박 4일', '2026-10-14', ['해외']),
  trip('강릉 1박 2일', '2025-02-08', ['가족여행']),
  trip('파리 6박 8일', '2025-09-20', ['해외', '가족여행']),
]
const titles = (list: { title: string }[]) => list.map((t) => t.title)

describe('책장 정렬', () => {
  it('최근 여행순, 오래된 순, 제목순', () => {
    expect(titles(sortTrips(trips, 'recent'))).toEqual([
      '오사카 3박 4일',
      '제주 2박 3일',
      '파리 6박 8일',
      '강릉 1박 2일',
    ])
    expect(titles(sortTrips(trips, 'oldest'))[0]).toBe('강릉 1박 2일')
    expect(titles(sortTrips(trips, 'title'))).toEqual([
      '강릉 1박 2일',
      '오사카 3박 4일',
      '제주 2박 3일',
      '파리 6박 8일',
    ])
  })

  it('같은 날 떠난 여행은 나중에 만든 것을 최근으로 본다', () => {
    const a = trip('A', '2026-01-01', [], '2026-01-01T01:00')
    const b = trip('B', '2026-01-01', [], '2026-01-01T02:00')
    expect(titles(sortTrips([a, b], 'recent'))).toEqual(['B', 'A'])
  })

  it('원래 목록은 바꾸지 않는다', () => {
    const copy = [...trips]
    sortTrips(trips, 'title')
    expect(trips).toEqual(copy)
  })
})

describe('책장 필터', () => {
  it('전체, 연도(최근부터), 태그(많이 쓴 것부터)', () => {
    expect(filterOptions(trips).map(filterLabel)).toEqual([
      '전체',
      '2026',
      '2025',
      '#가족여행',
      '#해외',
    ])
  })

  it('연도와 태그로 거른다', () => {
    expect(titles(applyFilter(trips, { kind: 'year', year: '2025' }))).toEqual([
      '강릉 1박 2일',
      '파리 6박 8일',
    ])
    expect(applyFilter(trips, { kind: 'tag', tag: '해외' })).toHaveLength(2)
    expect(applyFilter(trips, { kind: 'all' })).toHaveLength(4)
  })
})
