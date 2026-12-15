import { describe, expect, it } from 'vitest'
import {
  barWidth,
  categoryParts,
  moodRows,
  topWeathers,
  weatherRows,
  type Stats,
} from './statsRules'

const base: Stats = {
  trips: 0,
  days: 0,
  longest: null,
  by_year: [],
  destinations: 0,
  places: 0,
  spent_krw: 0,
  by_trip: [],
  by_category: [],
  pages: 0,
  photos: 0,
  weather: [],
  mood: [],
}

describe('날씨', () => {
  it('고른 날씨만 많은 순으로, 같으면 6종 순서로', () => {
    const s = {
      ...base,
      weather: [
        { weather: 'rain', days: 2 },
        { weather: 'sunny', days: 2 },
        { weather: 'wind', days: 1 },
      ],
    }
    expect(weatherRows(s).map((r) => [r.label, r.value])).toEqual([
      ['맑음', 2],
      ['비', 2],
      ['바람', 1],
    ])
    expect(topWeathers(s).map((r) => r.label)).toEqual(['맑음', '비'])
  })
  it('고른 날이 없으면 가장 많은 날씨도 없습니다', () => {
    expect(topWeathers(base)).toEqual([])
  })
})

describe('moodRows', () => {
  it('다섯 단계를 최고부터, 없는 단계는 0', () => {
    const rows = moodRows({ ...base, mood: [{ mood: 5, days: 3 }] })
    expect(rows.map((r) => [r.label, r.value])).toEqual([
      ['최고', 3],
      ['좋음', 0],
      ['보통', 0],
      ['그저 그럼', 0],
      ['지침', 0],
    ])
  })
})

describe('categoryParts', () => {
  it('경비 화면의 분류 순서로, 없는 분류는 0', () => {
    const parts = categoryParts({ ...base, by_category: [{ category: 'shopping', krw: 500 }] })
    expect(parts.map((p) => p.name)).toEqual([
      '식비',
      '교통',
      '숙박',
      '관광·입장료',
      '쇼핑',
      '기타',
    ])
    expect(parts.find((p) => p.code === 'shopping')?.value).toBe(500)
    expect(parts.find((p) => p.code === 'food')?.value).toBe(0)
  })
})

describe('barWidth', () => {
  it('가장 큰 값이 100%, 최댓값이 0이면 0%', () => {
    expect(barWidth(5, 10)).toBe('50%')
    expect(barWidth(0, 0)).toBe('0%')
  })
})
