import { describe, expect, it } from 'vitest'
import { groupHits, highlight, hitLink, normalizeQuery, type SearchHit } from './searchRules'

const hit = (kind: SearchHit['kind'], date: string | null = '2026-03-02'): SearchHit => ({
  kind,
  trip_id: 't1',
  trip_title: '오사카',
  date,
  snippet: kind,
})

describe('normalizeQuery', () => {
  it('앞뒤 공백을 빼고 100자로 자릅니다', () => {
    expect(normalizeQuery('  오사카 ')).toBe('오사카')
    expect(normalizeQuery(null)).toBe('')
    expect(normalizeQuery('가'.repeat(120))).toHaveLength(100)
  })
})

describe('hitLink', () => {
  it('여행은 표지, 기록·장소는 그날 쪽, 일정은 일정 화면', () => {
    expect(hitLink(hit('trip', null))).toBe('/trips/t1')
    expect(hitLink(hit('line'))).toBe('/trips/t1/days/2026-03-02')
    expect(hitLink(hit('place'))).toBe('/trips/t1/days/2026-03-02')
    expect(hitLink(hit('plan'))).toBe('/trips/t1/plans')
  })
})

describe('groupHits', () => {
  it('정해진 순서로 묶고 빈 종류는 뺍니다', () => {
    const groups = groupHits([hit('plan'), hit('line'), hit('line'), hit('trip', null)])
    expect(groups.map((g) => [g.label, g.hits.length])).toEqual([
      ['여행', 1],
      ['세 줄 기록', 2],
      ['일정', 1],
    ])
  })
})

describe('highlight', () => {
  it('대소문자를 무시하고 겹치는 곳을 모두 나눕니다', () => {
    expect(highlight('Osaka 성과 osaka', 'osaka')).toEqual([
      { text: 'Osaka', match: true },
      { text: ' 성과 ', match: false },
      { text: 'osaka', match: true },
    ])
  })
  it('겹치는 곳이 없거나 검색어가 비면 통째로', () => {
    expect(highlight('교토', '오사카')).toEqual([{ text: '교토', match: false }])
    expect(highlight('교토', '')).toEqual([{ text: '교토', match: false }])
  })
})
